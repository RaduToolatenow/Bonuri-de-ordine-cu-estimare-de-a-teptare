import { CallState } from '../src/queue/domain/call-order';
import { nextTicket } from '../src/queue/domain/next-ticket';
import { QueueTicket } from '../src/queue/domain/position';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 8, 8, minute));
const NOW = at(59);
// No priority marks and no call yet: arrival order (D-026 with nothing to interleave).
const STATE: CallState = { rule: { normalPerPriority: 2, toleranceMin: 15 }, normalCallsSincePriority: {} };
const ticket = (id: string, serviceId: string, number: number, minute: number, status: QueueTicket['status'] = 'WAITING'): QueueTicket => ({
  id,
  serviceId,
  number,
  createdAt: at(minute),
  status,
});

describe('nextTicket (D-026; arrival order without marks)', () => {
  it('is null when nothing waits', () => {
    expect(nextTicket(['A'], [], STATE, NOW)).toBeNull();
  });

  it('picks the oldest waiting ticket among the services the counter serves', () => {
    const queue = [ticket('a2', 'A', 2, 5), ticket('b1', 'B', 1, 3), ticket('a1', 'A', 1, 4), ticket('c1', 'C', 1, 1)];

    expect(nextTicket(['A', 'B'], queue, STATE, NOW)?.id).toBe('b1');
    expect(nextTicket(['A'], queue, STATE, NOW)?.id).toBe('a1');
  });

  it('ignores tickets that are not waiting', () => {
    const queue = [ticket('a1', 'A', 1, 1, 'CALLED'), ticket('a2', 'A', 2, 2, 'ABSENT'), ticket('a3', 'A', 3, 3)];

    expect(nextTicket(['A'], queue, STATE, NOW)?.id).toBe('a3');
  });

  it('is null when only other services have tickets', () => {
    expect(nextTicket(['A'], [ticket('b1', 'B', 1, 1)], STATE, NOW)).toBeNull();
  });

  it('breaks a tie on the same instant by the ticket number', () => {
    const queue = [ticket('a7', 'A', 7, 2), ticket('a6', 'A', 6, 2)];

    expect(nextTicket(['A'], queue, STATE, NOW)?.id).toBe('a6');
  });

  it('picks by lane first across services, then by arrival (D-026)', () => {
    const queue = [ticket('a1', 'A', 1, 1), { ...ticket('b1', 'B', 1, 5), priorityCategoryId: 'senior' }];

    expect(nextTicket(['A', 'B'], queue, STATE, NOW)?.id).toBe('b1');
    expect(nextTicket(['A', 'B'], [...queue, { ...ticket('a2', 'A', 2, 9), urgent: true }], STATE, NOW)?.id).toBe('a2');
  });

  it('picks the appointment booked earlier across services, whoever arrived first (D-026)', () => {
    const queue = [{ ...ticket('a1', 'A', 1, 1), appointmentStart: at(50) }, { ...ticket('b1', 'B', 1, 9), appointmentStart: at(40) }];

    expect(nextTicket(['A', 'B'], queue, STATE, NOW)?.id).toBe('b1');
  });

  it('keeps the quota of each service apart (D-026)', () => {
    const queue = [ticket('a1', 'A', 1, 1), { ...ticket('a2', 'A', 2, 5), priorityCategoryId: 'senior' }];
    const justCalledPriorityInB: CallState = { ...STATE, normalCallsSincePriority: { B: 0 } };
    const justCalledPriorityInA: CallState = { ...STATE, normalCallsSincePriority: { A: 0 } };

    expect(nextTicket(['A'], queue, justCalledPriorityInB, NOW)?.id).toBe('a2');
    expect(nextTicket(['A'], queue, justCalledPriorityInA, NOW)?.id).toBe('a1');
  });
});
