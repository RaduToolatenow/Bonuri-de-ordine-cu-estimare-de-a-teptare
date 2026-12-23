import { CallState } from '../src/queue/domain/call-order';
import { inArrivalOrder, position, QueueTicket } from '../src/queue/domain/position';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 7, 8, minute));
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

describe('position', () => {
  const mine = ticket('mine', 'A', 3, 10);

  it('is 0 when nobody is ahead', () => {
    expect(position(mine, [mine], STATE, NOW)).toBe(0);
  });

  it('counts only waiting tickets of the same service that arrived earlier', () => {
    const queue = [
      ticket('a1', 'A', 1, 1),
      ticket('a2', 'A', 2, 5),
      mine,
      ticket('a4', 'A', 4, 12),
      ticket('b1', 'B', 1, 2),
      ticket('a0', 'A', 9, 0, 'CALLED'),
      ticket('ax', 'A', 8, 3, 'DONE'),
    ];

    expect(position(mine, queue, STATE, NOW)).toBe(2);
  });

  it('breaks a tie on the same instant by the ticket number', () => {
    const same = ticket('same', 'A', 2, 10);

    expect(position(mine, [same, mine], STATE, NOW)).toBe(1);
    expect(position(same, [same, mine], STATE, NOW)).toBe(0);
  });

  it('counts a ticket that arrived later but is called first, such as an urgent one (D-026)', () => {
    const queue = [ticket('a1', 'A', 1, 1), mine, { ...ticket('u', 'A', 4, 20), urgent: true }, ticket('a5', 'A', 5, 21)];

    expect(position(mine, queue, STATE, NOW)).toBe(2);
  });
});

describe('inArrivalOrder', () => {
  it('keeps only waiting tickets, oldest first', () => {
    const queue = [
      ticket('a3', 'A', 3, 12),
      ticket('a1', 'A', 1, 1),
      ticket('called', 'A', 9, 0, 'CALLED'),
      ticket('b1', 'B', 1, 5),
      ticket('done', 'A', 8, 2, 'DONE'),
    ];

    expect(inArrivalOrder(queue).map((t) => t.id)).toEqual(['a1', 'b1', 'a3']);
  });

  it('puts the lower number first when two tickets arrived at the same instant', () => {
    expect(inArrivalOrder([ticket('a5', 'A', 5, 10), ticket('a4', 'A', 4, 10)]).map((t) => t.id)).toEqual(['a4', 'a5']);
  });

  it('is empty when nobody waits, and leaves the given list as it was', () => {
    const queue = [ticket('a2', 'A', 2, 3), ticket('a1', 'A', 1, 1)];

    expect(inArrivalOrder([])).toEqual([]);
    inArrivalOrder(queue);
    expect(queue.map((t) => t.id)).toEqual(['a2', 'a1']);
  });
});
