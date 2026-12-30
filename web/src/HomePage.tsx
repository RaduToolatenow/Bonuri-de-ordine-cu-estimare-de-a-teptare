import { useCallback, useEffect, useState } from 'react';
import { display, DisplayState } from './api';
import { peopleWaitingText } from './console-text';
import { ErrorMessage, Notice } from './Message';
import { useLiveRefresh } from './useLiveRefresh';

const LOAD_FAILED = 'Nu am putut ajunge la server. Se reîncearcă singur.';

type QueueView = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; state: DisplayState };

/** DS-013 (D-033): the public home page at /, the same for everyone: take a ticket, book, and see who waits now. */
export function HomePage() {
  const [view, setView] = useState<QueueView>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const state = await display();
      setView({ kind: 'ready', state });
    } catch {
      // A failed reload keeps the last numbers; the reconnecting notice says they may be old.
      setView((current) => (current.kind === 'ready' ? current : { kind: 'failed' }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  const lost = useLiveRefresh(true, load);

  return (
    <main className="take">
      <header className="home-header">
        <p className="brand">Bonuri de ordine</p>
        <a className="button button-secondary" href="/cont">
          Intră în cont
        </a>
      </header>
      <div className="take-header">
        <h1>Vino când îți vine rândul</h1>
        <p className="hint">Ia un bon și urmărește-l pe telefon sau alege din timp o oră.</p>
      </div>
      <ul className="service-grid" aria-label="Ce poți face">
        <li>
          <a className="service-button" href="/bon">
            <span className="service-letter" aria-hidden="true">
              #
            </span>
            <span className="appointment-text">
              <span className="service-name">Ia un bon</span>
              <span className="appointment-hint">Alegi serviciul și intri la rând acum</span>
            </span>
          </a>
        </li>
        <li>
          <a className="service-button" href="/cont">
            <span className="service-letter" aria-hidden="true">
              ◷
            </span>
            <span className="appointment-text">
              <span className="service-name">Fă o programare</span>
              <span className="appointment-hint">Alegi ziua și ora, din contul tău</span>
            </span>
          </a>
        </li>
      </ul>
      <section className="home-queue" aria-busy={view.kind === 'loading'}>
        <h2 id="home-queue-title">Cine așteaptă acum</h2>
        {lost && view.kind === 'ready' && <Notice text="Reconectare… Numerele pot fi vechi." />}
        {view.kind === 'loading' && <p className="hint">Se încarcă…</p>}
        {view.kind === 'failed' && <ErrorMessage text={LOAD_FAILED} />}
        {view.kind === 'ready' && <WaitingList state={view.state} />}
      </section>
    </main>
  );
}

function WaitingList({ state }: { state: DisplayState }) {
  if (state.services.length === 0) return <p className="hint">Acum nu se dau bonuri. Întreabă la ghișeu.</p>;
  return (
    <ul className="home-queue-list" aria-labelledby="home-queue-title">
      {state.services.map((service) => (
        <li key={service.letter} className="home-queue-row">
          <span className="service-letter">{service.letter}</span>
          <span className="service-name">{service.name}</span>
          <span className="home-queue-count">{peopleWaitingText(state.waiting[service.letter])}</span>
        </li>
      ))}
    </ul>
  );
}
