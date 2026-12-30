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

// D-027: the phone notifications; `ahead` is the admin's number.
function aheadClause(ahead: number): string {
  return ahead === 1 ? 'mai este o persoană înaintea ta' : `mai sunt ${withDe(ahead)} persoane înaintea ta`;
}

export const pushNoteText = (ahead: number) => `Primești o notificare când ${aheadClause(ahead)} și când e rândul tău.`;
export const pushOnText = (ahead: number) => `Te anunțăm pe telefon când ${aheadClause(ahead)} și când e rândul tău.`;
export const PUSH_TEXT = {
  button: 'Anunță-mă pe telefon',
  starting: 'Se pornesc notificările…',
  denied: 'Ai blocat notificările pentru această pagină. Le poți permite din setările browserului.',
  unsupported: 'Browserul tău nu poate primi notificări de la această pagină. Ține pagina deschisă: se actualizează singură.',
  iphone: 'Pe iPhone, adaugă pagina pe ecranul principal (Partajează → Adaugă pe ecranul principal) și deschide-o de acolo ca să primești notificări.',
  failed: 'Nu am putut porni notificările. Încearcă din nou.',
};

/** D-031: why a client with an appointment waits in the normal line (DS-005, DS-007). */
export const LATE_TEXT = 'Ai venit după ora programării, așa că intri la rând cu ceilalți.';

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

/** An appointment's code in two groups, easier to read out: 3F7 A9C. */
export const spacedCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
