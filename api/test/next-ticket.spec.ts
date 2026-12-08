import { nextTicket } from '../src/queue/domain/next-ticket';
import { QueueTicket } from '../src/queue/domain/position';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 8, 8, minute));
const ticket = (id: string, serviceId: string, number: number, minute: number, status: QueueTicket['status'] = 'WAITING'): QueueTicket => ({
  id,
  serviceId,
  number,
  createdAt: at(minute),
  status,
});

describe('nextTicket (D-014: arrival order)', () => {
  it('is null when nothing waits', () => {
    expect(nextTicket(['A'], [])).toBeNull();
  });

  it('picks the oldest waiting ticket among the services the counter serves', () => {
    const queue = [ticket('a2', 'A', 2, 5), ticket('b1', 'B', 1, 3), ticket('a1', 'A', 1, 4), ticket('c1', 'C', 1, 1)];

    expect(nextTicket(['A', 'B'], queue)?.id).toBe('b1');
    expect(nextTicket(['A'], queue)?.id).toBe('a1');
  });

  it('ignores tickets that are not waiting', () => {
    const queue = [ticket('a1', 'A', 1, 1, 'CALLED'), ticket('a2', 'A', 2, 2, 'ABSENT'), ticket('a3', 'A', 3, 3)];

    expect(nextTicket(['A'], queue)?.id).toBe('a3');
  });

  it('is null when only other services have tickets', () => {
    expect(nextTicket(['A'], [ticket('b1', 'B', 1, 1)])).toBeNull();
  });

  it('breaks a tie on the same instant by the ticket number', () => {
    const queue = [ticket('a7', 'A', 7, 2), ticket('a6', 'A', 6, 2)];

    expect(nextTicket(['A'], queue)?.id).toBe('a6');
  });
});
