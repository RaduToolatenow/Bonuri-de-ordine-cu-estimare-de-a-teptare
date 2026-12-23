import { FormEvent, useEffect, useState } from 'react';
import { asApiError, markPriority, priorityCategories, PriorityCategory, PriorityMark } from './api';
import { ErrorMessage, Notice } from './Message';

const NONE = 'none';
const URGENT = 'urgent';
// The route needs a code; anything else about it is the server's to check (PATTERN-002).
const CODE_MISSING = 'Scrie codul bonului, de exemplu A012.';

type Result = { kind: 'saved' | 'error'; text: string } | null;

/** DS-009 (D-026): the "Bon prioritar" panel in the console; closed, it is one button. */
export function PriorityPanel({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="actions">
        <button className="button button-secondary wide" type="button" disabled={disabled} onClick={() => setOpen(true)}>
          Bon prioritar
        </button>
      </div>
    );
  }
  return <PriorityForm onClose={() => setOpen(false)} />;
}

/** The lane choice as the marks the server takes. */
function markOf(choice: string): PriorityMark {
  if (choice === URGENT) return { urgent: true, priorityCategoryId: null };
  return { urgent: false, priorityCategoryId: choice === NONE ? null : choice };
}

function PriorityForm({ onClose }: { onClose: () => void }) {
  const [categories, setCategories] = useState<PriorityCategory[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [choice, setChoice] = useState(NONE);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<Result>(null);

  useEffect(() => {
    priorityCategories().then(setCategories, (caught: unknown) => setLoadError(asApiError(caught).message));
  }, []);

  const options = [
    { value: NONE, label: 'Fără prioritate' },
    { value: URGENT, label: 'Urgență' },
    ...categories.map((category) => ({ value: category.id, label: category.name })),
  ];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = code.trim().toUpperCase();
    if (!typed) {
      setResult({ kind: 'error', text: CODE_MISSING });
      return;
    }
    setSaving(true);
    setResult(null);
    try {
      const saved = await markPriority(typed, markOf(choice));
      const label = options.find((option) => option.value === choice)?.label;
      setResult({ kind: 'saved', text: `${saved.code} este acum: ${label}.` });
      setCode('');
      setChoice(NONE);
    } catch (caught) {
      setResult({ kind: 'error', text: asApiError(caught).message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="priority" aria-labelledby="priority-title" onSubmit={handleSubmit} noValidate aria-busy={saving}>
      <h2 id="priority-title">Bon prioritar</h2>
      {loadError && <ErrorMessage text={loadError} />}
      {result && (result.kind === 'saved' ? <Notice text={result.text} /> : <ErrorMessage text={result.text} />)}
      <label htmlFor="priority-code">Codul bonului</label>
      <input
        id="priority-code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="de exemplu A012"
        autoComplete="off"
        maxLength={4}
        disabled={saving}
      />
      <label htmlFor="priority-lane">Prioritate</label>
      <select id="priority-lane" value={choice} onChange={(event) => setChoice(event.target.value)} disabled={saving}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Se salvează…' : 'Salvează'}
        </button>
        <button className="button button-secondary" type="button" disabled={saving} onClick={onClose}>
          Închide
        </button>
      </div>
    </form>
  );
}
