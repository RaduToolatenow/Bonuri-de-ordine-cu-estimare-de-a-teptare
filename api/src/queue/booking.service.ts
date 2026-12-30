import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma, Service } from '../generated/prisma/client';
import { isUniqueViolation } from '../prisma/db-errors';
import { PrismaService } from '../prisma/prisma.service';
import { AppointmentRow, CODE_TAKEN, toRow, WITH_TICKET } from './appointments.service';
import { BookingSettingService } from './booking-setting';
import { BookingRule, BookingWindow, bookingDay, daySlots, freeSlots } from './domain/booking-slots';
import { bucharestTime, serviceDay } from './domain/service-day';
import { QueueEvents } from './queue-events';

/** D-031: how many appointments one client can have ahead of them. */
const MAX_UPCOMING = 3;

type Db = PrismaService | Prisma.TransactionClient;

/** An appointment as its client sees it: with the link to the ticket, once taken. */
export interface MyAppointment extends AppointmentRow {
  ticketToken: string | null;
}

export interface MyAppointments {
  appointments: MyAppointment[];
  maxUpcoming: number;
  canBook: boolean;
}

export interface Slots {
  slots: BookingWindow[];
  /** Why the day cannot be booked at all; null on a day that can, even when it is full. */
  closed: string | null;
}

function toMine(appointment: Prisma.AppointmentGetPayload<{ include: typeof WITH_TICKET }>): MyAppointment {
  return { ...toRow(appointment), ticketToken: appointment.ticket?.publicToken ?? null };
}

const closedDay = ({ opensAt, closesAt, daysAhead }: BookingRule) =>
  `Programări se fac de luni până vineri, între ${opensAt} și ${closesAt}, cu cel mult ${daysAhead} de zile înainte.`;

/** D-031: the appointments clients book themselves; cancelling is in AppointmentsService, with the staff's delete. */
@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly setting: BookingSettingService,
    private readonly events: QueueEvents,
  ) {}

  /** The client's appointments from today on: a late client still needs today's code. */
  async ofClient(clientUserId: string): Promise<MyAppointments> {
    const now = new Date();
    const recent = await this.prisma.appointment.findMany({
      where: { clientUserId, windowStart: { gte: new Date(now.getTime() - 24 * 60 * 60_000) } },
      orderBy: { windowStart: 'asc' },
      include: WITH_TICKET,
    });
    return {
      appointments: recent.filter((appointment) => serviceDay(appointment.windowStart) >= serviceDay(now)).map(toMine),
      maxUpcoming: MAX_UPCOMING,
      canBook: (await this.upcoming(this.prisma, clientUserId, now)) < MAX_UPCOMING,
    };
  }

  async slots(serviceId: string, day: string): Promise<Slots> {
    const [service, rule] = await Promise.all([this.openService(this.prisma, serviceId), this.setting.get()]);
    const now = new Date();
    if (!bookingDay(day, rule, now)) return { slots: [], closed: closedDay(rule) };
    const slots = daySlots(day, service.appointmentMin, rule, now);
    return { slots: freeSlots(slots, await this.taken(this.prisma, serviceId, slots)), closed: null };
  }

  async book(clientUserId: string, serviceId: string, windowStart: Date): Promise<MyAppointment> {
    const rule = await this.setting.get();
    try {
      const booked = await this.prisma.$transaction(async (tx) => {
        // The client first, then the service: requests of one client count each other's appointments,
        // and clients of one service wait in turn, so a slot is given once.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${clientUserId}::uuid FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM services WHERE id = ${serviceId}::uuid FOR UPDATE`;
        const service = await this.openService(tx, serviceId);
        const now = new Date();
        const slot = this.slotAt(windowStart, service, rule, now);
        if ((await this.upcoming(tx, clientUserId, now)) >= MAX_UPCOMING) {
          throw new ConflictException(`Ai ${MAX_UPCOMING} programări, cel mult câte se pot face. Anulează una ca să faci alta.`);
        }
        if (freeSlots([slot], await this.taken(tx, serviceId, [slot])).length === 0) {
          throw new ConflictException(`Ora ${bucharestTime(windowStart)} tocmai a fost luată. Alege alta.`);
        }
        return tx.appointment.create({ data: { serviceId, clientUserId, ...slot }, include: WITH_TICKET });
      });
      this.events.changed();
      return toMine(booked);
    } catch (error) {
      throw isUniqueViolation(error) ? new ConflictException(CODE_TAKEN) : error;
    }
  }

  private slotAt(windowStart: Date, service: Service, rule: BookingRule, now: Date): BookingWindow {
    const day = serviceDay(windowStart);
    if (!bookingDay(day, rule, now)) throw new BadRequestException(closedDay(rule));
    const slot = daySlots(day, service.appointmentMin, rule, now).find((each) => each.windowStart.getTime() === windowStart.getTime());
    if (!slot) throw new BadRequestException('Alege una dintre orele libere.');
    return slot;
  }

  private async openService(db: Db, id: string): Promise<Service> {
    const service = await db.service.findUnique({ where: { id } });
    if (!service?.active) throw new BadRequestException('Serviciul ales nu este disponibil.');
    return service;
  }

  /** The appointments of a service, booked by anyone, that touch the time the slots cover. */
  private taken(db: Db, serviceId: string, slots: BookingWindow[]): Promise<BookingWindow[]> {
    if (slots.length === 0) return Promise.resolve([]);
    return db.appointment.findMany({
      where: { serviceId, windowStart: { lt: slots[slots.length - 1].windowEnd }, windowEnd: { gt: slots[0].windowStart } },
      select: { windowStart: true, windowEnd: true },
    });
  }

  /** Not over yet, and its ticket not taken. */
  private upcoming(db: Db, clientUserId: string, now: Date): Promise<number> {
    return db.appointment.count({ where: { clientUserId, windowEnd: { gt: now }, ticket: null } });
  }
}
