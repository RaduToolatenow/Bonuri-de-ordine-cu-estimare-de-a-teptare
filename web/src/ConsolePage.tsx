import { ReactNode } from 'react';
import type { ConsoleOverview, User } from './api';
import { BUSY_LABELS, NO_OPEN_COUNTER, waitingText } from './console-text';
import { CounterPicker } from './CounterPicker';
import { ErrorMessage, Notice } from './Message';
import { PriorityPanel } from './PriorityForm';
import { ROLE_LABELS } from './roles';
import { TicketPanel } from './TicketPanel';
import { ConsoleMessage, useConsole } from './useConsole';

interface ConsolePageProps {
  user: User;
  onLoggedOut: () => void;
  /** To the appointments (DS-011). */
  onAppointments: () => void;
  /** Given only to a supervisor: to the reports (DS-012); an admin opens them from the admin screen. */
  onReports?: () => void;
  /** Given only to an admin: back to the admin screen (DS-004). */
  onAdmin?: () => void;
}

/** DS-003: the counter console. Staff pick a counter, then call and serve tickets (R-05). */
export function ConsolePage({ user, onLoggedOut, onAppointments, onReports, onAdmin }: ConsolePageProps) {
  const { view, busy, message, load, act, leave, retry, changeCounter } = useConsole(onLoggedOut);
  const disabled = busy !== null;

  const screenButton = ({ label, open }: { label: string; open: () => void }, wide: boolean) => (
    <button key={label} className={wide ? 'button button-secondary wide' : 'button button-secondary'} type="button" onClick={open} disabled={disabled}>
      {label}
    </button>
  );
  // The first screen takes an empty left slot; the others go under, two per row, a lone last one full width.
  const screens = [
    { label: 'Programări', open: onAppointments },
    ...(onReports ? [{ label: 'Rapoarte', open: onReports }] : []),
    ...(onAdmin ? [{ label: 'Administrare', open: onAdmin }] : []),
  ];
  const footer = (left?: ReactNode) => {
    const under = left ? screens : screens.slice(1);
    return (
      <div className="footer-actions">
        {left ?? screenButton(screens[0], false)}
        <button className="button button-secondary" type="button" onClick={leave} disabled={disabled}>
          {busy === 'logout' ? 'Se închide sesiunea…' : 'Ieși din cont'}
        </button>
        {under.map((screen, i) => screenButton(screen, under.length % 2 === 1 && i === under.length - 1))}
      </div>
    );
  };

  let title = 'Consola ghișeului';
  let body: ReactNode;
  if (view.kind === 'loading') {
    body = <p className="subtitle">Se încarcă…</p>;
  } else if (view.kind === 'failed') {
    body = (
      <>
        <ErrorMessage text={view.message} />
        <button className="button" type="button" onClick={retry}>
          Încearcă din nou
        </button>
      </>
    );
  } else if (view.kind === 'picker') {
    title = 'Alege ghișeul';
    body = (
      <>
        {message && <MessageBox message={message} />}
        <CounterPicker onPicked={load} footer={footer} emptyText={onAdmin ? NO_OPEN_COUNTER.admin : NO_OPEN_COUNTER.staff} />
      </>
    );
  } else {
    title = view.overview.counter.name;
    body = (
      <>
        <CounterBody overview={view.overview} busy={busy} message={message} onAct={act} />
        {footer(
          <button className="button button-secondary" type="button" onClick={changeCounter} disabled={disabled}>
            Schimbă ghișeul
          </button>,
        )}
      </>
    );
  }

  return (
    <main className="page-center">
      <div className="card console" aria-busy={view.kind === 'loading' || disabled}>
        <p className="brand">Bonuri de ordine</p>
        <h1>{title}</h1>
        {view.kind !== 'loading' && view.kind !== 'failed' && (
          <p className="subtitle">
            {user.fullName} · {ROLE_LABELS[user.role]}
          </p>
        )}
        {body}
      </div>
    </main>
  );
}

interface CounterBodyProps {
  overview: ConsoleOverview;
  busy: ReturnType<typeof useConsole>['busy'];
  message: ConsoleMessage | null;
  onAct: ReturnType<typeof useConsole>['act'];
}

/** The waiting count, then the ticket at the counter or the call button. */
function CounterBody({ overview, busy, message, onAct }: CounterBodyProps) {
  const messageBox = message && <MessageBox message={message} />;
  return (
    <>
      <p className="waiting">{waitingText(overview.waiting)}</p>
      {overview.current ? (
        <TicketPanel key={overview.current.id} ticket={overview.current} busy={busy} message={messageBox} onAct={onAct} />
      ) : (
        <>
          {messageBox}
          <div className="actions">
            <button className="button wide" type="button" disabled={busy !== null} onClick={() => onAct('call')}>
              {busy === 'call' ? BUSY_LABELS.call : 'Cheamă următorul'}
            </button>
          </div>
          <PriorityPanel disabled={busy !== null} />
        </>
      )}
    </>
  );
}

function MessageBox({ message }: { message: ConsoleMessage }) {
  return message.kind === 'error' ? <ErrorMessage text={message.text} /> : <Notice text={message.text} />;
}
