import { applyAction, ConsoleAction } from '../src/queue/domain/console-actions';
import { TicketStatus } from '../src/queue/domain/position';

const ABSENT_AFTER_CALLS = 2;
const ticket = (status: TicketStatus, callCount = 1, serviceId = 'A') => ({ status, callCount, serviceId });
const ALL_STATUSES: TicketStatus[] = ['WAITING', 'CALLED', 'SERVING', 'DONE', 'ABSENT', 'CANCELLED'];

/** The statuses from which an action is allowed (D-015). */
const ALLOWED_FROM: Record<ConsoleAction, TicketStatus[]> = {
  recall: ['CALLED'],
  start: ['CALLED'],
  finish: ['SERVING'],
  absent: ['CALLED'],
  transfer: ['CALLED', 'SERVING'],
};

describe('applyAction (D-015)', () => {
  it('allows each action only from its statuses', () => {
    for (const action of Object.keys(ALLOWED_FROM) as ConsoleAction[]) {
      for (const status of ALL_STATUSES) {
        const result = applyAction(action, ticket(status, 5), ABSENT_AFTER_CALLS, 'B');
        expect({ action, status, allowed: result.ok }).toEqual({ action, status, allowed: ALLOWED_FROM[action].includes(status) });
      }
    }
  });

  it('recall keeps the ticket called and counts one more call', () => {
    expect(applyAction('recall', ticket('CALLED', 1), ABSENT_AFTER_CALLS)).toEqual({ ok: true, status: 'CALLED', callCount: 2 });
  });

  it('start makes the ticket served and finish makes it done', () => {
    expect(applyAction('start', ticket('CALLED', 1), ABSENT_AFTER_CALLS)).toEqual({ ok: true, status: 'SERVING', callCount: 1 });
    expect(applyAction('finish', ticket('SERVING', 1), ABSENT_AFTER_CALLS)).toEqual({ ok: true, status: 'DONE', callCount: 1 });
  });

  it('refuses absent before the ticket was called enough times, and allows it at the threshold', () => {
    expect(applyAction('absent', ticket('CALLED', 1), 2).ok).toBe(false);
    expect(applyAction('absent', ticket('CALLED', 2), 2)).toEqual({ ok: true, status: 'ABSENT', callCount: 2 });
    expect(applyAction('absent', ticket('CALLED', 1), 1).ok).toBe(true);
  });

  it('transfer puts the ticket back to waiting with no calls counted', () => {
    expect(applyAction('transfer', ticket('SERVING', 3), ABSENT_AFTER_CALLS, 'B')).toEqual({ ok: true, status: 'WAITING', callCount: 0 });
  });

  it('refuses a transfer to the same service', () => {
    expect(applyAction('transfer', ticket('CALLED', 1, 'A'), ABSENT_AFTER_CALLS, 'A').ok).toBe(false);
  });
});
