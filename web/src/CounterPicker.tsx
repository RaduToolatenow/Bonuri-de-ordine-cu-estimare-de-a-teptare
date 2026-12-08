import { ReactNode, useCallback, useEffect, useState } from 'react';
import { asApiError, Counter, counters, pickCounter } from './api';
import { ErrorMessage, Notice } from './Message';

type PickerState = { kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'ready'; counters: Counter[] };

interface CounterPickerProps {
  onPicked: () => void;
  /** The console's footer, with an optional button on its left. */
  footer: (left?: ReactNode) => ReactNode;
  /** What to say when no counter is open (NO_OPEN_COUNTER). */
  emptyText: string;
}

/** DS-003: the operator picks an open counter for the session (D-013). */
export function CounterPicker({ onPicked, footer, emptyText }: CounterPickerProps) {
  const [state, setState] = useState<PickerState>({ kind: 'loading' });
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const all = await counters();
      setState({ kind: 'ready', counters: all.filter((counter) => counter.active) });
    } catch (caught) {
      setState({ kind: 'failed', message: asApiError(caught).message });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function pick(counterId: string) {
    setPicking(true);
    setError(null);
    try {
      await pickCounter(counterId);
      onPicked();
    } catch (caught) {
      setError(asApiError(caught).message);
      setPicking(false);
    }
  }

  if (state.kind === 'loading') return <p className="subtitle">Se încarcă ghișeele…</p>;
  if (state.kind === 'failed') {
    return (
      <>
        <ErrorMessage text={state.message} />
        {footer(<SecondaryButton onClick={load}>Încearcă din nou</SecondaryButton>)}
      </>
    );
  }
  if (state.counters.length === 0) {
    return (
      <>
        <Notice text={emptyText} />
        {footer(<SecondaryButton onClick={load}>Reîncarcă</SecondaryButton>)}
      </>
    );
  }
  return (
    <>
      {error && <ErrorMessage text={error} />}
      <ul className="counter-list">
        {state.counters.map((counter) => (
          <li key={counter.id}>
            <button className="button button-secondary" type="button" disabled={picking} onClick={() => pick(counter.id)}>
              {counter.name}
            </button>
          </li>
        ))}
      </ul>
      {footer()}
    </>
  );
}

function SecondaryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="button button-secondary" type="button" onClick={onClick}>
      {children}
    </button>
  );
}
