import { FormEvent, useEffect, useState } from 'react';
import { AppointmentTicket, asApiError, takeAppointmentTicket } from './api';
import { withDe } from './console-text';
import { ErrorMessage } from './Message';

interface AppointmentCodeFormProps {
  /** The kiosk's seconds before it goes back on its own (D-018); null on the phone. */
  resetAfterSec: number | null;
  onTaken: (ticket: AppointmentTicket) => void;
  onBack: () => void;
}

/** DS-007 (D-028): a client with an appointment types its code and gets the ticket. */
export function AppointmentCodeForm({ resetAfterSec, onTaken, onBack }: AppointmentCodeFormProps) {
  const [code, setCode] = useState('');
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each letter typed and each answer starts the count again, so only a form left alone closes.
  useEffect(() => {
    if (resetAfterSec === null || taking) return;
    const timer = setTimeout(onBack, resetAfterSec * 1000);
    return () => clearTimeout(timer);
  }, [resetAfterSec, taking, code, error, onBack]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTaking(true);
    setError(null);
    try {
      onTaken(await takeAppointmentTicket(code));
    } catch (caught) {
      setError(asApiError(caught).message);
      setTaking(false);
    }
  }

  return (
    <main className="take" aria-busy={taking}>
      <header className="take-header">
        <p className="brand">Bonuri de ordine</p>
        <h1>Scrie codul programării</h1>
        <p className="hint">L-ai primit când ți-ai făcut programarea.</p>
      </header>
      {error && <ErrorMessage text={error} />}
      <form className="code-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="appointment-code">Codul programării (6 litere și cifre)</label>
        <input
          id="appointment-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="de ex. 3F7 A9C"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={7}
          autoFocus
          disabled={taking}
        />
        <button className="button" type="submit" disabled={taking}>
          {taking ? 'Se ia bonul…' : 'Ia bonul'}
        </button>
        <button className="button button-secondary" type="button" disabled={taking} onClick={onBack}>
          Înapoi la servicii
        </button>
        {resetAfterSec !== null && (
          <p className="code-note">Ecranul revine singur la servicii după {withDe(resetAfterSec)} secunde fără atingere.</p>
        )}
      </form>
    </main>
  );
}
