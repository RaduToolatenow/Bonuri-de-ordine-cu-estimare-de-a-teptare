import { bucharestHour, serviceDay } from '../src/queue/domain/service-day';

// Ticket numbers restart each day in Europe/Bucharest (UTC+2 in winter, UTC+3 in summer).
describe('serviceDay', () => {
  it.each([
    ['2026-12-07T21:59:00Z', '2026-12-07', 'winter, 23:59 local'],
    ['2026-12-07T22:01:00Z', '2026-12-08', 'winter, 00:01 local'],
    ['2026-07-01T20:59:00Z', '2026-07-01', 'summer, 23:59 local'],
    ['2026-07-01T21:01:00Z', '2026-07-02', 'summer, 00:01 local'],
    ['2026-03-28T21:30:00Z', '2026-03-28', 'the night the clock goes forward, 23:30 local'],
    ['2026-03-29T01:30:00Z', '2026-03-29', 'the night the clock goes forward, 04:30 local'],
    ['2026-10-24T20:30:00Z', '2026-10-24', 'the night the clock goes back, 23:30 local'],
    ['2026-10-25T01:30:00Z', '2026-10-25', 'the night the clock goes back, 03:30 local'],
  ])('%s is the service day %s (%s)', (instant, day) => {
    expect(serviceDay(new Date(instant))).toBe(day);
  });
});

// D-021: service times are grouped by the hour of day in Europe/Bucharest.
describe('bucharestHour', () => {
  it.each([
    ['2026-12-07T08:30:00Z', 10, 'winter, UTC+2'],
    ['2026-07-01T08:30:00Z', 11, 'summer, UTC+3'],
    ['2026-12-07T22:10:00Z', 0, 'winter, just after midnight local'],
  ])('%s is the hour %i (%s)', (instant, hour) => {
    expect(bucharestHour(new Date(instant))).toBe(hour);
  });
});
