import { useEffect, useState } from 'react';

/**
 * T-01, D-017: listens to the live stream while `enabled`, and reloads the screen's state when
 * the stream opens or reopens (the browser reconnects on its own) and on each `changed`.
 * Answers whether the connection is lost, so a screen can say its data may be old.
 */
export function useLiveRefresh(enabled: boolean, reload: () => void): boolean {
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const source = new EventSource('/api/stream');
    source.addEventListener('open', () => {
      setLost(false);
      reload();
    });
    source.addEventListener('error', () => setLost(true));
    source.addEventListener('changed', reload);
    return () => source.close();
  }, [enabled, reload]);

  return lost;
}
