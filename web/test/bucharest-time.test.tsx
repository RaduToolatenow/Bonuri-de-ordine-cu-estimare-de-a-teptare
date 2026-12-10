import { describe, expect, it } from 'vitest';
import { bucharestDay, bucharestToIso, dayStartIso, formatBreak } from '../src/bucharest-time';

// Bucharest is UTC+2 in winter and UTC+3 in summer (since 26 March 2026, until 25 October 2026).

describe('bucharestToIso: a wall time typed in Bucharest as the UTC instant the server stores (D-020)', () => {
  it('takes two hours off in winter and three in summer', () => {
    expect(bucharestToIso('2026-12-10', '12:00')).toBe('2026-12-10T10:00:00.000Z');
    expect(bucharestToIso('2026-07-01', '12:00')).toBe('2026-07-01T09:00:00.000Z');
  });

  it('moves to the previous UTC day for a time just after midnight', () => {
    expect(bucharestToIso('2026-12-10', '00:30')).toBe('2026-12-09T22:30:00.000Z');
  });

  it('answers null for a day or a time that is not one', () => {
    for (const [day, time] of [['', '12:00'], ['2026-12-10', ''], ['10.12.2026', '12:00'], ['2026-12-10', '25:00'], ['2026-02-30', '12:00']]) {
      expect(bucharestToIso(day, time)).toBeNull();
    }
  });
});

describe('bucharestDay and dayStartIso: today in Bucharest, for the list and the date field', () => {
  it("names the Bucharest day, which starts before the UTC one", () => {
    expect(bucharestDay(new Date('2026-12-09T22:30:00Z'))).toBe('2026-12-10');
    expect(bucharestDay(new Date('2026-12-10T21:59:00Z'))).toBe('2026-12-10');
  });

  it("gives the instant of the day's Bucharest midnight", () => {
    expect(dayStartIso(new Date('2026-12-10T15:00:00Z'))).toBe('2026-12-09T22:00:00.000Z');
    expect(dayStartIso(new Date('2026-12-09T22:30:00Z'))).toBe('2026-12-09T22:00:00.000Z');
    expect(dayStartIso(new Date('2026-07-01T12:00:00Z'))).toBe('2026-06-30T21:00:00.000Z');
  });
});

describe('formatBreak: a break as the admin reads it, in Bucharest time', () => {
  const now = new Date('2026-12-10T08:00:00Z');

  it('says Azi for today and names the weekday and the date', () => {
    expect(formatBreak('2026-12-10T10:00:00Z', '2026-12-10T10:30:00Z', now)).toBe('Azi, miercuri 10 decembrie · 12:00–12:30');
    expect(formatBreak('2026-12-11T08:00:00Z', '2026-12-11T08:15:00Z', now)).toBe('Joi, 11 decembrie · 10:00–10:15');
  });

  it('adds the year only when it is not this one', () => {
    expect(formatBreak('2027-01-04T08:00:00Z', '2027-01-04T08:30:00Z', now)).toBe('Luni, 4 ianuarie 2027 · 10:00–10:30');
  });
});
