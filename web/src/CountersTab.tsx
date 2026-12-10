import { FormEvent, useState } from 'react';
import { AdminService, adminServices, Counter, counters, createCounter, setCounterServices, updateCounter } from './api';
import { LoadStatus, serviceLabel, useLoad, useSave } from './admin-shared';
import { CounterBreaks } from './CounterBreaks';
import { ErrorMessage, Notice } from './Message';

interface CountersData {
  counters: Counter[];
  services: AdminService[];
}

const loadCounters = async (): Promise<CountersData> => {
  const [all, services] = await Promise.all([counters(), adminServices()]);
  return { counters: all, services };
};

type Part = 'name' | 'services' | 'breaks';
type Editing = { id: string; part: Part } | null;

/** DS-004, tab Ghișee: every counter, open or closed, the services it serves, its breaks, and the add form (R-01). */
export function CountersTab() {
  const { state, refresh, retry } = useLoad(loadCounters);
  const rows = useSave();
  const [editing, setEditing] = useState<Editing>(null);

  if (state.kind !== 'ready') return <LoadStatus state={state} loadingText="Se încarcă ghișeele…" onRetry={retry} />;
  const { services } = state.data;

  async function save(action: () => Promise<unknown>) {
    if (await rows.run(action)) {
      setEditing(null);
      await refresh();
    }
  }

  function edit(next: Editing) {
    rows.setError(null);
    setEditing(next);
  }

  function rowOf(counter: Counter) {
    const cancel = () => edit(null);
    if (editing?.id === counter.id && editing.part === 'name') {
      const onSave = (name: string) => save(() => updateCounter(counter.id, { name }));
      return <RenameCounter counter={counter} saving={rows.saving} error={rows.error} onSave={onSave} onCancel={cancel} />;
    }
    if (editing?.id === counter.id && editing.part === 'breaks') {
      return <CounterBreaks counter={counter} onClose={cancel} />;
    }
    if (editing?.id === counter.id) {
      const onSave = (ids: string[]) => save(() => setCounterServices(counter.id, ids));
      return (
        <CounterServices
          counter={counter}
          services={services}
          saving={rows.saving}
          error={rows.error}
          onSave={onSave}
          onCancel={cancel}
        />
      );
    }
    return (
      <CounterSummary
        counter={counter}
        services={services}
        disabled={rows.saving}
        onEdit={(part) => edit({ id: counter.id, part })}
        onToggle={() => save(() => updateCounter(counter.id, { active: !counter.active }))}
      />
    );
  }

  return (
    <>
      {state.data.counters.length === 0 && <Notice text="Niciun ghișeu încă. Adaugă primul ghișeu mai jos." />}
      {rows.error && editing === null && <ErrorMessage text={rows.error} />}
      {state.data.counters.length > 0 && (
        <ul className="admin-list">
          {state.data.counters.map((counter) => (
            <li key={counter.id} className="admin-row">
              {rowOf(counter)}
            </li>
          ))}
        </ul>
      )}
      <AddCounter onAdded={refresh} />
    </>
  );
}

interface CounterSummaryProps {
  counter: Counter;
  services: AdminService[];
  disabled: boolean;
  onEdit: (part: Part) => void;
  onToggle: () => void;
}

function CounterSummary({ counter, services, disabled, onEdit, onToggle }: CounterSummaryProps) {
  const served = services.filter((service) => counter.serviceIds.includes(service.id)).map(serviceLabel);
  return (
    <>
      <div>
        <p className="row-name">
          <span>{counter.name}</span> · <strong>{counter.active ? 'Deschis' : 'Închis'}</strong>
        </p>
        <p className="row-detail">{served.length > 0 ? `Servește: ${served.join(', ')}` : 'Nu servește niciun serviciu.'}</p>
      </div>
      <div className="row-actions">
        <button className="button button-secondary" type="button" disabled={disabled} onClick={() => onEdit('name')}>
          Redenumește
        </button>
        <button className="button button-secondary" type="button" disabled={disabled} onClick={() => onEdit('services')}>
          Servicii
        </button>
        <button className="button button-secondary" type="button" disabled={disabled} onClick={() => onEdit('breaks')}>
          Pauze
        </button>
        <button className="button button-secondary" type="button" disabled={disabled} onClick={onToggle}>
          {counter.active ? 'Închide' : 'Deschide'}
        </button>
      </div>
    </>
  );
}

interface EditProps<T> {
  counter: Counter;
  saving: boolean;
  error: string | null;
  onSave: (value: T) => void;
  onCancel: () => void;
}

function RenameCounter({ counter, saving, error, onSave, onCancel }: EditProps<string>) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(String(new FormData(event.currentTarget).get('name') ?? '').trim());
  }

  return (
    <form className="row-edit" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label htmlFor={`rename-${counter.id}`}>Numele ghișeului</label>
        <input id={`rename-${counter.id}`} name="name" defaultValue={counter.name} />
      </div>
      <EditButtons saving={saving} error={error} onCancel={onCancel} />
    </form>
  );
}

type CounterServicesProps = EditProps<string[]> & { services: AdminService[] };

function CounterServices({ counter, services, saving, error, onSave, onCancel }: CounterServicesProps) {
  const [checked, setChecked] = useState(() => new Set(counter.serviceIds));

  function toggle(id: string) {
    const next = new Set(checked);
    if (!next.delete(id)) next.add(id);
    setChecked(next);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(services.filter((service) => checked.has(service.id)).map((service) => service.id));
  }

  return (
    <form className="row-edit" onSubmit={handleSubmit}>
      <fieldset>
        <legend>Serviciile ghișeului {counter.name}</legend>
        {services.length === 0 && <p className="row-detail">Adaugă întâi un serviciu, în fila Servicii.</p>}
        {services.map((service) => (
          <label key={service.id} className="check">
            <input type="checkbox" checked={checked.has(service.id)} onChange={() => toggle(service.id)} />
            {serviceLabel(service)}
            {service.active ? '' : ' (inactiv)'}
          </label>
        ))}
      </fieldset>
      <EditButtons saving={saving} error={error} onCancel={onCancel} />
    </form>
  );
}

function EditButtons({ saving, error, onCancel }: { saving: boolean; error: string | null; onCancel: () => void }) {
  return (
    <>
      {error && <ErrorMessage text={error} />}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Se salvează…' : 'Salvează'}
        </button>
        <button className="button button-secondary" type="button" disabled={saving} onClick={onCancel}>
          Renunță
        </button>
      </div>
    </>
  );
}

function AddCounter({ onAdded }: { onAdded: () => Promise<void> }) {
  const adding = useSave();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const name = String(new FormData(formElement).get('name') ?? '').trim();
    if (await adding.run(() => createCounter(name))) {
      formElement.reset();
      await onAdded();
    }
  }

  return (
    <form className="add-form" onSubmit={handleSubmit} noValidate aria-busy={adding.saving}>
      <h2>Adaugă un ghișeu</h2>
      <div className="field">
        <label htmlFor="new-counter-name">Nume</label>
        <input id="new-counter-name" name="name" />
      </div>
      {adding.error && <ErrorMessage text={adding.error} />}
      <button className="button" type="submit" disabled={adding.saving}>
        {adding.saving ? 'Se adaugă…' : 'Adaugă ghișeul'}
      </button>
    </form>
  );
}
