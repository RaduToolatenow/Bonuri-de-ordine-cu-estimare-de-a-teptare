import { nearTurnDue } from '../src/queue/domain/near-turn';

describe('nearTurnDue (D-027)', () => {
  it('is due when as many tickets as the setting are ahead', () => {
    expect(nearTurnDue(3, 3)).toBe(true);
  });

  it('is due when fewer are ahead, down to none', () => {
    expect(nearTurnDue(1, 3)).toBe(true);
    expect(nearTurnDue(0, 3)).toBe(true);
  });

  it('is not due while one more than the setting is ahead', () => {
    expect(nearTurnDue(4, 3)).toBe(false);
  });

  it('follows the setting the admin chose', () => {
    expect(nearTurnDue(5, 5)).toBe(true);
    expect(nearTurnDue(2, 1)).toBe(false);
  });
});
