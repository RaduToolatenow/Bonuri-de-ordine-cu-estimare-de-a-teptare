export type TicketStatus = 'WAITING' | 'CALLED' | 'SERVING' | 'DONE' | 'ABSENT' | 'CANCELLED';

/** What the queue rules need to know about a ticket. */
export interface QueueTicket {
  id: string;
  serviceId: string;
  number: number;
  createdAt: Date;
  status: TicketStatus;
}

/** True when a arrived before b; the same instant is decided by the ticket number. */
export function arrivedBefore(a: QueueTicket, b: QueueTicket): boolean {
  const diff = a.createdAt.getTime() - b.createdAt.getTime();
  return diff < 0 || (diff === 0 && a.number < b.number);
}

/**
 * How many people are ahead of a ticket: waiting tickets of the same service that arrived
 * earlier (D-014: arrival order until the priority rule is known).
 */
export function position(ticket: QueueTicket, queue: QueueTicket[]): number {
  return queue.filter(
    (other) =>
      other.id !== ticket.id && other.status === 'WAITING' && other.serviceId === ticket.serviceId && arrivedBefore(other, ticket),
  ).length;
}

/** The waiting tickets, oldest first (D-014): the order the display lists them in. */
export function inArrivalOrder<T extends QueueTicket>(queue: T[]): T[] {
  return queue
    .filter((ticket) => ticket.status === 'WAITING')
    .sort((a, b) => (arrivedBefore(a, b) ? -1 : arrivedBefore(b, a) ? 1 : 0));
}
