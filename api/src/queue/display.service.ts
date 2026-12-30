import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CallStateService, QUEUE_FIELDS, toQueueTicket } from './call-state';
import { serviceCallOrder } from './domain/call-order';
import { dayColumn, ticketCode } from './tickets.service';

/** DS-006: how many codes the display lists under "Urmează" for each service; a layout size, not a queue rule. */
const NEXT_ON_DISPLAY = 3;

/** What the room display and the home page show (R-03, DS-013): codes only, nothing about the people behind them. */
export interface DisplayState {
  counters: { name: string; ticket: { code: string; status: string; calledAt: Date | null } | null }[];
  services: { letter: string; name: string; next: string[] }[];
  /** DS-013: how many tickets wait for each active service, by its letter. */
  waiting: Record<string, number>;
  /** D-030: when today's newest call or recall was made; the display chimes when it moves on. */
  lastCallAt: Date | null;
}

@Injectable()
export class DisplayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly callState: CallStateService,
  ) {}

  async state(): Promise<DisplayState> {
    const now = new Date();
    const day = dayColumn(now);
    const [counters, services, rows, calls, lastCall] = await Promise.all([
      this.prisma.counter.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        include: { tickets: { where: { status: { in: ['CALLED', 'SERVING'] } }, include: { issuingService: true } } },
      }),
      this.prisma.service.findMany({ where: { active: true }, orderBy: { letter: 'asc' } }),
      this.prisma.ticket.findMany({
        where: { status: 'WAITING', serviceDay: day },
        select: { ...QUEUE_FIELDS, issuingService: { select: { letter: true } } },
      }),
      this.callState.state(day),
      this.prisma.ticketEvent.findFirst({
        where: { kind: { in: ['CALLED', 'RECALLED'] }, ticket: { serviceDay: day } },
        orderBy: { at: 'desc' },
        select: { at: true },
      }),
    ]);
    const waiting = rows.map((row) => ({ ...toQueueTicket(row), code: ticketCode(row.issuingService.letter, row.number) }));
    // D-026: in the order the counters will call them.
    const queues = services.map((service) => ({ service, queue: serviceCallOrder(service.id, waiting, calls, now) }));
    return {
      counters: counters.map((counter) => {
        // tickets_one_active_per_counter: at most one CALLED or SERVING ticket per counter.
        const [current] = counter.tickets;
        const ticket = current
          ? { code: ticketCode(current.issuingService.letter, current.number), status: current.status, calledAt: current.calledAt }
          : null;
        return { name: counter.name, ticket };
      }),
      services: queues.map(({ service, queue }) => ({
        letter: service.letter,
        name: service.name,
        next: queue.slice(0, NEXT_ON_DISPLAY).map((ticket) => ticket.code),
      })),
      waiting: Object.fromEntries(queues.map(({ service, queue }) => [service.letter, queue.length])),
      lastCallAt: lastCall?.at ?? null,
    };
  }
}
