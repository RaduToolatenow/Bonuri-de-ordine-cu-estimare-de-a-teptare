import { useCallback, useEffect, useState } from 'react';
import { asApiError, ConsoleAction, consoleAction, ConsoleOverview, consoleOverview, logout } from './api';
import { LOGOUT_FAILED } from './SignedInCard';
import { useLiveRefresh } from './useLiveRefresh';

export type ConsoleView =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'picker' }
  | { kind: 'console'; overview: ConsoleOverview };

export type ConsoleBusy = ConsoleAction | 'logout';

/** A notice informs (nobody waiting); an error says an action did not happen. */
export interface ConsoleMessage {
  kind: 'notice' | 'error';
  text: string;
}

/** Besides the live stream, the console refreshes when the window gets the focus back. */
function useRefreshOnFocus(enabled: boolean, refresh: () => void) {
  useEffect(() => {
    if (!enabled) return;
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [enabled, refresh]);
}

/** DS-003: what the console shows, and the actions it sends. Every rule stays on the server (D-015). */
export function useConsole(onLoggedOut: () => void) {
  const [view, setView] = useState<ConsoleView>({ kind: 'loading' });
  const [busy, setBusy] = useState<ConsoleBusy | null>(null);
  const [message, setMessage] = useState<ConsoleMessage | null>(null);

  const load = useCallback(async () => {
    try {
      setView({ kind: 'console', overview: await consoleOverview() });
    } catch (caught) {
      const failure = asApiError(caught);
      // 409 "Alege ghișeul.": no counter in this session yet, or the admin closed it (D-013).
      setView(failure.status === 409 ? { kind: 'picker' } : { kind: 'failed', message: failure.message });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useRefreshOnFocus(view.kind === 'console' && busy === null, load);
  useLiveRefresh(view.kind === 'console', load);

  async function act(action: ConsoleAction, serviceId?: string) {
    setBusy(action);
    setMessage(null);
    try {
      await consoleAction(action, serviceId);
      await load();
    } catch (caught) {
      const failure = asApiError(caught);
      setMessage({ kind: action === 'call' && failure.status === 404 ? 'notice' : 'error', text: failure.message });
      // The server answered, so its state may have moved on; after a network error the screen stays as it is.
      if (failure.status !== 0) await load();
    } finally {
      setBusy(null);
    }
  }

  async function leave() {
    setBusy('logout');
    setMessage(null);
    try {
      await logout();
      onLoggedOut();
    } catch {
      setMessage({ kind: 'error', text: LOGOUT_FAILED });
      setBusy(null);
    }
  }

  function retry() {
    setView({ kind: 'loading' });
    void load();
  }

  function changeCounter() {
    setMessage(null);
    setView({ kind: 'picker' });
  }

  return { view, busy, message, load, act, leave, retry, changeCounter };
}
