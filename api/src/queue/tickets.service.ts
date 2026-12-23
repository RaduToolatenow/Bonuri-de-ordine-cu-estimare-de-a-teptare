import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CallStateService } from './call-state';
import { position } from './domain/position';
import { WaitEstimate } from './domain/wait-estimate';
import { EstimateService } from './estimate.service';
import { QueueEvents } from './queue-events';
import { serviceDay } from './domain/service-day';
import { TicketLimitService } from './ticket-limit';

// Three digits per service and day: A001 … A999.
const MAX_NUMBER = 999;

export interface TakenTicket {
  code: string;
  publicToken: string;
}

/** What the phone page shows; nothing that identifies a person. */
export interface PublicTicket {
  code: string;
  serviceName: string;
  status: string;
  ahead: number | null;
  counterName: string | null;
  /** D-021: only while WAITING; null when no open counter serves the service. */
  estimate: WaitEstimate | null;
}

export function ticketCode(letter: string, number: number): string {
  return `${letter}${String(number).padStart(3, '0')}`;
}

/** The day column holds a date; the service day is taken in Europe/Bucharest. */
export function dayColumn(instant: Date): Date {
  return new Date(`${serviceDay(instant)}T00:00:00Z`);
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: TicketLimitService,
    private readonly events: QueueEvents,
    private readonly estimates: EstimateService,
    private readonly callState: CallStateService,
  ) {}

  activeServices() {
    return this.prisma.service.findMany({
      where: { active: true },
      select: { id: true, letter: true, name: true },
      orderBy: { letter: 'asc' },
    });
  }

  async take(serviceId: string, ip: string): Promise<TakenTicket> {
    const service = await this.prisma.service.findUnique({ where: { id: serviceId } });
    if (!service?.active) {
      throw new BadRequestException('Serviciul ales nu este disponibil.');
    }
    await this.limit.take(ip);

    const day = dayColumn(new Date());
    const ticket = await this.prisma.$transaction(async (tx) => {
      // The service row lock makes simultaneous tickets wait in turn for the next number.
      // Numbers belong to the issuing service, so tickets transferred in do not count (D-016).
      await tx.$queryRaw`SELECT id FROM services WHERE id = ${serviceId}::uuid FOR UPDATE`;
      const last = await tx.ticket.aggregate({ where: { issuingServiceId: serviceId, serviceDay: day }, _max: { number: true } });
      const number = (last._max.number ?? 0) + 1;
      if (number > MAX_NUMBER) {
        throw new ConflictException('S-au terminat numerele de azi pentru acest serviciu.');
      }
      const created = await tx.ticket.create({ data: { serviceId, issuingServiceId: serviceId, serviceDay: day, number } });
      await tx.ticketEvent.create({ data: { ticketId: created.id, kind: 'CREATED', serviceId } });
      return created;
    });
    this.events.changed();
    return { code: ticketCode(service.letter, ticket.number), publicToken: ticket.publicToken };
  }

  async byToken(publicToken: string): Promise<PublicTicket> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { publicToken },
      include: { service: true, issuingService: true, counter: true },
    });
    if (!ticket) {
      throw new NotFoundException('Bonul nu există.');
    }
    let ahead: number | null = null;
    let estimate: WaitEstimate | null = null;
    if (ticket.status === 'WAITING') {
      // Every service's queue: people ahead in another service can share a counter (W-03).
      const [queue, state] = await Promise.all([this.callState.waiting(ticket.serviceDay), this.callState.state(ticket.serviceDay)]);
      const now = new Date();
      ahead = position(ticket, queue, state, now);
      estimate = await this.estimates.forTicket(ticket, queue, state, now);
    }
    const atCounter = ticket.status === 'CALLED' || ticket.status === 'SERVING';
    return {
      code: ticketCode(ticket.issuingService.letter, ticket.number),
      serviceName: ticket.service.name,
      status: ticket.status,
      ahead,
      counterName: atCounter ? (ticket.counter?.name ?? null) : null,
      estimate,
    };
  }
}
