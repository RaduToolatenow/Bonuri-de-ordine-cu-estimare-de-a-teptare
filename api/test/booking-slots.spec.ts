import { bookingDay, BookingRule, daySlots, freeSlots } from '../src/queue/domain/booking-slots';

const RULE: BookingRule = { opensAt: '08:00', closesAt: '20:00', daysAhead: 30 };
// Wednesday 30 December 2026, 10:00 in Bucharest (UTC+2).
const NOW = new Date('2026-12-30T08:00:00Z');
const starts = (day: string, slotMin: number, now = NOW, rule = RULE) => daySlots(day, slotMin, rule, now).map((slot) => slot.windowStart.toISOString());

describe('bookingDay (D-031): Monday to Friday, at most 30 days ahead', () => {
  it.each([
    ['today', '2026-12-30', true],
    ['a Friday', '2027-01-08', true],
    ['a Saturday', '2027-01-09', false],
    ['a Sunday', '2027-01-10', false],
    ['yesterday', '2026-12-29', false],
    ['30 days ahead', '2027-01-29', true],
    ['a weekday 33 days ahead', '2027-02-01', false],
  ])('%s', (_name, day, expected) => {
    expect(bookingDay(day, RULE, NOW)).toBe(expected);
  });

  it('counts from the Bucharest day, not the UTC one', () => {
    // 23:30 UTC on the 29th is already the 30th in Bucharest.
    expect(bookingDay('2026-12-29', RULE, new Date('2026-12-29T23:30:00Z'))).toBe(false);
  });
});

describe('daySlots (D-031): the hours of a day a client can book', () => {
  it('fills 08:00 to 20:00 in Bucharest with slots of the length of the service', () => {
    const quarter = daySlots('2027-01-08', 15, RULE, NOW);

    expect(quarter).toHaveLength(48);
    expect(quarter[0]).toEqual({ windowStart: new Date('2027-01-08T06:00:00Z'), windowEnd: new Date('2027-01-08T06:15:00Z') });
    expect(quarter[47].windowEnd).toEqual(new Date('2027-01-08T18:00:00Z'));
    expect(daySlots('2027-01-08', 30, RULE, NOW)).toHaveLength(24);
  });

  it('leaves out a last slot that would end after closing', () => {
    const slots = daySlots('2027-01-08', 25, RULE, NOW);

    expect(slots).toHaveLength(28);
    expect(slots[27].windowEnd).toEqual(new Date('2027-01-08T17:40:00Z'));
  });

  it('leaves out the hours already begun today', () => {
    expect(starts('2026-12-30', 30)[0]).toBe('2026-12-30T08:30:00.000Z');
  });

  it('opens at 08:00 in Bucharest before and after the clocks change', () => {
    const march = new Date('2027-03-20T08:00:00Z');

    expect(starts('2027-03-26', 15, march)[0]).toBe('2027-03-26T06:00:00.000Z');
    expect(starts('2027-03-29', 15, march)[0]).toBe('2027-03-29T05:00:00.000Z');
  });

  it('has none on a day that cannot be booked', () => {
    expect(daySlots('2027-01-09', 15, RULE, NOW)).toEqual([]);
  });
});

describe('freeSlots (D-031): one appointment per slot', () => {
  const slots = daySlots('2027-01-08', 15, { ...RULE, closesAt: '09:00' }, NOW);
  const window = (from: string, to: string) => ({ windowStart: new Date(`2027-01-08T${from}:00Z`), windowEnd: new Date(`2027-01-08T${to}:00Z`) });
  const free = (...taken: ReturnType<typeof window>[]) => freeSlots(slots, taken).map((slot) => slot.windowStart.toISOString().slice(11, 16));

  it('leaves out every slot an appointment overlaps, however it was booked', () => {
    expect(free(window('06:10', '06:20'))).toEqual(['06:30', '06:45']);
  });

  it('keeps the slots right before and right after an appointment', () => {
    expect(free(window('06:15', '06:30'))).toEqual(['06:00', '06:30', '06:45']);
  });
});
