import { useCallback, useEffect, useState } from 'react';
import { asApiError, cancelAppointment, MyAppointment, myAppointments, MyAppointments, Service, services, User } from './api';
import { Loaded, LoadStatus, serviceLabel, useSave } from './admin-shared';
import { bucharestDay, formatPeriod, formatTimes } from './bucharest-time';
import { BookingForm } from './BookingForm';
import { ErrorMessage, Notice } from './Message';
import { ROLE_LABELS } from './roles';
import { spacedCode } from './ticket-text';
import { useLiveRefresh } from './useLiveRefresh';
import { useLogout } from './useLogout';

interface PageData extends MyAppointments {
  services: Service[];
}

/** "Joi, 7 ianuarie · 09:00–09:15" */
function whenOf({ windowStart, windowEnd }: MyAppointment): string {
  const day = bucharestDay(new Date(windowStart));
  return `${formatPeriod(day, day)} · ${formatTimes(windowStart, windowEnd)}`;
}

/** DS-015 (D-031): a client's appointments with their codes, and the form to book one. */
export function MyAppointmentsPage({ user, onLoggedOut }: { user: User; onLoggedOut: () => void }) {
  const [state, setState] = useState<Loaded<PageData>>({ kind: 'loading' });
  const [booked, setBooked] = useState<MyAppointment | null>(null);
  // Counts the reloads, so the free hours are asked for again with each one.
  const [version, setVersion] = useState(0);
  const { leaving, logoutError, leave } = useLogout(onLoggedOut);

  const load = useCallback(async () => {
    try {
      const [mine, active] = await Promise.all([myAppointments(), services()]);
      setState({ kind: 'ready', data: { ...mine, services: active } });
      setVersion((current) => current + 1);
    } catch (caught) {
      // A failed reload keeps the last list; the reconnecting notice says it may be old.
      setState((current) => (current.kind === 'ready' ? current : { kind: 'failed', message: asApiError(caught).message }));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const lost = useLiveRefresh(true, load);

  function retry() {
    setState({ kind: 'loading' });
    void load();
  }

  async function changed(saved: MyAppointment | null) {
    setBooked(saved);
    await load();
  }

  return (
    <main className="page-center">
      <div className="card console admin" aria-busy={state.kind === 'loading'}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Programările mele</h1>
        <p className="subtitle">
          {user.fullName} · {ROLE_LABELS[user.role]}
        </p>
        {state.kind === 'ready' ? (
          <>
            {lost && <Notice text="Reconectare… Lista poate fi veche." />}
            {booked && <BookedAppointment appointment={booked} />}
            <MyList appointments={state.data.appointments} onCancelled={() => changed(null)} />
            {state.data.canBook ? (
              <BookingForm services={state.data.services} version={version} onBooked={changed} onRefused={load} />
            ) : (
              <Notice text={`Ai ${state.data.maxUpcoming} programări, cel mult câte se pot face. Anulează una ca să faci alta.`} />
            )}
          </>
        ) : (
          <LoadStatus state={state} loadingText="Se încarcă programările…" onRetry={retry} />
        )}
        {logoutError && <ErrorMessage text={logoutError} />}
        <div className="footer-actions">
          <a className="button button-secondary" href="/">
            Pagina principală
          </a>
          <button className="button button-secondary" type="button" onClick={leave} disabled={leaving}>
            {leaving ? 'Se închide sesiunea…' : 'Ieși din cont'}
          </button>
        </div>
      </div>
    </main>
  );
}

/** Right after booking: the code, large, and what to do with it. */
function BookedAppointment({ appointment }: { appointment: MyAppointment }) {
  return (
    <div className="ticket" role="status">
      <p className="ticket-label">
        Programare făcută · {whenOf(appointment)} · {serviceLabel(appointment.service)}
      </p>
      <p className="ticket-code">{spacedCode(appointment.code)}</p>
      <p className="ticket-status">
        Când ajungi, scrie codul la chioșc sau pe telefon, la „Am programare”. Dacă întârzii prea mult, intri la rând cu ceilalți.
      </p>
    </div>
  );
}

/** The client's appointments; one whose ticket was not taken is cancelled only after they confirm it. */
function MyList({ appointments, onCancelled }: { appointments: MyAppointment[]; onCancelled: () => Promise<void> }) {
  const cancelling = useSave();
  const [asking, setAsking] = useState<string | null>(null);

  if (appointments.length === 0) return <Notice text="Nu ai nicio programare. Alege mai jos serviciul, ziua și ora." />;

  function ask(id: string | null) {
    cancelling.setError(null);
    setAsking(id);
  }

  async function cancel(id: string) {
    if (await cancelling.run(() => cancelAppointment(id))) {
      setAsking(null);
      await onCancelled();
    }
  }

  return (
    <>
      {cancelling.error && <ErrorMessage text={cancelling.error} />}
      <ul className="break-list appointment-list" aria-label="Programările mele">
        {appointments.map((item) => {
          const when = whenOf(item);
          const inSentence = when.charAt(0).toLowerCase() + when.slice(1).replace(' · ', ', ');
          return (
            <li key={item.id} className="break-item">
              <div>
                <p className="row-name">{when}</p>
                <p className="row-name">{serviceLabel(item.service)}</p>
                <p className="appointment-meta">
                  Cod <strong>{spacedCode(item.code)}</strong>
                  {item.ticketCode && (
                    <>
                      {' '}
                      · <strong>Bon luat</strong> · <a href={`/bon/${item.ticketToken}`}>bonul {item.ticketCode}</a>
                    </>
                  )}
                </p>
              </div>
              {!item.ticketCode &&
                (asking === item.id ? (
                  <div className="confirm" role="group" aria-labelledby={`confirm-${item.id}`}>
                    <p id={`confirm-${item.id}`}>Anulezi programarea de {inSentence}? Ora devine liberă pentru altcineva.</p>
                    <div className="actions">
                      <button className="button button-danger" type="button" disabled={cancelling.saving} onClick={() => cancel(item.id)}>
                        {cancelling.saving ? 'Se anulează…' : 'Anulează programarea'}
                      </button>
                      <button className="button button-secondary" type="button" disabled={cancelling.saving} onClick={() => ask(null)}>
                        Păstrează programarea
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="button button-danger"
                    type="button"
                    aria-label={`Anulează programarea de ${inSentence}`}
                    disabled={cancelling.saving}
                    onClick={() => ask(item.id)}
                  >
                    Anulează
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
    </>
  );
}
