import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { queueReport, QueueReport, ReportRow, ReportTicket } from './domain/queue-report';
import { serviceDay } from './domain/service-day';

const DAY_MS = 24 * 60 * 60 * 1000;
/** D-029: keeps one request small; not a queue rule, so not a setting. */
const MAX_DAYS = 92;

type Means = Pick<ReportRow<unknown>, 'meanWaitMin' | 'meanServiceMin'>;

/** The answer of GET /api/reports: the calculation with the names of the services and counters. */
export interface Report extends Pick<QueueReport, 'totals' | 'peakHours'> {
  from: string;
  to: string;
  services: ({ id: string; letter: string; name: string; taken: number; absent: number; neverCalled: number } & Means)[];
  counters: ({ id: string; name: string; called: number } & Means)[];
  hours: ({ hour: number; taken: number } & Means)[];
}

/** R-09: loads the tickets of a period and reports on them. */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async ofPeriod(from: string, to: string): Promise<Report> {
    const days = (new Date(to).getTime() - new Date(from).getTime()) / DAY_MS + 1;
    if (days < 1) {
      throw new BadRequestException('Prima zi trebuie să fie înaintea ultimei zile sau aceeași.');
    }
    if (days > MAX_DAYS) {
      throw new BadRequestException(`Alege cel mult ${MAX_DAYS} de zile.`);
    }
    const [tickets, services, counters] = await Promise.all([
      this.tickets(from, to),
      this.prisma.service.findMany({ select: { id: true, letter: true, name: true }, orderBy: { letter: 'asc' } }),
      this.prisma.counter.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    const report = queueReport(tickets, serviceDay(new Date()));
    const serviceRows = new Map(report.services.map((row) => [row.key, row]));
    const counterRows = new Map(report.counters.map((row) => [row.key, row]));
    return {
      from,
      to,
      totals: report.totals,
      peakHours: report.peakHours,
      services: services.flatMap((service) => {
        const row = serviceRows.get(service.id);
        return row ? [{ ...service, taken: row.taken, ...means(row), absent: row.absent, neverCalled: row.neverCalled }] : [];
      }),
      counters: counters.flatMap((counter) => {
        const row = counterRows.get(counter.id);
        return row ? [{ ...counter, called: row.called, ...means(row) }] : [];
      }),
      hours: report.hours.map((row) => ({ hour: row.key, taken: row.taken, ...means(row) })),
    };
  }

  private async tickets(from: string, to: string): Promise<ReportTicket[]> {
    const rows = await this.prisma.ticket.findMany({
      where: { serviceDay: { gte: new Date(from), lte: new Date(to) } },
      select: {
        issuingServiceId: true,
        serviceId: true,
        counterId: true,
        status: true,
        serviceDay: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
        events: { where: { kind: 'CALLED' }, orderBy: { id: 'asc' }, select: { at: true, serviceId: true, counterId: true } },
      },
    });
    return rows.map(({ events, serviceDay: day, ...ticket }) => ({ ...ticket, serviceDay: day.toISOString().slice(0, 10), calls: events }));
  }
}

function means({ meanWaitMin, meanServiceMin }: Means): Means {
  return { meanWaitMin, meanServiceMin };
}
