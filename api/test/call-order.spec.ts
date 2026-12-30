import { callOrder, CallState, Lane, laneOf, lostPriority, normalCallsSincePriority, PriorityRule } from '../src/queue/domain/call-order';
import { nextTicket } from '../src/queue/domain/next-ticket';
import { QueueTicket } from '../src/queue/domain/position';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 23, 8, minute));
const NOW = at(30);
const RULE: PriorityRule = { normalPerPriority: 2, toleranceMin: 15 };
const ticket = (id: string, minute: number, extra: Partial<QueueTicket> = {}): QueueTicket => ({
  id,
  serviceId: 'A',
  number: minute + 1,
  createdAt: at(minute),
  status: 'WAITING',
  ...extra,
});
const normal = (id: string, minute: number) => ticket(id, minute);
const category = (id: string, minute: number) => ticket(id, minute, { priorityCategoryId: 'pregnant' });
const urgent = (id: string, minute: number) => ticket(id, minute, { urgent: true });
const appointment = (id: string, minute: number, startMinute: number) => ticket(id, minute, { appointmentStart: at(startMinute) });
const ids = (queue: QueueTicket[]) => queue.map((t) => t.id);

/** Makes `calls` calls in turn, as a counter would, keeping the quota count between calls. */
function callAll(queue: QueueTicket[], arrivals: (call: number) => QueueTicket[], calls: number): string[] {
  const waiting = [...queue];
  const state: CallState = { rule: RULE, normalCallsSincePriority: {} };
  const called: string[] = [];
  for (let call = 0; call < calls; call++) {
    waiting.push(...arrivals(call));
    const next = nextTicket(['A'], waiting, state, NOW);
    if (!next) break;
    called.push(next.id);
    waiting.splice(waiting.indexOf(next), 1);
    const lane = laneOf(next, RULE, NOW);
    const before = state.normalCallsSincePriority.A ?? Number.POSITIVE_INFINITY;
    if (lane === 'NORMAL') state.normalCallsSincePriority.A = before + 1;
    if (lane === 'APPOINTMENT' || lane === 'CATEGORY') state.normalCallsSincePriority.A = 0;
  }
  return called;
}

describe('lostPriority (D-028)', () => {
  it('is true only when the ticket was taken after the tolerance', () => {
    expect(lostPriority(appointment('in', 20, 5), RULE)).toBe(false);
    expect(lostPriority(appointment('out', 21, 5), RULE)).toBe(true);
    expect(lostPriority(normal('n', 1), RULE)).toBe(false);
  });

  it('is false when staff gave the late ticket another priority', () => {
    expect(lostPriority({ ...appointment('u', 25, 5), urgent: true }, RULE)).toBe(false);
    expect(lostPriority({ ...appointment('c', 25, 5), priorityCategoryId: 'senior' }, RULE)).toBe(false);
  });
});

describe('laneOf (D-026)', () => {
  it('puts a ticket with no mark in the normal lane', () => {
    expect(laneOf(normal('n', 1), RULE, NOW)).toBe('NORMAL');
  });

  it('puts an urgent ticket in the urgent lane, whatever else it has', () => {
    expect(laneOf(ticket('u', 1, { urgent: true, priorityCategoryId: 'senior' }), RULE, NOW)).toBe('URGENT');
  });

  it('keeps an appointment priority when the ticket is taken up to the tolerance after the window starts', () => {
    expect(laneOf(appointment('on-time', 15, 0), RULE, NOW)).toBe('APPOINTMENT');
    expect(laneOf(appointment('late', 16, 0), RULE, NOW)).toBe('NORMAL');
  });

  it('treats an early appointment as normal until its window starts, then as priority', () => {
    const early = appointment('early', 10, 40);

    expect(laneOf(early, RULE, at(39))).toBe('NORMAL');
    expect(laneOf(early, RULE, at(40))).toBe('APPOINTMENT');
  });

  it('puts a ticket of a priority category in the category lane', () => {
    expect(laneOf(category('c', 1), RULE, NOW)).toBe('CATEGORY');
  });
});

describe('callOrder (D-026, W-01, W-02)', () => {
  it('calls 4 priority tickets arriving after 6 normal ones as P N N P N N P N N P', () => {
    const queue = [
      normal('n1', 0),
      normal('n2', 1),
      normal('n3', 2),
      normal('n4', 3),
      normal('n5', 4),
      normal('n6', 5),
      category('p1', 10),
      category('p2', 11),
      category('p3', 12),
      category('p4', 13),
    ];

    expect(ids(callOrder(queue, Number.POSITIVE_INFINITY, RULE, NOW))).toEqual(['p1', 'n1', 'n2', 'p2', 'n3', 'n4', 'p3', 'n5', 'n6', 'p4']);
  });

  it('does not let priority tickets block the queue: each normal ticket is called within 3 calls while priority ones keep arriving', () => {
    const queue = [normal('n1', 0), normal('n2', 1), normal('n3', 2), normal('n4', 3)];
    // Two new priority tickets before every call, forever.
    const arrivals = (call: number) => [category(`p${call}a`, 10 + call), category(`p${call}b`, 10 + call)];

    const called = callAll(queue, arrivals, 12);

    for (const id of ['n1', 'n2', 'n3', 'n4']) expect(called).toContain(id);
    expect(called.indexOf('n4')).toBeLessThan(6);
  });

  it('calls an urgent ticket first, even right after a priority call, without using the quota', () => {
    const queue = [normal('n1', 0), category('p1', 1), urgent('u1', 20)];

    expect(ids(callOrder(queue, 0, RULE, NOW))).toEqual(['u1', 'n1', 'p1']);
  });

  it('calls on-time appointments before priority categories, inside the same quota', () => {
    const queue = [normal('n1', 0), normal('n2', 1), category('c1', 2), appointment('a1', 5, 0)];

    expect(ids(callOrder(queue, Number.POSITIVE_INFINITY, RULE, NOW))).toEqual(['a1', 'n1', 'n2', 'c1']);
  });

  it('calls on-time appointments by their booked time, not by arrival; the same time goes by arrival', () => {
    const queue = [appointment('10:20', 1, 20), appointment('10:10 second', 5, 10), appointment('10:10 first', 3, 10)];

    expect(ids(callOrder(queue, 5, RULE, NOW))).toEqual(['10:10 first', '10:10 second', '10:20']);
  });

  it('calls a late appointment as a normal ticket, by arrival', () => {
    const queue = [normal('n1', 0), appointment('late', 20, 0), normal('n2', 25)];

    expect(ids(callOrder(queue, Number.POSITIVE_INFINITY, RULE, NOW))).toEqual(['n1', 'late', 'n2']);
  });

  it('calls priority tickets back to back when no normal ticket waits', () => {
    const queue = [category('p1', 0), category('p2', 1), category('p3', 2)];

    expect(ids(callOrder(queue, 0, RULE, NOW))).toEqual(['p1', 'p2', 'p3']);
  });

  it('waits for the configured number of normal calls before the next priority ticket', () => {
    const queue = [normal('n1', 0), normal('n2', 1), category('p1', 2)];

    expect(ids(callOrder(queue, 1, RULE, NOW))).toEqual(['n1', 'p1', 'n2']);
    expect(ids(callOrder(queue, 1, { ...RULE, normalPerPriority: 1 }, NOW))).toEqual(['p1', 'n1', 'n2']);
  });

  it('keeps only waiting tickets', () => {
    const queue = [normal('n1', 0), ticket('gone', 1, { status: 'CALLED', urgent: true })];

    expect(ids(callOrder(queue, 0, RULE, NOW))).toEqual(['n1']);
  });
});

describe('normalCallsSincePriority (D-026)', () => {
  it('is unlimited when no priority ticket was called yet', () => {
    expect(normalCallsSincePriority([])).toBe(Number.POSITIVE_INFINITY);
    expect(normalCallsSincePriority(['NORMAL', null, 'URGENT'])).toBe(Number.POSITIVE_INFINITY);
  });

  it('counts the normal calls after the last priority call, ignoring urgent ones', () => {
    const lanes: (Lane | null)[] = ['NORMAL', 'CATEGORY', 'NORMAL', 'URGENT', null, 'APPOINTMENT', 'NORMAL'];

    expect(normalCallsSincePriority(lanes)).toBe(1);
    expect(normalCallsSincePriority(lanes.slice(0, 5))).toBe(2);
  });
});
