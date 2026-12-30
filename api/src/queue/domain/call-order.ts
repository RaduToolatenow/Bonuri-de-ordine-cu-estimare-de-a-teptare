import { arrivedBefore, inArrivalOrder, QueueTicket } from './position';

/** D-026: the lanes a waiting ticket can be in, most urgent first. */
export type Lane = 'URGENT' | 'APPOINTMENT' | 'CATEGORY' | 'NORMAL';

/** The admin settings `interleave` and `appointmentTolerance`. */
export interface PriorityRule {
  normalPerPriority: number;
  toleranceMin: number;
}

/** What the call order needs besides the tickets: the rule, and per service the normal calls since its last priority call. */
export interface CallState {
  rule: PriorityRule;
  normalCallsSincePriority: Record<string, number>;
}

export const LANE_RANK: Record<Lane, number> = { URGENT: 0, APPOINTMENT: 1, CATEGORY: 2, NORMAL: 3 };

/** D-026: the ticket was taken more than the tolerance after its appointment window started. */
function takenLate(ticket: QueueTicket, rule: PriorityRule): boolean {
  if (!ticket.appointmentStart) return false;
  return ticket.createdAt.getTime() > ticket.appointmentStart.getTime() + rule.toleranceMin * 60_000;
}

/** D-031: the client came late, and no mark from staff gives the ticket another priority. */
export function lostPriority(ticket: QueueTicket, rule: PriorityRule): boolean {
  return takenLate(ticket, rule) && !ticket.urgent && !ticket.priorityCategoryId;
}

/**
 * D-026: an appointment is priority when its ticket was taken at most `toleranceMin` after
 * its window starts, and only from that start on; a category counts only while active
 * (the caller passes null for an inactive one).
 */
export function laneOf(ticket: QueueTicket, rule: PriorityRule, now: Date): Lane {
  if (ticket.urgent) return 'URGENT';
  if (ticket.appointmentStart && !takenLate(ticket, rule) && now.getTime() >= ticket.appointmentStart.getTime()) {
    return 'APPOINTMENT';
  }
  return ticket.priorityCategoryId ? 'CATEGORY' : 'NORMAL';
}

/** D-026: which of two tickets of the same lane goes first: appointments by their booked time, everything else by arrival. */
export function aheadInLane(a: QueueTicket, b: QueueTicket, lane: Lane): boolean {
  const booked = lane === 'APPOINTMENT' ? (a.appointmentStart?.getTime() ?? 0) - (b.appointmentStart?.getTime() ?? 0) : 0;
  return booked < 0 || (booked === 0 && arrivedBefore(a, b));
}

/**
 * D-026: one service's waiting tickets in the order they will be called. Urgent ones first;
 * then a priority ticket (appointments before categories) whenever `normalPerPriority` normal
 * calls came after the last priority call, or no normal ticket waits; else the oldest normal.
 */
export function callOrder<T extends QueueTicket>(serviceTickets: T[], normalCallsSincePriority: number, rule: PriorityRule, now: Date): T[] {
  const lanes: Record<Lane, T[]> = { URGENT: [], APPOINTMENT: [], CATEGORY: [], NORMAL: [] };
  for (const ticket of inArrivalOrder(serviceTickets)) lanes[laneOf(ticket, rule, now)].push(ticket);
  lanes.APPOINTMENT.sort((a, b) => (aheadInLane(a, b, 'APPOINTMENT') ? -1 : 1));
  const priority = [...lanes.APPOINTMENT, ...lanes.CATEGORY];
  const normal = lanes.NORMAL;
  const order = [...lanes.URGENT];
  let sincePriority = normalCallsSincePriority;
  while (priority.length > 0 || normal.length > 0) {
    if (priority.length > 0 && (sincePriority >= rule.normalPerPriority || normal.length === 0)) {
      order.push(priority.shift() as T);
      sincePriority = 0;
    } else {
      order.push(normal.shift() as T);
      sincePriority += 1;
    }
  }
  return order;
}

/**
 * D-026: from one service's call lanes of the day, oldest first, the normal calls after the
 * last priority call. Urgent calls do not count; a call with no lane (before D-026) is normal.
 * Unlimited when no priority ticket was called yet.
 */
export function normalCallsSincePriority(lanes: (Lane | null)[]): number {
  let count = Number.POSITIVE_INFINITY;
  for (const lane of lanes) {
    if (lane === 'APPOINTMENT' || lane === 'CATEGORY') count = 0;
    else if (lane !== 'URGENT') count += 1;
  }
  return count;
}

/** The state after one more call in a service: the next call order starts from it. */
export function afterCall(state: CallState, serviceId: string, lane: Lane): CallState {
  if (lane === 'URGENT') return state;
  const before = state.normalCallsSincePriority[serviceId] ?? Number.POSITIVE_INFINITY;
  const count = lane === 'NORMAL' ? before + 1 : 0;
  return { ...state, normalCallsSincePriority: { ...state.normalCallsSincePriority, [serviceId]: count } };
}

/** One service's call order, with the quota count the state holds for it. */
export function serviceCallOrder<T extends QueueTicket>(serviceId: string, queue: T[], state: CallState, now: Date): T[] {
  const count = state.normalCallsSincePriority[serviceId] ?? Number.POSITIVE_INFINITY;
  return callOrder(
    queue.filter((ticket) => ticket.serviceId === serviceId),
    count,
    state.rule,
    now,
  );
}
