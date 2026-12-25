import { useCallback, useEffect, useState } from 'react';
import { asApiError, kioskSettings, Service, services, TakenTicket as Ticket, takeTicket } from './api';
import { AppointmentCodeForm } from './AppointmentCodeForm';
import { withDe } from './console-text';
import { ErrorMessage, Hint, Notice } from './Message';
import { QrCode } from './QrCode';
import { LATE_TEXT } from './ticket-text';
import { TicketPage } from './TicketPage';
import { useLiveRefresh } from './useLiveRefresh';

/** D-018: the tablet at the entrance (/chiosc) or the client's phone (/bon). */
export type TakeMode = 'kiosk' | 'phone';

const LOAD_FAILED = 'Nu am putut ajunge la server. Se reîncearcă singur.';

type ListView =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; services: Service[]; resetAfterSec: number | null };

interface Taken {
  code: string;
  serviceName: string;
  token: string;
  late: boolean;
}

/**
 * DS-007: the client picks a service and gets a ticket (R-02). The kiosk shows the code and a QR
 * to the ticket page, then goes back to the list; the phone opens the ticket page (DS-005).
 */
export function TakeTicketPage({ mode }: { mode: TakeMode }) {
  const [view, setView] = useState<ListView>({ kind: 'loading' });
  const [taking, setTaking] = useState<Service | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState<Taken | null>(null);
  const [typingCode, setTypingCode] = useState(false);
  const closeCode = useCallback(() => setTypingCode(false), []);

  const load = useCallback(async () => {
    try {
      const [list, settings] = await Promise.all([services(), mode === 'kiosk' ? kioskSettings() : null]);
      setView({ kind: 'ready', services: list, resetAfterSec: settings?.resetAfterSec ?? null });
    } catch {
      // A failed reload keeps the last list; the reconnecting notice says it may be old.
      setView((current) => (current.kind === 'ready' ? current : { kind: 'failed' }));
    }
  }, [mode]);

  useEffect(() => {
    void load();
  }, [load]);
  // On the phone the ticket page follows the stream once the ticket is taken.
  const lost = useLiveRefresh(mode === 'kiosk' || taken === null, load);

  const resetAfterSec = view.kind === 'ready' ? view.resetAfterSec : null;
  useEffect(() => {
    if (taken === null || resetAfterSec === null) return;
    const timer = setTimeout(() => setTaken(null), resetAfterSec * 1000);
    return () => clearTimeout(timer);
  }, [taken, resetAfterSec]);

  function show(ticket: Ticket, serviceName: string, late = false) {
    // The address becomes the ticket's own, so a reload or a bookmark keeps the ticket page.
    if (mode === 'phone') window.history.replaceState(null, '', `/bon/${ticket.publicToken}`);
    setTypingCode(false);
    setTaken({ code: ticket.code, serviceName, token: ticket.publicToken, late });
  }

  async function take(service: Service) {
    setTaking(service);
    setError(null);
    try {
      show(await takeTicket(service.id), service.name);
    } catch (caught) {
      setError(asApiError(caught).message);
    } finally {
      setTaking(null);
    }
  }

  if (taken && mode === 'phone') return <TicketPage token={taken.token} />;
  if (taken && resetAfterSec !== null) {
    return <TakenTicket taken={taken} resetAfterSec={resetAfterSec} onDone={() => setTaken(null)} />;
  }
  if (typingCode) {
    return <AppointmentCodeForm resetAfterSec={resetAfterSec} onTaken={(ticket) => show(ticket, ticket.serviceName, ticket.late)} onBack={closeCode} />;
  }
  function openCode() {
    setError(null);
    setTypingCode(true);
  }
  return (
    <main className="take" aria-busy={view.kind === 'loading' || taking !== null}>
      <header className="take-header">
        <p className="brand">Bonuri de ordine</p>
        <h1>Alege serviciul</h1>
        {view.kind === 'ready' && view.services.length > 0 && (
          <p className="hint">Atinge serviciul pentru care ai venit și primești un bon.</p>
        )}
      </header>
      {lost && view.kind === 'ready' && <Notice text="Reconectare… Lista poate fi veche." />}
      {taking && <Notice text={`Se ia bonul pentru ${taking.name}…`} />}
      {error && <ErrorMessage text={error} />}
      {view.kind === 'loading' && <p className="take-empty">Se încarcă…</p>}
      {view.kind === 'failed' && <ErrorMessage text={LOAD_FAILED} />}
      {view.kind === 'ready' && view.services.length > 0 && <AppointmentButton disabled={taking !== null} onClick={openCode} />}
      {view.kind === 'ready' && <ServiceList services={view.services} disabled={taking !== null} onTake={take} />}
    </main>
  );
}

/** D-028: the way in for a client with an appointment, above the services. */
function AppointmentButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <button className="service-button" type="button" disabled={disabled} onClick={onClick}>
      <span className="service-letter" aria-hidden="true">
        ◷
      </span>
      <span className="appointment-text">
        <span className="service-name">Am programare</span>
        <span className="appointment-hint">Scrii codul primit și iei bonul</span>
      </span>
    </button>
  );
}

function ServiceList({ services, disabled, onTake }: { services: Service[]; disabled: boolean; onTake: (service: Service) => void }) {
  if (services.length === 0) return <p className="take-empty">Acum nu se dau bonuri. Întreabă la ghișeu.</p>;
  return (
    <ul className="service-grid" aria-label="Servicii">
      {services.map((service) => (
        <li key={service.id}>
          <button className="service-button" type="button" disabled={disabled} onClick={() => onTake(service)}>
            <span className="service-letter">{service.letter}</span>
            <span className="service-name">{service.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The kiosk's taken ticket: the code, the service and a QR to the ticket page, until Gata or the reset. */
function TakenTicket({ taken, resetAfterSec, onDone }: { taken: Taken; resetAfterSec: number; onDone: () => void }) {
  return (
    <main className="take">
      <p className="brand">Bonuri de ordine</p>
      <section className="taken" aria-labelledby="taken-label">
        <div>
          <h1 className="taken-label" id="taken-label">
            Bonul tău
          </h1>
          <p className="taken-code">{taken.code}</p>
          <p className="taken-service">{taken.serviceName}</p>
          <p className="taken-hint">Așteaptă să fie chemat pe afișaj.</p>
          {taken.late && <Hint text={LATE_TEXT} />}
        </div>
        <div className="qr-box">
          <QrCode text={`${window.location.origin}/bon/${taken.token}`} label="Cod QR către pagina bonului" />
          <p className="qr-caption">Scanează ca să urmărești bonul pe telefon.</p>
        </div>
        <div className="taken-done">
          <button className="button" type="button" onClick={onDone}>
            Gata
          </button>
          <p>Ecranul revine singur în {withDe(resetAfterSec)} secunde.</p>
        </div>
      </section>
    </main>
  );
}
