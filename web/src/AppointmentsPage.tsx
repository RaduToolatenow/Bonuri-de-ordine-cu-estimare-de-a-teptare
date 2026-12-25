import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { addAppointment, Appointment, appointments, asApiError, logout, removeAppointment, Service, services, User } from './api';
import { Loaded, LoadStatus, serviceLabel, useSave } from './admin-shared';
import { bucharestDay, bucharestToIso, formatDay, formatTimes } from './bucharest-time';
import { ErrorMessage, Notice } from './Message';
import { ROLE_LABELS } from './roles';
import { LOGOUT_FAILED } from './SignedInCard';
import { useLiveRefresh } from './useLiveRefresh';

interface DayData {
  appointments: Appointment[];
  services: Service[];
}

/** The appointments of one day, following the live stream; a failed reload keeps the last list. */
function useDay(day: string) {
  const [state, setState] = useState<Loaded<DayData>>({ kind: 'loading' });
  const shownDay = useRef(day);

  const load = useCallback(async () => {
    let next: Loaded<DayData>;
    try {
      const [list, active] = await Promise.all([appointments(day), services()]);
      next = { kind: 'ready', data: { appointments: list, services: active } };
    } catch (caught) {
      next = { kind: 'failed', message: asApiError(caught).message };
    }
    // An answer for a day no longer on the screen is dropped.
    if (shownDay.current !== day) return;
    setState((current) => (next.kind === 'failed' && current.kind === 'ready' ? current : next));
  }, [day]);

  const start = useCallback(() => {
    shownDay.current = day;
    setState({ kind: 'loading' });
    void load();
  }, [day, load]);
  useEffect(start, [start]);
  const lost = useLiveRefresh(true, load);

  return { state, lost, load, retry: start };
}

/** The code in two groups, easier to read out: 3F7 A9C. */
const spacedCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
const timesOf = (item: Appointment) => formatTimes(item.windowStart, item.windowEnd);

interface AppointmentsPageProps {
  user: User;
  onLoggedOut: () => void;
  onConsole: () => void;
}

/** DS-011 (D-028): staff book appointments for a day, tell the client the code, and see who came. */
export function AppointmentsPage({ user, onLoggedOut, onConsole }: AppointmentsPageProps) {
  const [day, setDay] = useState(() => bucharestDay(new Date()));
  const [added, setAdded] = useState<Appointment | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const { state, lost, load, retry } = useDay(day);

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

  function pickDay(next: string) {
    setAdded(null);
    setDay(next);
  }

  async function changed(saved: Appointment | null) {
    setAdded(saved);
    await load();
  }

  return (
    <main className="page-center">
      <div className="card console admin" aria-busy={state.kind === 'loading'}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Programări</h1>
        <p className="subtitle">
          {user.fullName} · {ROLE_LABELS[user.role]}
        </p>
        <div className="field">
          <label htmlFor="appointments-day">Ziua</label>
          <input id="appointments-day" type="date" value={day} onChange={(event) => pickDay(event.target.value)} />
        </div>
        {state.kind === 'ready' ? (
          <>
            {lost && <Notice text="Reconectare… Lista poate fi veche." />}
            {added && <AddedAppointment appointment={added} />}
            <AppointmentList appointments={state.data.appointments} onDeleted={() => changed(null)} />
            <AddAppointment key={day} day={day} services={state.data.services} onAdded={changed} />
          </>
        ) : (
          <LoadStatus state={state} loadingText="Se încarcă programările…" onRetry={retry} />
        )}
        {logoutError && <ErrorMessage text={logoutError} />}
        <div className="footer-actions">
          <button className="button button-secondary" type="button" onClick={onConsole} disabled={leaving}>
            Consola ghișeului
          </button>
          <button className="button button-secondary" type="button" onClick={leave} disabled={leaving}>
            {leaving ? 'Se închide sesiunea…' : 'Ieși din cont'}
          </button>
        </div>
      </div>
    </main>
  );
}

/** Right after a save: the code, large, for staff to tell the client. */
function AddedAppointment({ appointment }: { appointment: Appointment }) {
  return (
    <div className="ticket" role="status">
      <p className="ticket-label">
        Programare adăugată · {timesOf(appointment)} · {serviceLabel(appointment.service)}
      </p>
      <p className="ticket-code">{spacedCode(appointment.code)}</p>
      <p className="ticket-status">Spune-i clientului codul. Îl scrie la chioșc sau pe telefon când ajunge.</p>
    </div>
  );
}

/** The day's appointments; an unused one is deleted only after staff confirm it. */
function AppointmentList({ appointments: list, onDeleted }: { appointments: Appointment[]; onDeleted: () => Promise<void> }) {
  const deleting = useSave();
  const [asking, setAsking] = useState<string | null>(null);

  if (list.length === 0) return <Notice text="Nicio programare în această zi. Adaugă una mai jos." />;

  function ask(id: string | null) {
    deleting.setError(null);
    setAsking(id);
  }

  async function remove(id: string) {
    if (await deleting.run(() => removeAppointment(id))) {
      setAsking(null);
      await onDeleted();
    }
  }

  return (
    <>
      {deleting.error && <ErrorMessage text={deleting.error} />}
      <ul className="break-list appointment-list" aria-label="Programările zilei">
        {list.map((item) => (
          <li key={item.id} className="break-item">
            <div>
              <p className="row-name">
                {timesOf(item)} · {serviceLabel(item.service)}
              </p>
              <p className="appointment-meta">
                Cod <strong>{spacedCode(item.code)}</strong> ·{' '}
                {item.ticketCode ? (
                  <>
                    <strong>A venit</strong> · bonul {item.ticketCode}
                  </>
                ) : (
                  'Nu a venit încă'
                )}
              </p>
            </div>
            {!item.ticketCode &&
              (asking === item.id ? (
                <div className="confirm" role="group" aria-labelledby={`confirm-${item.id}`}>
                  <p id={`confirm-${item.id}`}>
                    Ștergi programarea de la {timesOf(item)}, codul {spacedCode(item.code)}?
                  </p>
                  <div className="actions">
                    <button className="button button-danger" type="button" disabled={deleting.saving} onClick={() => remove(item.id)}>
                      {deleting.saving ? 'Se șterge…' : 'Șterge programarea'}
                    </button>
                    <button className="button button-secondary" type="button" disabled={deleting.saving} onClick={() => ask(null)}>
                      Renunță
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="button button-danger"
                  type="button"
                  aria-label={`Șterge programarea de la ${timesOf(item)}`}
                  disabled={deleting.saving}
                  onClick={() => ask(item.id)}
                >
                  Șterge
                </button>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}

interface AddAppointmentProps {
  day: string;
  services: Service[];
  onAdded: (saved: Appointment) => Promise<void>;
}

/** The add form: the browser only turns Bucharest time into UTC; every rule is the server's (PATTERN-002). */
function AddAppointment({ day, services: active, onAdded }: AddAppointmentProps) {
  const adding = useSave();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    // An empty or impossible value goes out empty, so the server answers with its own message.
    const at = (field: string) => bucharestToIso(day, String(data.get(field) ?? '')) ?? '';
    const serviceId = String(data.get('service') ?? '');
    let saved: Appointment | null = null;
    await adding.run(async () => {
      saved = await addAppointment({ serviceId, windowStart: at('from'), windowEnd: at('to') });
    });
    if (saved) {
      formElement.reset();
      await onAdded(saved);
    }
  }

  return (
    <form className="add-form" onSubmit={handleSubmit} noValidate aria-busy={adding.saving}>
      <h2>Adaugă o programare {formatDay(day)}</h2>
      <div className="appointment-fields">
        <div className="field">
          <label htmlFor="appointment-service">Serviciul</label>
          <select id="appointment-service" name="service">
            {active.map((service) => (
              <option key={service.id} value={service.id}>
                {serviceLabel(service)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="appointment-from">De la</label>
          <input id="appointment-from" name="from" type="time" />
        </div>
        <div className="field">
          <label htmlFor="appointment-to">Până la</label>
          <input id="appointment-to" name="to" type="time" />
        </div>
      </div>
      {adding.error && <ErrorMessage text={adding.error} />}
      <button className="button" type="submit" disabled={adding.saving}>
        {adding.saving ? 'Se adaugă…' : 'Adaugă programarea'}
      </button>
    </form>
  );
}
