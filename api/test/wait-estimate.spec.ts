import { CallState } from '../src/queue/domain/call-order';
import { QueueTicket } from '../src/queue/domain/position';
import { ServiceTimeOf } from '../src/queue/domain/service-times';
import { EstimateCounter, waitEstimate } from '../src/queue/domain/wait-estimate';

const NOW = new Date(Date.UTC(2026, 11, 7, 8, 0));
// No priority marks and no call yet: arrival order (D-026 with nothing to interleave).
const STATE: CallState = { rule: { normalPerPriority: 2, toleranceMin: 15 }, normalCallsSincePriority: {} };
const minutesFromNow = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const ticket = (id: string, serviceId: string, number: number, arrivedMinutesAgo: number): QueueTicket => ({
  id,
  serviceId,
  number,
  createdAt: minutesFromNow(-arrivedMinutesAgo),
  status: 'WAITING',
});
const counter = (id: string, serviceIds: string[], extra: Partial<EstimateCounter> = {}): EstimateCounter => ({
  id,
  serviceIds,
  current: null,
  breaks: [],
  ...extra,
});
// A takes 5–10 min, B 2–4 min, everywhere.
const timeOf: ServiceTimeOf = (serviceId) => (serviceId === 'A' ? { shortSec: 300, longSec: 600 } : { shortSec: 120, longSec: 240 });

describe('waitEstimate (D-021, W-03)', () => {
  const mine = ticket('mine', 'A', 9, 1);

  it('counts an urgent ticket that arrived after mine as ahead of me (D-026)', () => {
    const queue = [ticket('a1', 'A', 1, 30), mine, { ...ticket('u', 'A', 10, 0), urgent: true }];

    expect(waitEstimate(mine, queue, [counter('c1', ['A'])], timeOf, STATE, NOW)).toEqual({ lowMin: 10, highMin: 20 });
  });

  it('adds up the service times of the people ahead at one counter', () => {
    const queue = [ticket('a1', 'A', 1, 30), ticket('a2', 'A', 2, 20), ticket('a3', 'A', 3, 10), mine, ticket('a10', 'A', 10, 0)];

    expect(waitEstimate(mine, queue, [counter('c1', ['A'])], timeOf, STATE, NOW)).toEqual({ lowMin: 15, highMin: 30 });
  });

  it('shares the people ahead between two counters; a busy counter frees up when its current ticket should end', () => {
    const queue = [ticket('a1', 'A', 1, 30), ticket('a2', 'A', 2, 20), ticket('a3', 'A', 3, 10), mine];
    const busy = counter('c2', ['A'], { current: { serviceId: 'A', startedAt: minutesFromNow(-2) } });

    expect(waitEstimate(mine, queue, [counter('c1', ['A']), busy], timeOf, STATE, NOW)).toEqual({ lowMin: 8, highMin: 18 });
  });

  it('counts a called ticket whose client has not started yet with its whole service time', () => {
    const called = counter('c1', ['A'], { current: { serviceId: 'A', startedAt: null } });

    expect(waitEstimate(mine, [mine], [called], timeOf, STATE, NOW)).toEqual({ lowMin: 5, highMin: 10 });
  });

  it('counts people ahead in another service only when they share a counter with mine', () => {
    const queue = [ticket('b1', 'B', 1, 30), ticket('a1', 'A', 1, 20), mine];

    expect(waitEstimate(mine, queue, [counter('c1', ['A', 'B'])], timeOf, STATE, NOW)).toEqual({ lowMin: 7, highMin: 14 });
    expect(waitEstimate(mine, queue, [counter('c1', ['A']), counter('c2', ['B'])], timeOf, STATE, NOW)).toEqual({ lowMin: 5, highMin: 10 });
  });

  it('starts a counter on a break when the break ends', () => {
    const onBreak = counter('c1', ['A'], { breaks: [{ startsAt: minutesFromNow(-5), endsAt: minutesFromNow(20) }] });

    expect(waitEstimate(mine, [ticket('a1', 'A', 1, 20), mine], [onBreak], timeOf, STATE, NOW)).toEqual({ lowMin: 25, highMin: 30 });
  });

  it('pauses a counter for a break that starts before it is free again', () => {
    const later = counter('c1', ['A'], { breaks: [{ startsAt: minutesFromNow(3), endsAt: minutesFromNow(13) }] });

    expect(waitEstimate(mine, [ticket('a1', 'A', 1, 20), mine], [later], timeOf, STATE, NOW)).toEqual({ lowMin: 13, highMin: 13 });
  });

  it('gives no estimate when no open counter serves the service', () => {
    expect(waitEstimate(mine, [mine], [counter('c2', ['B'])], timeOf, STATE, NOW)).toBeNull();
    expect(waitEstimate(mine, [mine], [], timeOf, STATE, NOW)).toBeNull();
  });

  it('is 0 to 0 minutes for the first in line at a free counter', () => {
    expect(waitEstimate(mine, [mine], [counter('c1', ['A'])], timeOf, STATE, NOW)).toEqual({ lowMin: 0, highMin: 0 });
  });
});
