import { position, QueueTicket } from '../src/queue/domain/position';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 7, 8, minute));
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
    expect(position(mine, [mine])).toBe(0);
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

    expect(position(mine, queue)).toBe(2);
  });

  it('breaks a tie on the same instant by the ticket number', () => {
    const same = ticket('same', 'A', 2, 10);

    expect(position(mine, [same, mine])).toBe(1);
    expect(position(same, [same, mine])).toBe(0);
  });
});
