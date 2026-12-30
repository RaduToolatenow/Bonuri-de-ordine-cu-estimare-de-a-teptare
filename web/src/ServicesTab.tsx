import { FormEvent, useState } from 'react';
import { AdminService, adminServices, createService, updateService } from './api';
import {
  DurationField,
  DURATION_INVALID,
  formatMinutes,
  LoadStatus,
  minutesToSeconds,
  serviceLabel,
  useLoad,
  useSave,
} from './admin-shared';
import { ErrorMessage, Notice } from './Message';

/** DS-004, tab Servicii: every service, its edit form, and the add form (R-01). */
export function ServicesTab() {
  const { state, refresh, retry } = useLoad(adminServices);
  const rows = useSave();
  const [editing, setEditing] = useState<string | null>(null);

  if (state.kind !== 'ready') return <LoadStatus state={state} loadingText="Se încarcă serviciile…" onRetry={retry} />;

  async function save(id: string, change: Parameters<typeof updateService>[1]) {
    if (await rows.run(() => updateService(id, change))) {
      setEditing(null);
      await refresh();
    }
  }

  function edit(id: string | null) {
    rows.setError(null);
    setEditing(id);
  }

  return (
    <>
      {state.data.length === 0 && <Notice text="Niciun serviciu încă. Adaugă primul serviciu mai jos." />}
      {rows.error && editing === null && <ErrorMessage text={rows.error} />}
      {state.data.length > 0 && (
        <ul className="admin-list">
          {state.data.map((service) =>
            editing === service.id ? (
              <li key={service.id} className="admin-row">
                <EditService
                  service={service}
                  saving={rows.saving}
                  error={rows.error}
                  onSave={(change) => save(service.id, change)}
                  onCancel={() => edit(null)}
                />
              </li>
            ) : (
              <ServiceRow
                key={service.id}
                service={service}
                disabled={rows.saving}
                onEdit={() => edit(service.id)}
                onToggle={() => save(service.id, { active: !service.active })}
              />
            ),
          )}
        </ul>
      )}
      <AddService onAdded={refresh} />
    </>
  );
}

interface ServiceRowProps {
  service: AdminService;
  disabled: boolean;
  onEdit: () => void;
  onToggle: () => void;
}

function ServiceRow({ service, disabled, onEdit, onToggle }: ServiceRowProps) {
  return (
    <li className="admin-row">
      <div>
        <p className="row-name">{serviceLabel(service)}</p>
        <p className="row-detail">
          Durată inițială {formatMinutes(service.initialDurationSec)} min · Programare {service.appointmentMin} min ·{' '}
          <strong>{service.active ? 'Activ' : 'Inactiv'}</strong>
        </p>
      </div>
      <div className="row-actions">
        <button className="button button-secondary" type="button" disabled={disabled} onClick={onEdit}>
          Editează
        </button>
        <button className="button button-secondary" type="button" disabled={disabled} onClick={onToggle}>
          {service.active ? 'Dezactivează' : 'Activează'}
        </button>
      </div>
    </li>
  );
}

interface EditServiceProps {
  service: AdminService;
  saving: boolean;
  error: string | null;
  onSave: (change: { name: string; initialDurationSec: number; appointmentMin?: number }) => void;
  onCancel: () => void;
}

/** The server's default length of an online appointment (D-031). */
const NEW_LENGTH = 15;

/** The appointment length, only when the admin changed it; the server checks it, so anything typed is sent as a number. */
function changedLength(form: FormData, before: number): { appointmentMin?: number } {
  const typed = Number(form.get('length'));
  return typed === before ? {} : { appointmentMin: typed };
}

/** How long an online appointment of the service lasts (D-031). */
function LengthField({ id, defaultValue }: { id: string; defaultValue: number }) {
  return (
    <div className="field">
      <label htmlFor={id}>Programare (minute)</label>
      <input id={id} name="length" inputMode="numeric" defaultValue={defaultValue} />
    </div>
  );
}

/** The edit form starts from whole minutes, the unit the admin types. */
const wholeMinutes = (seconds: number) => String(Math.max(1, Math.round(seconds / 60)));

/** The letter is the ticket code's prefix and cannot change (the server takes only name and duration). */
function EditService({ service, saving, error, onSave, onCancel }: EditServiceProps) {
  const [durationError, setDurationError] = useState<string | null>(null);
  const title = `Serviciul ${service.letter}`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const seconds = minutesToSeconds(String(form.get('duration') ?? ''));
    setDurationError(seconds === null ? DURATION_INVALID : null);
    if (seconds !== null) onSave({ name: String(form.get('name') ?? '').trim(), initialDurationSec: seconds, ...changedLength(form, service.appointmentMin) });
  }

  return (
    <form className="row-edit" aria-label={title} onSubmit={handleSubmit} noValidate>
      <p className="row-name">{title}</p>
      <div className="edit-fields with-length">
        <div className="field">
          <label htmlFor={`name-${service.id}`}>Nume</label>
          <input id={`name-${service.id}`} name="name" defaultValue={service.name} />
        </div>
        <DurationField id={`duration-${service.id}`} defaultValue={wholeMinutes(service.initialDurationSec)} error={durationError} />
        <LengthField id={`length-${service.id}`} defaultValue={service.appointmentMin} />
      </div>
      {error && <ErrorMessage text={error} />}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Se salvează…' : 'Salvează'}
        </button>
        <button className="button button-secondary" type="button" disabled={saving} onClick={onCancel}>
          Renunță
        </button>
      </div>
    </form>
  );
}

function AddService({ onAdded }: { onAdded: () => Promise<void> }) {
  const adding = useSave();
  const [durationError, setDurationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const seconds = minutesToSeconds(String(form.get('duration') ?? ''));
    setDurationError(seconds === null ? DURATION_INVALID : null);
    if (seconds === null) return;
    const service = {
      letter: String(form.get('letter') ?? '').trim(),
      name: String(form.get('name') ?? '').trim(),
      initialDurationSec: seconds,
      ...changedLength(form, NEW_LENGTH),
    };
    if (await adding.run(() => createService(service))) {
      formElement.reset();
      await onAdded();
    }
  }

  return (
    <form className="add-form" onSubmit={handleSubmit} noValidate aria-busy={adding.saving}>
      <h2>Adaugă un serviciu</h2>
      <div className="add-fields with-length">
        <div className="field">
          <label htmlFor="new-service-letter">Litera</label>
          <input id="new-service-letter" name="letter" maxLength={1} autoCapitalize="characters" />
        </div>
        <div className="field">
          <label htmlFor="new-service-name">Nume</label>
          <input id="new-service-name" name="name" />
        </div>
        <DurationField id="new-service-duration" error={durationError} />
        <LengthField id="new-service-length" defaultValue={NEW_LENGTH} />
      </div>
      {adding.error && <ErrorMessage text={adding.error} />}
      <button className="button" type="submit" disabled={adding.saving}>
        {adding.saving ? 'Se adaugă…' : 'Adaugă serviciul'}
      </button>
    </form>
  );
}
