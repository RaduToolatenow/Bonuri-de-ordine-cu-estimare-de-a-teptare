import { CallState, serviceCallOrder } from './call-order';

export type TicketStatus = 'WAITING' | 'CALLED' | 'SERVING' | 'DONE' | 'ABSENT' | 'CANCELLED';

/** What the queue rules need to know about a ticket. */
export interface QueueTicket {
  id: string;
  serviceId: string;
  number: number;
  createdAt: Date;
  status: TicketStatus;
  /** D-026: marked urgent by staff. */
  urgent?: boolean;
  /** D-026: the ticket's priority category, only while that category is active. */
  priorityCategoryId?: string | null;
  /** D-026: when the ticket's appointment window starts. */
  appointmentStart?: Date | null;
}

/** True when a arrived before b; the same instant is decided by the ticket number. */
export function arrivedBefore(a: QueueTicket, b: QueueTicket): boolean {
  const diff = a.createdAt.getTime() - b.createdAt.getTime();
  return diff < 0 || (diff === 0 && a.number < b.number);
}

/** How many people are ahead of a waiting ticket: those of its service called before it (D-026). */
export function position(ticket: QueueTicket, queue: QueueTicket[], state: CallState, now: Date): number {
  const order = serviceCallOrder(ticket.serviceId, queue, state, now);
  const index = order.findIndex((other) => other.id === ticket.id);
  return index === -1 ? order.length : index;
}

/** The waiting tickets, oldest first: the order inside each lane of the call order (D-026). */
export function inArrivalOrder<T extends QueueTicket>(queue: T[]): T[] {
  return queue
    .filter((ticket) => ticket.status === 'WAITING')
    .sort((a, b) => (arrivedBefore(a, b) ? -1 : arrivedBefore(b, a) ? 1 : 0));
}
