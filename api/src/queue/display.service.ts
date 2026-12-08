import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { inArrivalOrder } from './domain/position';
import { dayColumn, ticketCode } from './tickets.service';

/** DS-006: how many codes the display lists under "Urmează" for each service; a layout size, not a queue rule. */
const NEXT_ON_DISPLAY = 3;

/** What the room display shows (R-03): codes only, nothing about the people behind them. */
export interface DisplayState {
  counters: { name: string; ticket: { code: string; status: string; calledAt: Date | null } | null }[];
  services: { letter: string; name: string; next: string[] }[];
}

@Injectable()
export class DisplayService {
  constructor(private readonly prisma: PrismaService) {}

  async state(): Promise<DisplayState> {
    const [counters, services, waiting] = await Promise.all([
      this.prisma.counter.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        include: { tickets: { where: { status: { in: ['CALLED', 'SERVING'] } }, include: { issuingService: true } } },
      }),
      this.prisma.service.findMany({ where: { active: true }, orderBy: { letter: 'asc' } }),
      this.prisma.ticket.findMany({ where: { status: 'WAITING', serviceDay: dayColumn(new Date()) }, include: { issuingService: true } }),
    ]);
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
        next: inArrivalOrder(waiting.filter((ticket) => ticket.serviceId === service.id))
          .slice(0, NEXT_ON_DISPLAY)
          .map((ticket) => ticketCode(ticket.issuingService.letter, ticket.number)),
      })),
    };
  }
}
