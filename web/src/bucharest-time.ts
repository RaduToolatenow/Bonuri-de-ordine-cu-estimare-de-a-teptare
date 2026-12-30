// D-020 and AGENTS.md: times are stored in UTC and typed and shown in Europe/Bucharest, whatever
// time zone the admin's computer uses. Only the browser's Intl, no library.

const ZONE = 'Europe/Bucharest';
const MINUTE_MS = 60_000;

const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** The Bucharest wall clock at an instant, as numbers. */
function wallClock(instant: Date) {
  const parts = Object.fromEntries(PARTS.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour, minute: parts.minute };
}

/** How many minutes Bucharest is ahead of UTC at an instant (120 in winter, 180 in summer). */
function offsetMinutes(instant: Date): number {
  const { year, month, day, hour, minute } = wallClock(instant);
  return (Date.UTC(year, month - 1, day, hour, minute) - Math.floor(instant.getTime() / MINUTE_MS) * MINUTE_MS) / MINUTE_MS;
}

/**
 * A day (YYYY-MM-DD) and a time (HH:MM) typed in Bucharest, as the UTC instant; null when either
 * is not one. In the hour the clocks change, the offset of the hour before is used.
 */
export function bucharestToIso(day: string, time: string): string | null {
  const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dayMatch || !timeMatch) return null;
  const [year, month, date, hour, minute] = [...dayMatch.slice(1), ...timeMatch.slice(1)].map(Number);
  const asUtc = Date.UTC(year, month - 1, date, hour, minute);
  const check = new Date(asUtc);
  if (check.getUTCDate() !== date || check.getUTCMonth() !== month - 1 || hour > 23 || minute > 59) return null;
  const guess = new Date(asUtc - offsetMinutes(new Date(asUtc)) * MINUTE_MS);
  return new Date(asUtc - offsetMinutes(guess) * MINUTE_MS).toISOString();
}

/** The Bucharest day of an instant, as YYYY-MM-DD (the value of a date field). */
export function bucharestDay(instant: Date): string {
  const { year, month, day } = wallClock(instant);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The instant of Bucharest midnight on the day of `now`: the list shows breaks from there on. */
export function dayStartIso(now: Date): string {
  return bucharestToIso(bucharestDay(now), '00:00') as string;
}

/** The day itself, or the Monday after it when it falls on a weekend (D-031); days as YYYY-MM-DD. */
export function nextWeekday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const weekday = date.getUTCDay();
  if (weekday === 6) date.setUTCDate(date.getUTCDate() + 2);
  if (weekday === 0) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const DAY_WORDS = new Intl.DateTimeFormat('ro-RO', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' });
const DAY_WORDS_WITH_YEAR = new Intl.DateTimeFormat('ro-RO', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const CLOCK = new Intl.DateTimeFormat('ro-RO', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** The hours of an interval: "12:00–12:30". */
export function formatTimes(startsAt: string, endsAt: string): string {
  return `${CLOCK.format(new Date(startsAt))}–${CLOCK.format(new Date(endsAt))}`;
}

/** A day (YYYY-MM-DD) in words: "vineri, 8 ianuarie"; empty when it is not one. */
export function formatDay(day: string): string {
  const noon = bucharestToIso(day, '12:00');
  return noon ? DAY_WORDS.format(new Date(noon)) : '';
}

const DATE = new Intl.DateTimeFormat('ro-RO', { timeZone: ZONE, day: 'numeric', month: 'long' });
const DATE_WITH_YEAR = new Intl.DateTimeFormat('ro-RO', { timeZone: ZONE, day: 'numeric', month: 'long', year: 'numeric' });

/** A period of days as a title: "Vineri, 8 ianuarie" for one, "4 ianuarie – 8 ianuarie 2027" for more. */
export function formatPeriod(from: string, to: string): string {
  if (from === to) {
    const day = formatDay(from);
    return day.charAt(0).toUpperCase() + day.slice(1);
  }
  const noon = (day: string) => new Date(`${day}T12:00:00Z`);
  const start = from.slice(0, 4) === to.slice(0, 4) ? DATE : DATE_WITH_YEAR;
  return `${start.format(noon(from))} – ${DATE_WITH_YEAR.format(noon(to))}`;
}

/** A break as the admin reads it: "Azi, joi 10 decembrie · 12:00–12:30". */
export function formatBreak(startsAt: string, endsAt: string, now: Date): string {
  const start = new Date(startsAt);
  const sameYear = wallClock(start).year === wallClock(now).year;
  // Intl writes "vineri, 11 decembrie"; today reads "Azi, joi 10 decembrie".
  const words = (sameYear ? DAY_WORDS : DAY_WORDS_WITH_YEAR).format(start);
  const day = bucharestDay(start) === bucharestDay(now) ? `Azi, ${words.replace(',', '')}` : words.charAt(0).toUpperCase() + words.slice(1);
  return `${day} · ${formatTimes(startsAt, endsAt)}`;
}
