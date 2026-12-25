import { useCallback, useEffect, useState } from 'react';
import { asApiError, PublicTicket, ticket } from './api';
import { ErrorMessage, Hint, Notice } from './Message';
import { PushOptIn } from './PushOptIn';
import { estimateText, LATE_TEXT, NO_ESTIMATE_TEXT, TICKET_STATUS_LABELS, turnText } from './ticket-text';
import { useLiveRefresh } from './useLiveRefresh';

type TicketView =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string; canRetry: boolean }
  | { kind: 'ready'; ticket: PublicTicket };

/** DS-005: the client's own ticket, opened from /bon/<token>; it follows the live stream (R-04, T-01). */
export function TicketPage({ token }: { token: string }) {
  const [view, setView] = useState<TicketView>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const loaded = await ticket(token);
      setView({ kind: 'ready', ticket: loaded });
    } catch (caught) {
      const failure = asApiError(caught);
      // A failed reload keeps the last state; the reconnecting notice says it may be old.
      // A bad link (400) or an unknown ticket (404) will not get better by trying again.
      setView((current) =>
        current.kind === 'ready' ? current : { kind: 'failed', message: failure.message, canRetry: ![400, 404].includes(failure.status) },
      );
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);
  const lost = useLiveRefresh(view.kind === 'ready', load);

  function retry() {
    setView({ kind: 'loading' });
    void load();
  }

  return (
    <main className="page-center">
      <div className="card ticket-page" aria-busy={view.kind === 'loading'}>
        <p className="brand">Bonuri de ordine</p>
        <h1>Bonul tău</h1>
        {view.kind === 'loading' && <p className="subtitle">Se încarcă bonul…</p>}
        {view.kind === 'failed' && (
          <>
            <ErrorMessage text={view.message} />
            {view.canRetry && (
              <button className="button" type="button" onClick={retry}>
                Încearcă din nou
              </button>
            )}
          </>
        )}
        {view.kind === 'ready' && <TicketDetails token={token} ticket={view.ticket} lost={lost} />}
      </div>
    </main>
  );
}

function TicketDetails({ token, ticket: shown, lost }: { token: string; ticket: PublicTicket; lost: boolean }) {
  const active = shown.status === 'WAITING' || shown.status === 'CALLED';
  return (
    <>
      {lost && <Notice text="Reconectare… Ce vezi poate fi vechi." />}
      <div className="ticket">
        <p className="ticket-label">Bon</p>
        <p className="ticket-code">{shown.code}</p>
        <p className="ticket-service">{shown.serviceName}</p>
        <p className="ticket-status">
          <strong>{TICKET_STATUS_LABELS[shown.status]}</strong>
        </p>
      </div>
      {shown.late && <Hint text={LATE_TEXT} />}
      <p className={shown.status === 'CALLED' ? 'turn turn-now' : 'turn'} aria-live="polite">
        {turnText(shown)}
      </p>
      {shown.status === 'WAITING' &&
        (shown.estimate ? (
          <p className="estimate">{estimateText(shown.estimate)}</p>
        ) : (
          <p className="estimate estimate-none">{NO_ESTIMATE_TEXT}</p>
        ))}
      {shown.status === 'WAITING' && <PushOptIn token={token} />}
      {active && !lost && <p className="live-note">Pagina se actualizează singură.</p>}
    </>
  );
}
