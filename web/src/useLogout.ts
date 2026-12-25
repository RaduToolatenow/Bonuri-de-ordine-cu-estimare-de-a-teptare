import { useState } from 'react';
import { logout } from './api';
import { LOGOUT_FAILED } from './SignedInCard';

/** Ieși din cont in the footer of a staff screen (DS-004, DS-011, DS-012). */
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
