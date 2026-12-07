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
