import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { isCheckViolation, isUniqueViolation } from '../prisma/db-errors';
import { PrismaService } from '../prisma/prisma.service';
import { serviceDay } from './domain/service-day';
import { ticketCode } from './tickets.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const WITH_TICKET = { service: true, ticket: { include: { issuingService: true } } } as const;

/** One appointment as staff see it; it never holds anything about the person (D-028). */
export interface AppointmentRow {
  id: string;
  code: string;
  windowStart: Date;
  windowEnd: Date;
  service: { letter: string; name: string };
  /** The code of the ticket, once the client came and took it. */
  ticketCode: string | null;
}

function toRow(appointment: Prisma.AppointmentGetPayload<{ include: typeof WITH_TICKET }>): AppointmentRow {
  const { id, code, windowStart, windowEnd, service, ticket } = appointment;
  return {
    id,
    code,
    windowStart,
    windowEnd,
    service: { letter: service.letter, name: service.name },
    ticketCode: ticket && ticketCode(ticket.issuingService.letter, ticket.number),
  };
}

/** D-028: staff book appointments; the client's side, the code, is in TicketsService. */
@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async ofDay(day: string): Promise<AppointmentRow[]> {
    // The Bucharest day starts and ends a few hours off the UTC one; serviceDay decides which rows are in it.
    const utcDay = new Date(`${day}T00:00:00Z`).getTime();
    const around = await this.prisma.appointment.findMany({
      where: { windowStart: { gte: new Date(utcDay - DAY_MS), lt: new Date(utcDay + 2 * DAY_MS) } },
      orderBy: [{ windowStart: 'asc' }, { createdAt: 'asc' }],
      include: WITH_TICKET,
    });
    return around.filter((appointment) => serviceDay(appointment.windowStart) === day).map(toRow);
  }

  async book(serviceId: string, windowStart: Date, windowEnd: Date): Promise<AppointmentRow> {
    const service = await this.prisma.service.findUnique({ where: { id: serviceId } });
    if (!service?.active) {
      throw new BadRequestException('Serviciul ales nu este disponibil.');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const booked = await tx.appointment.create({ data: { serviceId, windowStart, windowEnd }, include: WITH_TICKET });
        // After the insert, so that an end before the start gets the database's answer first.
        if (serviceDay(windowStart) !== serviceDay(windowEnd)) {
          throw new BadRequestException('Programarea trebuie să înceapă și să se termine în aceeași zi.');
        }
        return toRow(booked);
      });
    } catch (error) {
      // appointments_window_ends_after_start holds the rule; the answer only names it.
      if (isCheckViolation(error)) throw new BadRequestException('Programarea trebuie să se termine după ce începe.');
      // The random code was already taken: about one chance in 16 million per appointment.
      if (isUniqueViolation(error)) throw new ConflictException('Programarea nu s-a salvat. Încearcă din nou.');
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The same row lock as TicketsService.takeForAppointment: a client taking the ticket now goes first or gets 404.
      await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${id}::uuid FOR UPDATE`;
      const appointment = await tx.appointment.findUnique({ where: { id }, include: { ticket: true } });
      if (!appointment) {
        throw new NotFoundException('Programarea nu există.');
      }
      if (appointment.ticket) {
        throw new ConflictException('Clientul a luat deja bonul. Programarea nu mai poate fi ștearsă.');
      }
      await tx.appointment.delete({ where: { id } });
    });
  }
}
