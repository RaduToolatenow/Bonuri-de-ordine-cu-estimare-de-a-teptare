import { arrivedBefore, QueueTicket } from './position';

/**
 * The ticket a counter calls next: the oldest WAITING ticket among the services it serves
 * (D-014: arrival order until the priority rule is known).
 */
export function nextTicket<T extends QueueTicket>(serviceIds: string[], queue: T[]): T | null {
  let next: T | null = null;
  for (const ticket of queue) {
    if (ticket.status !== 'WAITING' || !serviceIds.includes(ticket.serviceId)) continue;
    if (!next || arrivedBefore(ticket, next)) next = ticket;
  }
  return next;
}
