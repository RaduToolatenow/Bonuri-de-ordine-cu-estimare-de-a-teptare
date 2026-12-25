import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CallStateService, QUEUE_FIELDS, toQueueTicket } from './call-state';
import { serviceCallOrder } from './domain/call-order';
import { dayColumn, ticketCode } from './tickets.service';

/** DS-006: how many codes the display lists under "Urmează" for each service; a layout size, not a queue rule. */
const NEXT_ON_DISPLAY = 3;

/** What the room display shows (R-03): codes only, nothing about the people behind them. */
export interface DisplayState {
  counters: { name: string; ticket: { code: string; status: string; calledAt: Date | null } | null }[];
  services: { letter: string; name: string; next: string[] }[];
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
    return {
      counters: counters.map((counter) => {
        // tickets_one_active_per_counter: at most one CALLED or SERVING ticket per counter.
        const [current] = counter.tickets;
        const ticket = current
          ? { code: ticketCode(current.issuingService.letter, current.number), status: current.status, calledAt: current.calledAt }
          : null;
        return { name: counter.name, ticket };
      }),
      services: services.map((service) => ({
        letter: service.letter,
        name: service.name,
        // D-026: in the order the counters will call them.
        next: serviceCallOrder(service.id, waiting, calls, now)
          .slice(0, NEXT_ON_DISPLAY)
          .map((ticket) => ticket.code),
      })),
      lastCallAt: lastCall?.at ?? null,
    };
  }
}
