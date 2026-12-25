import { TicketStatus } from './position';
import { bucharestHour } from './service-day';

/** What the report needs to know about a ticket of the period (D-029). */
export interface ReportTicket {
  /** The service it was taken for; a transfer changes only `serviceId` (D-016). */
  issuingServiceId: string;
  serviceId: string;
  counterId: string | null;
  status: TicketStatus;
  /** YYYY-MM-DD in Europe/Bucharest. */
  serviceDay: string;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  /** Its calls, oldest first; recalls are not calls. */
  calls: { at: Date; serviceId: string | null; counterId: string | null }[];
}

/** One line of a table; a mean is in whole minutes, null when nothing was measured. */
export interface ReportRow<K> {
  key: K;
  taken: number;
  called: number;
  absent: number;
  neverCalled: number;
  meanWaitMin: number | null;
  meanServiceMin: number | null;
}

export interface QueueReport {
  totals: { taken: number; absent: number; neverCalled: number };
  /** The hours with the most tickets taken: several when they tie, none without tickets. */
  peakHours: number[];
  services: ReportRow<string>[];
  counters: ReportRow<string>[];
  /** By Bucharest hour, 0–23, in order. */
  hours: ReportRow<number>[];
}

function mean(durationsMs: number[]): number | null {
  if (durationsMs.length === 0) return null;
  return Math.round(durationsMs.reduce((sum, each) => sum + each, 0) / durationsMs.length / 60_000);
}

/** Collects the counts and the measured times of one table, line by line. */
class Tally<K> {
  private readonly lines = new Map<K, { taken: number; called: number; absent: number; neverCalled: number; waits: number[]; services: number[] }>();

  at(key: K) {
    const line = this.lines.get(key) ?? { taken: 0, called: 0, absent: 0, neverCalled: 0, waits: [], services: [] };
    this.lines.set(key, line);
    return line;
  }

  rows(): ReportRow<K>[] {
    return [...this.lines].map(([key, { waits, services, ...counts }]) => ({ key, ...counts, meanWaitMin: mean(waits), meanServiceMin: mean(services) }));
  }
}

/**
 * D-029: the wait runs from taking the ticket to its first call, for that call's service and
 * counter and the hour it was taken; the service time from start to finish, by the hour started.
 * `today` is the current service day: its waiting tickets can still be called.
 */
export function queueReport(tickets: ReportTicket[], today: string): QueueReport {
  const services = new Tally<string>();
  const counters = new Tally<string>();
  const hours = new Tally<number>();
  const totals = { taken: tickets.length, absent: 0, neverCalled: 0 };

  for (const ticket of tickets) {
    const hourTaken = bucharestHour(ticket.createdAt);
    services.at(ticket.issuingServiceId).taken++;
    hours.at(hourTaken).taken++;

    for (const { counterId } of ticket.calls) if (counterId) counters.at(counterId).called++;
    const first = ticket.calls.at(0);
    if (first) {
      const wait = first.at.getTime() - ticket.createdAt.getTime();
      if (first.serviceId) services.at(first.serviceId).waits.push(wait);
      if (first.counterId) counters.at(first.counterId).waits.push(wait);
      hours.at(hourTaken).waits.push(wait);
    }

    if (ticket.status === 'DONE' && ticket.startedAt && ticket.finishedAt) {
      const service = ticket.finishedAt.getTime() - ticket.startedAt.getTime();
      services.at(ticket.serviceId).services.push(service);
      if (ticket.counterId) counters.at(ticket.counterId).services.push(service);
      hours.at(bucharestHour(ticket.startedAt)).services.push(service);
    }

    const left = ticket.status === 'ABSENT' ? 'absent' : ticket.status === 'WAITING' && ticket.serviceDay < today ? 'neverCalled' : null;
    if (left) {
      services.at(ticket.serviceId)[left]++;
      totals[left]++;
    }
  }

  const byHour = hours.rows().sort((a, b) => a.key - b.key);
  const most = Math.max(...byHour.map((row) => row.taken));
  return {
    totals,
    peakHours: byHour.filter((row) => row.taken === most).map((row) => row.key),
    services: services.rows(),
    counters: counters.rows(),
    hours: byHour,
  };
}
