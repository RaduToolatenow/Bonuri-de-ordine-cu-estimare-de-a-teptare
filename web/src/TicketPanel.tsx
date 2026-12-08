import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { asApiError, ConsoleAction, ConsoleTicket, Service, services } from './api';
import { BUSY_LABELS, callCountText, STATUS_LABELS } from './console-text';
import { ErrorMessage, Notice } from './Message';
import type { ConsoleBusy } from './useConsole';

type Act = (action: ConsoleAction, serviceId?: string) => void;

interface TicketPanelProps {
  ticket: ConsoleTicket;
  busy: ConsoleBusy | null;
  /** The console's notice or error, shown between the ticket and its actions. */
  message: ReactNode;
  onAct: Act;
}

/** DS-003: the ticket at the counter and what can be done to it now (D-015). */
export function TicketPanel({ ticket, busy, message, onAct }: TicketPanelProps) {
  const [mode, setMode] = useState<'actions' | 'confirm-absent' | 'transfer'>('actions');

  function submit(action: ConsoleAction, serviceId?: string) {
    setMode('actions');
    onAct(action, serviceId);
  }

  return (
    <>
      <div className="ticket">
        <p className="ticket-label">Bon curent</p>
        <p className="ticket-code">{ticket.code}</p>
        <p className="ticket-service">{ticket.serviceName}</p>
        <p className="ticket-status">
          <strong>{STATUS_LABELS[ticket.status]}</strong>
          {ticket.status === 'CALLED' && ` · ${callCountText(ticket.callCount)}`}
        </p>
      </div>
      {message}
      {mode === 'confirm-absent' && (
        <AbsentConfirm code={ticket.code} onConfirm={() => submit('absent')} onCancel={() => setMode('actions')} />
      )}
      {mode === 'transfer' && (
        <TransferForm
          currentService={ticket.serviceName}
          onTransfer={(serviceId) => submit('transfer', serviceId)}
          onCancel={() => setMode('actions')}
        />
      )}
      {mode === 'actions' && (
        <TicketActions
          status={ticket.status}
          busy={busy}
          onAct={submit}
          onAbsent={() => setMode('confirm-absent')}
          onTransfer={() => setMode('transfer')}
        />
      )}
    </>
  );
}

interface TicketActionsProps {
  status: ConsoleTicket['status'];
  busy: ConsoleBusy | null;
  onAct: Act;
  onAbsent: () => void;
  onTransfer: () => void;
}

/** Called: start, recall, absent, transfer. Serving: finish, transfer. */
function TicketActions({ status, busy, onAct, onAbsent, onTransfer }: TicketActionsProps) {
  const disabled = busy !== null;
  const label = (action: ConsoleAction, text: string) => (busy === action ? BUSY_LABELS[action] : text);
  const main: ConsoleAction = status === 'CALLED' ? 'start' : 'finish';
  return (
    <div className="actions">
      <button className="button wide" type="button" disabled={disabled} onClick={() => onAct(main)}>
        {label(main, main === 'start' ? 'Începe' : 'Termină')}
      </button>
      {status === 'CALLED' && (
        <>
          <button className="button button-secondary" type="button" disabled={disabled} onClick={() => onAct('recall')}>
            {label('recall', 'Cheamă din nou')}
          </button>
          <button className="button button-danger" type="button" disabled={disabled} onClick={onAbsent}>
            {label('absent', 'Absent')}
          </button>
        </>
      )}
      <button className="button button-secondary wide" type="button" disabled={disabled} onClick={onTransfer}>
        {label('transfer', 'Transferă')}
      </button>
    </div>
  );
}

function AbsentConfirm({ code, onConfirm, onCancel }: { code: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="confirm" role="group" aria-labelledby="absent-question">
      <p id="absent-question">Marchezi bonul {code} absent? Își pierde rândul.</p>
      <div className="actions">
        <button className="button button-danger" type="button" onClick={onConfirm}>
          Da, marchează absent
        </button>
        <button className="button button-secondary" type="button" onClick={onCancel}>
          Renunță
        </button>
      </div>
    </div>
  );
}

interface TransferFormProps {
  currentService: string;
  onTransfer: (serviceId: string) => void;
  onCancel: () => void;
}

/** D-016: the ticket moves to another active service, keeping its code and arrival time. */
function TransferForm({ currentService, onTransfer, onCancel }: TransferFormProps) {
  const [others, setOthers] = useState<Service[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    services().then(
      (all) => setOthers(all.filter((service) => service.name !== currentService)),
      (caught: unknown) => setError(asApiError(caught).message),
    );
  }, [currentService]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onTransfer(String(new FormData(event.currentTarget).get('serviceId')));
  }

  const cancel = (
    <button className="button button-secondary" type="button" onClick={onCancel}>
      Renunță
    </button>
  );
  if (error || others === null || others.length === 0) {
    return (
      <div className="transfer">
        {error && <ErrorMessage text={error} />}
        {others === null && !error && <p className="subtitle">Se încarcă serviciile…</p>}
        {others?.length === 0 && <Notice text="Nu există alt serviciu deschis." />}
        {cancel}
      </div>
    );
  }
  return (
    <form className="transfer" onSubmit={handleSubmit}>
      <label htmlFor="transfer-service">Transferă la serviciul</label>
      <select id="transfer-service" name="serviceId">
        {others.map((service) => (
          <option key={service.id} value={service.id}>
            {service.letter} · {service.name}
          </option>
        ))}
      </select>
      <div className="actions">
        <button className="button" type="submit">
          Transferă bonul
        </button>
        {cancel}
      </div>
    </form>
  );
}
