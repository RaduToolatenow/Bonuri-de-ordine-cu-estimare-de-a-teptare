import { useCallback, useEffect, useState } from 'react';
import { asApiError, Service } from './api';
import { ErrorMessage } from './Message';

/** DS-004: shared by the two admin tabs. Every rule stays on the server; these only show its answers. */

export type Loaded<T> = { kind: 'loading' } | { kind: 'failed'; message: string } | { kind: 'ready'; data: T };

/** Loads once; `refresh` reloads in place after a save, `retry` shows the loading text again. */
export function useLoad<T>(loader: () => Promise<T>) {
  const [state, setState] = useState<Loaded<T>>({ kind: 'loading' });

  const refresh = useCallback(async () => {
    try {
      setState({ kind: 'ready', data: await loader() });
    } catch (caught) {
      setState({ kind: 'failed', message: asApiError(caught).message });
    }
  }, [loader]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function retry() {
    setState({ kind: 'loading' });
    void refresh();
  }

  return { state, refresh, retry };
}

/** One save at a time: `run` answers whether it worked and keeps the server's message when not. */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(asApiError(caught).message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { saving, error, setError, run };
}

/** The loading text, or the error with a retry; null once the data is there. */
export function LoadStatus<T>({ state, loadingText, onRetry }: { state: Loaded<T>; loadingText: string; onRetry: () => void }) {
  if (state.kind === 'loading') return <p className="subtitle">{loadingText}</p>;
  if (state.kind === 'failed') {
    return (
      <>
        <ErrorMessage text={state.message} />
        <button className="button" type="button" onClick={onRetry}>
          Încearcă din nou
        </button>
      </>
    );
  }
  return null;
}

export const serviceLabel = (service: Pick<Service, 'letter' | 'name'>) => `${service.letter} · ${service.name}`;

export const DURATION_LABEL = 'Durată inițială (minute)';
export const DURATION_INVALID = 'Scrie durata în minute: un număr întreg între 1 și 240.';
const MAX_MINUTES = 240; // the server's limit of 4 hours (admin.dto.ts), in the unit the admin types

/** Whole minutes typed by the admin, as the seconds the server stores; null when it is not one. */
export function minutesToSeconds(typed: string): number | null {
  const text = typed.trim();
  if (!/^\d+$/.test(text)) return null;
  const minutes = Number(text);
  return minutes >= 1 && minutes <= MAX_MINUTES ? minutes * 60 : null;
}

/** Seconds as minutes in Romanian ("5", "2,5"). */
export const formatMinutes = (seconds: number) => (seconds / 60).toLocaleString('ro-RO', { maximumFractionDigits: 1 });

/** The duration input, with its error under it (DESIGN.md: card form). */
export function DurationField({ id, defaultValue, error }: { id: string; defaultValue?: string; error: string | null }) {
  return (
    <div className="field">
      <label htmlFor={id}>{DURATION_LABEL}</label>
      <input
        id={id}
        name="duration"
        inputMode="numeric"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
