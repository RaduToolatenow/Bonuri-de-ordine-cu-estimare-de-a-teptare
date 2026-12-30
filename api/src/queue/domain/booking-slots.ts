import { bucharestHour, serviceDay } from './service-day';

const DAY_MS = 24 * 60 * 60_000;
const MINUTE_MS = 60_000;

/** The admin setting `booking`: opening and closing hours in Bucharest (HH:MM), and how far ahead clients book. */
export interface BookingRule {
  opensAt: string;
  closesAt: string;
  daysAhead: number;
}

export interface BookingWindow {
  windowStart: Date;
  windowEnd: Date;
}

const midnightUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);

function minutesOfDay(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** D-031: clients book Monday to Friday, from today to `daysAhead` days from now; `day` is YYYY-MM-DD. */
export function bookingDay(day: string, rule: BookingRule, now: Date): boolean {
  const weekday = new Date(midnightUtc(day)).getUTCDay();
  const ahead = (midnightUtc(day) - midnightUtc(serviceDay(now))) / DAY_MS;
  return weekday >= 1 && weekday <= 5 && ahead >= 0 && ahead <= rule.daysAhead;
}

/** D-031: every slot of a day that has not begun yet, taken or not, back to back from opening to closing. */
export function daySlots(day: string, slotMin: number, rule: BookingRule, now: Date): BookingWindow[] {
  if (!bookingDay(day, rule, now)) return [];
  // The clocks change on a Sunday night, so on a booking day the offset at noon holds for every slot.
  const offsetHours = bucharestHour(new Date(midnightUtc(day) + DAY_MS / 2)) - 12;
  const bucharestMidnight = midnightUtc(day) - offsetHours * 60 * MINUTE_MS;
  const closes = minutesOfDay(rule.closesAt);
  const slots: BookingWindow[] = [];
  for (let start = minutesOfDay(rule.opensAt); start + slotMin <= closes; start += slotMin) {
    const windowStart = new Date(bucharestMidnight + start * MINUTE_MS);
    if (windowStart > now) slots.push({ windowStart, windowEnd: new Date(windowStart.getTime() + slotMin * MINUTE_MS) });
  }
  return slots;
}

/** D-031: the slots no appointment overlaps; one that ends when the slot starts does not. */
export function freeSlots(slots: BookingWindow[], taken: BookingWindow[]): BookingWindow[] {
  return slots.filter((slot) => !taken.some((other) => other.windowStart < slot.windowEnd && other.windowEnd > slot.windowStart));
}
