import { useEffect } from 'react';

/**
 * T-01, D-017: listens to the live stream while `enabled`, and reloads the screen's state when
 * the stream opens or reopens (the browser reconnects on its own) and on each `changed`.
 */
export function useLiveRefresh(enabled: boolean, reload: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const source = new EventSource('/api/stream');
    source.addEventListener('open', reload);
    source.addEventListener('changed', reload);
    return () => source.close();
  }, [enabled, reload]);
}
