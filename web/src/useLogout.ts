import { useState } from 'react';
import { logout } from './api';

export const LOGOUT_FAILED = 'Nu am putut închide sesiunea. Încearcă din nou.';

/** Ieși din cont in the footer of a screen (DS-004, DS-011, DS-012, DS-015). */
export function useLogout(onLoggedOut: () => void) {
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function leave() {
    setLeaving(true);
    setLogoutError(null);
    try {
      await logout();
      onLoggedOut();
    } catch {
      setLogoutError(LOGOUT_FAILED);
      setLeaving(false);
    }
  }

  return { leaving, logoutError, leave };
}
