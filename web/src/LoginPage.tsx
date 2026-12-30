import { FormEvent, useRef, useState } from 'react';
import { ApiError, login, NETWORK_ERROR, User } from './api';

const INVALID_EMAIL = 'Scrie o adresă de email validă.';

/** DS-001: the login form. */
export function LoginPage({ onLoggedIn }: { onLoggedIn: (user: User) => void }) {
  const emailRef = useRef<HTMLInputElement>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setFormError(null);

    // The browser's own email check; the server checks again (C-001).
    if (!email || emailRef.current?.validity.valid === false) {
      setEmailError(INVALID_EMAIL);
      emailRef.current?.focus();
      return;
    }
    setEmailError(null);

    setSubmitting(true);
    try {
      onLoggedIn(await login(email, password));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : NETWORK_ERROR);
      setSubmitting(false);
    }
  }

  return (
    <main className="page-center">
      <form className="card" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Autentificare</h1>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'email-error' : undefined}
          />
          {emailError && (
            <p className="field-error" id="email-error">
              {emailError}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="password">Parolă</label>
          <input id="password" name="password" type="password" autoComplete="current-password" />
        </div>
        {formError && (
          <p className="form-error" role="alert">
            <span aria-hidden="true">⚠</span> {formError}
          </p>
        )}
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? 'Se verifică…' : 'Intră în cont'}
        </button>
        <p className="card-link">
          Nu ai cont? <a href="/cont/nou">Creează cont</a>
        </p>
      </form>
    </main>
  );
}
