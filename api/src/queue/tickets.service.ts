import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Appointment, Prisma, Service, Ticket } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CallStateService } from './call-state';
import { lostPriority } from './domain/call-order';
import { position } from './domain/position';
import { WaitEstimate } from './domain/wait-estimate';
import { EstimateService } from './estimate.service';
import { PrioritySettingsService } from './priority-settings';
import { QueueEvents } from './queue-events';
import { serviceDay, serviceDayWords } from './domain/service-day';
import { TicketLimitService } from './ticket-limit';

// Three digits per service and day: A001 … A999.
const MAX_NUMBER = 999;

export interface TakenTicket {
  code: string;
  publicToken: string;
}

/** D-028: the kiosk did not see which service was picked, so the answer names it. */
export interface AppointmentTicket extends TakenTicket {
  serviceName: string;
  /** The client came after the tolerance, so the ticket is a normal one. */
  late: boolean;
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
  /** D-028: only while WAITING, when a late appointment lost its priority. */
  late: boolean;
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
    private readonly prioritySettings: PrioritySettingsService,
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

    const ticket = await this.prisma.$transaction((tx) => this.issue(tx, serviceId));
    this.events.changed();
    return { code: ticketCode(service.letter, ticket.number), publicToken: ticket.publicToken };
  }

  /** D-028: one ticket for the appointment with this code, on its own day; D-026 decides whether it is late. */
  async takeForAppointment(code: string, ip: string): Promise<AppointmentTicket> {
    // Before the lookup, so wrong codes count too and cannot be tried without end.
    await this.limit.take(ip);
    const rule = await this.prioritySettings.rule();
    const { ticket, appointment } = await this.prisma.$transaction(async (tx) => {
      const appointment = await this.lockAppointment(tx, code);
      return { ticket: await this.issue(tx, appointment.serviceId, appointment.id), appointment };
    });
    this.events.changed();
    const { service, windowStart } = appointment;
    return {
      code: ticketCode(service.letter, ticket.number),
      publicToken: ticket.publicToken,
      serviceName: service.name,
      late: lostPriority({ ...ticket, appointmentStart: windowStart }, rule),
    };
  }

  /** The appointment, if a ticket can be taken for it now; locked, so the same code sent twice gives one ticket. */
  private async lockAppointment(tx: Prisma.TransactionClient, code: string): Promise<Appointment & { service: Service }> {
    await tx.$queryRaw`SELECT id FROM appointments WHERE code = ${code} FOR UPDATE`;
    const appointment = await tx.appointment.findUnique({ where: { code }, include: { service: true, ticket: true } });
    if (!appointment) {
      throw new NotFoundException('Nu am găsit programarea. Verifică codul sau întreabă la ghișeu.');
    }
    if (appointment.ticket) {
      throw new ConflictException('Pentru această programare s-a luat deja un bon. Întreabă la ghișeu.');
    }
    const [today, day] = [serviceDay(new Date()), serviceDay(appointment.windowStart)];
    const words = serviceDayWords(appointment.windowStart);
    if (day > today) {
      throw new BadRequestException(`Programarea ta este ${words}. Vei putea lua bonul în ziua aceea.`);
    }
    if (day < today) {
      throw new BadRequestException(`Programarea ta a fost ${words}. Întreabă la ghișeu.`);
    }
    if (!appointment.service.active) {
      throw new BadRequestException('Serviciul ales nu este disponibil.');
    }
    return appointment;
  }

  /** The next ticket of a service today, with its CREATED event. */
  private async issue(tx: Prisma.TransactionClient, serviceId: string, appointmentId?: string): Promise<Ticket> {
    const day = dayColumn(new Date());
    // The service row lock makes simultaneous tickets wait in turn for the next number.
    // Numbers belong to the issuing service, so tickets transferred in do not count (D-016).
    await tx.$queryRaw`SELECT id FROM services WHERE id = ${serviceId}::uuid FOR UPDATE`;
    const last = await tx.ticket.aggregate({ where: { issuingServiceId: serviceId, serviceDay: day }, _max: { number: true } });
    const number = (last._max.number ?? 0) + 1;
    if (number > MAX_NUMBER) {
      throw new ConflictException('S-au terminat numerele de azi pentru acest serviciu.');
    }
    const created = await tx.ticket.create({ data: { serviceId, issuingServiceId: serviceId, serviceDay: day, number, appointmentId } });
    await tx.ticketEvent.create({ data: { ticketId: created.id, kind: 'CREATED', serviceId } });
    return created;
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
    let late = false;
    if (ticket.status === 'WAITING') {
      // Every service's queue: people ahead in another service can share a counter (W-03).
      const [queue, state] = await Promise.all([this.callState.waiting(ticket.serviceDay), this.callState.state(ticket.serviceDay)]);
      const now = new Date();
      ahead = position(ticket, queue, state, now);
      late = queue.some((waiting) => waiting.id === ticket.id && lostPriority(waiting, state.rule));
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
      late,
    };
  }
}
