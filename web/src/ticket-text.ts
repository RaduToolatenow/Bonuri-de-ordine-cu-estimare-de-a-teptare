import type { PublicTicket, TicketStatus } from './api';
import { STATUS_LABELS, withDe } from './console-text';

// Romanian words of the phone page (DS-005); the status names are those of CONTEXT.md.
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  WAITING: 'În așteptare',
  ...STATUS_LABELS,
  DONE: 'Servit',
  ABSENT: 'Absent',
  CANCELLED: 'Anulat',
};

function aheadText(ahead: number): string {
  if (ahead === 0) return 'Nu mai este nimeni înaintea ta. Urmezi.';
  if (ahead === 1) return 'Mai este o persoană înaintea ta.';
  return `Mai sunt ${withDe(ahead)} persoane înaintea ta.`;
}

// A no-break space keeps "min" with its number on a narrow phone.
const MIN = '\u00a0min';

/** D-021: the estimated wait, always as an interval unless both ends are the same. */
export function estimateText(estimate: NonNullable<PublicTicket['estimate']>): string {
  const { lowMin, highMin } = estimate;
  if (highMin === 0) return 'Timp estimat de așteptare: sub un minut';
  if (lowMin === highMin) return `Timp estimat de așteptare: circa ${lowMin}${MIN}`;
  return `Timp estimat de așteptare: ${lowMin}–${highMin}${MIN}`;
}

export const NO_ESTIMATE_TEXT = 'Nu putem estima timpul acum: niciun ghișeu deschis nu servește acest serviciu.';

/** What the client should know now about their turn. */
export function turnText(ticket: PublicTicket): string {
  switch (ticket.status) {
    case 'WAITING':
      return aheadText(ticket.ahead ?? 0);
    case 'CALLED':
      return `Ești chemat la ${ticket.counterName}.`;
    case 'SERVING':
      return `Ești la ${ticket.counterName}.`;
    case 'DONE':
      return 'Ai fost servit. Bonul nu mai este în coadă.';
    case 'ABSENT':
      // Q-005: whether and how long an absent ticket can be reactivated is not known yet.
      return 'Ai pierdut rândul: ai fost chemat și nu ai venit. Întreabă la ghișeu.';
    case 'CANCELLED':
      return 'Bonul a fost anulat.';
  }
}
