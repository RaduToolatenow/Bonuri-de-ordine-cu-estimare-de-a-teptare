import { TicketStatus } from './position';

/** What an operator does to the ticket at the counter, after calling it (D-015). */
export type ConsoleAction = 'recall' | 'start' | 'finish' | 'absent' | 'transfer';

export interface ActiveTicket {
  status: TicketStatus;
  callCount: number;
  serviceId: string;
}

export type ActionResult = { ok: true; status: TicketStatus; callCount: number } | { ok: false; reason: string };

const NOT_NOW = 'Acțiunea nu se potrivește cu starea bonului.';

/**
 * D-015: Call → Start → Finish. Recall and Absent only while CALLED, Absent after
 * `absentAfterCalls` calls; Transfer while CALLED or SERVING, to another service.
 */
export function applyAction(action: ConsoleAction, ticket: ActiveTicket, absentAfterCalls: number, transferTo?: string): ActionResult {
  const { status, callCount } = ticket;
  switch (action) {
    case 'recall':
      return status === 'CALLED' ? { ok: true, status: 'CALLED', callCount: callCount + 1 } : refuse(NOT_NOW);
    case 'start':
      return status === 'CALLED' ? { ok: true, status: 'SERVING', callCount } : refuse(NOT_NOW);
    case 'finish':
      return status === 'SERVING' ? { ok: true, status: 'DONE', callCount } : refuse(NOT_NOW);
    case 'absent':
      if (status !== 'CALLED') return refuse(NOT_NOW);
      if (callCount < absentAfterCalls) return refuse(`Bonul poate fi marcat absent după ${absentAfterCalls} chemări.`);
      return { ok: true, status: 'ABSENT', callCount };
    case 'transfer':
      if (status !== 'CALLED' && status !== 'SERVING') return refuse(NOT_NOW);
      if (!transferTo || transferTo === ticket.serviceId) return refuse('Alege alt serviciu.');
      return { ok: true, status: 'WAITING', callCount: 0 };
  }
}

function refuse(reason: string): ActionResult {
  return { ok: false, reason };
}
