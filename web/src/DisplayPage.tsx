import { useCallback, useEffect, useState } from 'react';
import { display, DisplayState } from './api';
import { STATUS_LABELS } from './console-text';
import { ThemeSwitch } from './ThemeSwitch';
import { useCallChime } from './useCallChime';
import { useLiveRefresh } from './useLiveRefresh';

/** DS-006: with more open counters than this, codes use --font-size-ticket-compact so all fit on the screen. */
const COMPACT_ABOVE = 4;
const LOAD_FAILED = 'Nu am putut ajunge la server. Se reîncearcă singur.';

type DisplayView = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; state: DisplayState };

/**
 * DS-006: the room display at /afisaj (R-03). No account: it follows the live stream (T-01), and
 * after a failed load it tries again when the stream reconnects. It chimes on each call (D-030);
 * its only controls are the theme switch and, while the browser blocks audio, Pornește sunetul.
 */
export function DisplayPage() {
  const [view, setView] = useState<DisplayView>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const state = await display();
      setView({ kind: 'ready', state });
    } catch {
      // A failed reload keeps the last state; the reconnecting notice says it may be old.
      setView((current) => (current.kind === 'ready' ? current : { kind: 'failed' }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  const lost = useLiveRefresh(true, load);
  const sound = useCallChime(view.kind === 'ready' ? view.state.lastCallAt : undefined);

  return (
    <main className="display">
      <header className="display-header">
        <h1>Bonuri chemate</h1>
        <div className="display-header-end">
          {lost ? (
            <p className="notice" role="status">
              <span aria-hidden="true">ℹ</span> Reconectare… Ce vedeți poate fi vechi.
            </p>
          ) : sound.blocked ? (
            <button className="button" type="button" onClick={sound.turnOn}>
              Pornește sunetul
            </button>
          ) : (
            <p className="brand">Bonuri de ordine</p>
          )}
          <ThemeSwitch />
        </div>
      </header>
      {view.kind === 'loading' && <p className="display-empty">Se încarcă…</p>}
      {view.kind === 'failed' && (
        <p className="display-error" role="alert">
          <span aria-hidden="true">⚠</span> {LOAD_FAILED}
        </p>
      )}
      {view.kind === 'ready' && (
        <>
          <Counters counters={view.state.counters} />
          <NextTickets services={view.state.services} />
        </>
      )}
    </main>
  );
}

/** The open counters with their tickets; the newest call is marked "Acum" (in words, not only by color). */
function Counters({ counters }: { counters: DisplayState['counters'] }) {
  if (counters.length === 0) return <p className="display-empty">Niciun ghișeu nu este deschis acum.</p>;
  const newest = counters.reduce<string | null>((latest, { ticket }) => {
    const calledAt = ticket?.calledAt ?? null;
    return calledAt !== null && (latest === null || calledAt > latest) ? calledAt : latest;
  }, null);
  return (
    <ul className={counters.length > COMPACT_ABOVE ? 'counters compact' : 'counters'} aria-label="Ghișee">
      {counters.map(({ name, ticket }) => {
        const isNewest = ticket !== null && ticket.calledAt !== null && ticket.calledAt === newest;
        return (
          <li key={name} className={isNewest ? 'counter now' : 'counter'}>
            {isNewest && <span className="now-badge">Acum</span>}
            <p className="counter-name">{name}</p>
            {ticket ? (
              <p className="counter-code">{ticket.code}</p>
            ) : (
              <p className="counter-code none" aria-label="Niciun bon">
                —
              </p>
            )}
            <p className="counter-status">{ticket ? STATUS_LABELS[ticket.status] : 'Liber'}</p>
          </li>
        );
      })}
    </ul>
  );
}

/** "Urmează": each active service with its next codes, in arrival order (the server picks them). */
function NextTickets({ services }: { services: DisplayState['services'] }) {
  return (
    <section className="next" aria-labelledby="next-title">
      <h2 id="next-title">Urmează</h2>
      {services.map((service) => (
        <div key={service.letter} className="next-service">
          <p className="next-name">
            {service.letter} · {service.name}
          </p>
          {service.next.length > 0 ? (
            <ul className="next-codes">
              {service.next.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ul>
          ) : (
            <p className="next-none">Nimeni în așteptare</p>
          )}
        </div>
      ))}
    </section>
  );
}
