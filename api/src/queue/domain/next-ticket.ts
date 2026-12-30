import { aheadInLane, CallState, LANE_RANK, laneOf, serviceCallOrder } from './call-order';
import { QueueTicket } from './position';

/**
 * The ticket a counter calls next (D-026): the first of each service's call order, then the
 * most urgent lane among those, then the one ahead in that lane.
 */
export function nextTicket<T extends QueueTicket>(serviceIds: string[], queue: T[], state: CallState, now: Date): T | null {
  let next: T | null = null;
  for (const serviceId of new Set(serviceIds)) {
    const [head] = serviceCallOrder(serviceId, queue, state, now);
    if (head && (!next || comesFirst(head, next, state, now))) next = head;
  }
  return next;
}

function comesFirst(a: QueueTicket, b: QueueTicket, state: CallState, now: Date): boolean {
  const lane = laneOf(a, state.rule, now);
  const rank = LANE_RANK[lane] - LANE_RANK[laneOf(b, state.rule, now)];
  return rank < 0 || (rank === 0 && aheadInLane(a, b, lane));
}
