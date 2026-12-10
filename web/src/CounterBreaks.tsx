import { FormEvent, useCallback, useState } from 'react';
import { addBreak, Counter, CounterBreak, counterBreaks, removeBreak } from './api';
import { LoadStatus, useLoad, useSave } from './admin-shared';
import { bucharestDay, bucharestToIso, dayStartIso, formatBreak } from './bucharest-time';
import { ErrorMessage, Notice } from './Message';

/** DS-004, tab Ghișee: the breaks of one counter from today on, typed and shown in Bucharest time (D-020). */
export function CounterBreaks({ counter, onClose }: { counter: Counter; onClose: () => void }) {
  const loader = useCallback(() => counterBreaks(counter.id, dayStartIso(new Date())), [counter.id]);
  const { state, refresh, retry } = useLoad(loader);
  const headingId = `breaks-${counter.id}`;

  return (
    <section className="row-edit" aria-labelledby={headingId}>
      <h3 id={headingId}>Pauzele ghișeului {counter.name}</h3>
      {state.kind === 'ready' ? (
        <>
          <BreakList counterId={counter.id} breaks={state.data} onChanged={refresh} />
          <AddBreak counterId={counter.id} onAdded={refresh} />
        </>
      ) : (
        <LoadStatus state={state} loadingText="Se încarcă pauzele…" onRetry={retry} />
      )}
      <button className="button button-secondary" type="button" onClick={onClose}>
        Închide
      </button>
    </section>
  );
}

interface BreakListProps {
  counterId: string;
  breaks: CounterBreak[];
  onChanged: () => Promise<void>;
}

/** The breaks, each deleted only after the admin confirms it. */
function BreakList({ counterId, breaks, onChanged }: BreakListProps) {
  const deleting = useSave();
  const [asking, setAsking] = useState<string | null>(null);

  if (breaks.length === 0) return <Notice text="Nicio pauză de azi încolo. Adaugă una mai jos." />;
  const now = new Date();

  function ask(breakId: string | null) {
    deleting.setError(null);
    setAsking(breakId);
  }

  async function remove(breakId: string) {
    if (await deleting.run(() => removeBreak(counterId, breakId))) {
      setAsking(null);
      await onChanged();
    }
  }

  return (
    <>
      {deleting.error && <ErrorMessage text={deleting.error} />}
      <ul className="break-list" aria-label="Pauze">
        {breaks.map((item) => {
          const words = formatBreak(item.startsAt, item.endsAt, now);
          return (
            <li key={item.id} className="break-item">
              <p>{words}</p>
              {asking === item.id ? (
                <div className="confirm" role="group" aria-labelledby={`confirm-${item.id}`}>
                  <p id={`confirm-${item.id}`}>Ștergi pauza de {words.charAt(0).toLowerCase() + words.slice(1)}?</p>
                  <div className="actions">
                    <button className="button button-danger" type="button" disabled={deleting.saving} onClick={() => remove(item.id)}>
                      {deleting.saving ? 'Se șterge…' : 'Șterge pauza'}
                    </button>
                    <button className="button button-secondary" type="button" disabled={deleting.saving} onClick={() => ask(null)}>
                      Renunță
                    </button>
                  </div>
                </div>
              ) : (
                <button className="button button-danger" type="button" disabled={deleting.saving} onClick={() => ask(item.id)}>
                  Șterge
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The add form: the browser only turns Bucharest time into UTC; every rule is the server's (PATTERN-002). */
function AddBreak({ counterId, onAdded }: { counterId: string; onAdded: () => Promise<void> }) {
  const adding = useSave();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    const day = String(data.get('day') ?? '');
    // An empty or impossible value goes out empty, so the server answers with its own message.
    const at = (field: string) => bucharestToIso(day, String(data.get(field) ?? '')) ?? '';
    if (await adding.run(() => addBreak(counterId, { startsAt: at('from'), endsAt: at('to') }))) {
      formElement.reset();
      await onAdded();
    }
  }

  return (
    <form className="break-add" onSubmit={handleSubmit} noValidate aria-busy={adding.saving}>
      <div className="break-fields">
        <div className="field">
          <label htmlFor={`break-day-${counterId}`}>Ziua</label>
          <input id={`break-day-${counterId}`} name="day" type="date" defaultValue={bucharestDay(new Date())} />
        </div>
        <div className="field">
          <label htmlFor={`break-from-${counterId}`}>De la</label>
          <input id={`break-from-${counterId}`} name="from" type="time" />
        </div>
        <div className="field">
          <label htmlFor={`break-to-${counterId}`}>Până la</label>
          <input id={`break-to-${counterId}`} name="to" type="time" />
        </div>
      </div>
      {adding.error && <ErrorMessage text={adding.error} />}
      <button className="button" type="submit" disabled={adding.saving}>
        {adding.saving ? 'Se adaugă…' : 'Adaugă pauza'}
      </button>
    </form>
  );
}
