import { useState } from 'react';
import { logout, User } from './api';
import { ROLE_LABELS } from './roles';

export const LOGOUT_FAILED ='Nu am putut închide sesiunea. Încearcă din nou.';

/** DS-002: who is signed in, and the way out. */
export function SignedInCard({ user, onLoggedOut }: { user: User; onLoggedOut: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogout() {
    setError(null);
    setLeaving(true);
    try {
      await logout();
      onLoggedOut();
    } catch {
      setError(LOGOUT_FAILED);
      setLeaving(false);
    }
  }

  return (
    <main className="page-center">
      <div className="card" aria-busy={leaving}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Ești autentificat</h1>
        <dl className="identity">
          <dt>Nume</dt>
          <dd>{user.fullName}</dd>
          <dt>Email</dt>
          <dd>{user.email}</dd>
          <dt>Rol</dt>
          <dd>{ROLE_LABELS[user.role]}</dd>
        </dl>
        {error && (
          <p className="form-error" role="alert">
            <span aria-hidden="true">⚠</span> {error}
          </p>
        )}
        <button className="button button-secondary" type="button" onClick={handleLogout} disabled={leaving}>
          {leaving ? 'Se închide sesiunea…' : 'Ieși din cont'}
        </button>
      </div>
    </main>
  );
}
