// Ticket numbers restart each day in the institution's time zone (AGENTS.md: UTC stored,
// Europe/Bucharest shown). Pure: the instant comes in as an argument.
const BUCHAREST_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Bucharest',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The service day of an instant, as YYYY-MM-DD in Europe/Bucharest. */
export function serviceDay(instant: Date): string {
  return BUCHAREST_DATE.format(instant);
}

const BUCHAREST_HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', hour: '2-digit', hourCycle: 'h23' });

/** The hour of day of an instant in Europe/Bucharest, 0–23 (D-021 groups service times by it). */
export function bucharestHour(instant: Date): number {
  return Number(BUCHAREST_HOUR.format(instant));
}
