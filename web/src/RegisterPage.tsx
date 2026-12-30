import { FormEvent, useRef, useState } from 'react';
import { asApiError, register, User } from './api';
import { ErrorMessage } from './Message';

/** The server's rule (register.dto.ts), told before the client types. */
const MIN_PASSWORD = 10;

type Field = 'fullName' | 'email' | 'password';

/** DS-014 (D-032): a client creates an account, needed only to book online. */
export function RegisterPage({ onRegistered }: { onRegistered: (user: User) => void }) {
  const form = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (field: Field) => String(data.get(field) ?? '');
    const account = { fullName: value('fullName').trim(), email: value('email').trim(), password: value('password') };
    const input = (field: Field) => form.current?.elements.namedItem(field) as HTMLInputElement;

    // Checked here to show each error under its field; the server checks again (C-001).
    const found: Partial<Record<Field, string>> = {};
    if (!account.fullName) found.fullName = 'Scrie numele tău.';
    if (!account.email || !input('email').validity.valid) found.email = 'Scrie o adresă de email validă.';
    if (account.password.length < MIN_PASSWORD) found.password = `Parola are cel puțin ${MIN_PASSWORD} caractere.`;
    setErrors(found);
    setFormError(null);
    const [first] = Object.keys(found) as Field[];
    if (first) {
      input(first).focus();
      return;
    }

    setSubmitting(true);
    try {
      onRegistered(await register(account));
    } catch (caught) {
      setFormError(asApiError(caught).message);
      setSubmitting(false);
    }
  }

  return (
    <main className="page-center">
      <form ref={form} className="card" onSubmit={handleSubmit} noValidate aria-busy={submitting}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Creează cont</h1>
        <p className="subtitle">Ai nevoie de cont doar ca să faci o programare. Pentru un bon nu ai nevoie.</p>
        <TextField name="fullName" label="Nume" type="text" autoComplete="name" error={errors.fullName} />
        <TextField name="email" label="Email" type="email" autoComplete="email" error={errors.email} />
        <TextField
          name="password"
          label="Parolă"
          type="password"
          autoComplete="new-password"
          error={errors.password}
          hint={`Cel puțin ${MIN_PASSWORD} caractere.`}
        />
        {formError && <ErrorMessage text={formError} />}
        <button className="button" type="submit" disabled={submitting}>
          {submitting ? 'Se creează contul…' : 'Creează contul'}
        </button>
        <p className="card-link">
          Ai deja cont? <a href="/cont">Intră în cont</a>
        </p>
      </form>
    </main>
  );
}

interface TextFieldProps {
  name: Field;
  label: string;
  type: string;
  autoComplete: string;
  error?: string;
  hint?: string;
}

/** An input with its error, or its hint, under it. */
function TextField({ name, label, type, autoComplete, error, hint }: TextFieldProps) {
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${name}-note` : undefined}
      />
      {note && (
        <p className={error ? 'field-error' : 'field-hint'} id={`${name}-note`}>
          {note}
        </p>
      )}
    </div>
  );
}
