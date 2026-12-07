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
