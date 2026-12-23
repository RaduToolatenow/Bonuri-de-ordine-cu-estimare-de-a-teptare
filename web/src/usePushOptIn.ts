import { useCallback, useEffect, useState } from 'react';
import { asApiError, PushConfig, pushConfig, savePush } from './api';
import { PUSH_TEXT } from './ticket-text';

export type PushView =
  | { kind: 'unsupported' }
  | { kind: 'iphone' }
  | { kind: 'denied' }
  | { kind: 'loading' }
  | { kind: 'off'; config: PushConfig }
  | { kind: 'starting'; config: PushConfig | null }
  | { kind: 'on'; config: PushConfig }
  | { kind: 'failed'; config: PushConfig | null; message: string };

/** What the browser allows before anything is asked: Web Push needs a service worker and a PushManager. */
function initialView(): PushView {
  const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  // Safari on iPhone has Web Push only for a page added to the home screen.
  if (!canPush && /iPhone|iPad|iPod/.test(navigator.userAgent)) return { kind: 'iphone' };
  if (!canPush) return { kind: 'unsupported' };
  return Notification.permission === 'denied' ? { kind: 'denied' } : { kind: 'loading' };
}

/** The server's key, from base64url to the bytes PushManager.subscribe takes. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function save(token: string, subscription: PushSubscription): Promise<void> {
  const { endpoint, keys } = subscription.toJSON();
  return savePush(token, { endpoint: endpoint ?? '', keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } });
}

/** The server's refusal in its own words; anything else (network, browser) in general words. */
function failure(caught: unknown, config: PushConfig | null): PushView {
  const error = asApiError(caught);
  return { kind: 'failed', config, message: error.status > 0 ? error.message : PUSH_TEXT.failed };
}

/** On a phone that already gave permission: the existing subscription, saved again (it may be a new ticket). */
async function resume(token: string, config: PushConfig): Promise<PushView> {
  if (Notification.permission !== 'granted') return { kind: 'off', config };
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return { kind: 'off', config };
  await save(token, subscription);
  return { kind: 'on', config };
}

/** D-027, DS-005: the opt-in to phone notifications; permission is asked only on a tap. */
export function usePushOptIn(token: string) {
  const [view, setView] = useState<PushView>(initialView);

  useEffect(() => {
    if (initialView().kind !== 'loading') return;
    let config: PushConfig | null = null;
    pushConfig()
      .then((loaded) => resume(token, (config = loaded)))
      .then(setView, (caught: unknown) => setView(failure(caught, config)));
  }, [token]);

  const start = useCallback(async () => {
    let config = view.kind === 'off' || view.kind === 'failed' ? view.config : null;
    setView({ kind: 'starting', config });
    try {
      const permission = await Notification.requestPermission();
      config ??= await pushConfig();
      if (permission === 'denied') return setView({ kind: 'denied' });
      if (permission !== 'granted') return setView({ kind: 'off', config });
      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.publicKey) });
      await save(token, subscription);
      setView({ kind: 'on', config });
    } catch (caught) {
      setView(failure(caught, config));
    }
  }, [token, view]);

  return { view, start };
}
