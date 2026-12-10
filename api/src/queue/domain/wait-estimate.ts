import { arrivedBefore, inArrivalOrder, QueueTicket } from './position';
import { ServiceTimeOf } from './service-times';

/** An open counter as the estimate sees it (D-021). */
export interface EstimateCounter {
  id: string;
  serviceIds: string[];
  /** Its CALLED or SERVING ticket; `startedAt` is null while the client has not come yet. */
  current: { serviceId: string; startedAt: Date | null } | null;
  breaks: { startsAt: Date; endsAt: Date }[];
}

/** The estimated wait, in whole minutes. */
export interface WaitEstimate {
  lowMin: number;
  highMin: number;
}

type DurationMs = (serviceId: string, counterId: string, at: number) => number;

/** The first instant from `at` on that is not inside one of the breaks, sorted by start. */
function afterBreaks(at: number, breaks: EstimateCounter['breaks']): number {
  let free = at;
  for (const pause of breaks) {
    if (free >= pause.startsAt.getTime() && free < pause.endsAt.getTime()) free = pause.endsAt.getTime();
  }
  return free;
}

/** When a counter can call its next ticket: after its current ticket, then after its breaks. */
function freeAt(counter: EstimateCounter, durationMs: DurationMs, now: number): number {
  if (!counter.current) return afterBreaks(now, counter.breaks);
  const start = counter.current.startedAt?.getTime() ?? now;
  return afterBreaks(Math.max(now, start + durationMs(counter.current.serviceId, counter.id, start)), counter.breaks);
}

/** D-014 replayed: each counter, when free, calls the oldest ticket ahead among its services. */
function simulate(ticket: QueueTicket, queue: QueueTicket[], counters: EstimateCounter[], durationMs: DurationMs, now: number): number {
  const waiting = inArrivalOrder(queue).filter((other) => other.id === ticket.id || arrivedBefore(other, ticket));
  const clocks = counters.map((counter) => ({ counter, at: freeAt(counter, durationMs, now) }));
  for (;;) {
    let next: { clock: (typeof clocks)[number]; taken: QueueTicket } | null = null;
    for (const clock of clocks) {
      const taken = waiting.find((other) => clock.counter.serviceIds.includes(other.serviceId));
      if (taken && (!next || clock.at < next.clock.at)) next = { clock, taken };
    }
    // The caller checked that a counter serves the ticket, so it is always reached.
    if (!next || next.taken.id === ticket.id) return (next?.clock.at ?? now) - now;
    waiting.splice(waiting.indexOf(next.taken), 1);
    const end = next.clock.at + durationMs(next.taken.serviceId, next.clock.counter.id, next.clock.at);
    next.clock.at = afterBreaks(end, next.clock.counter.breaks);
  }
}

/**
 * D-021: how long a waiting ticket should wait, simulated once with the short and once with
 * the long service times; null when no open counter serves its service.
 */
export function waitEstimate(
  ticket: QueueTicket,
  queue: QueueTicket[],
  counters: EstimateCounter[],
  timeOf: ServiceTimeOf,
  now: Date,
): WaitEstimate | null {
  if (!counters.some((counter) => counter.serviceIds.includes(ticket.serviceId))) return null;
  const sorted = counters.map((counter) => ({ ...counter, breaks: [...counter.breaks].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()) }));
  const run = (end: keyof ReturnType<ServiceTimeOf>) =>
    simulate(ticket, queue, sorted, (serviceId, counterId, at) => timeOf(serviceId, counterId, new Date(at))[end] * 1000, now.getTime());
  const short = run('shortSec');
  const long = run('longSec');
  return { lowMin: Math.floor(Math.min(short, long) / 60_000), highMin: Math.ceil(Math.max(short, long) / 60_000) };
}
