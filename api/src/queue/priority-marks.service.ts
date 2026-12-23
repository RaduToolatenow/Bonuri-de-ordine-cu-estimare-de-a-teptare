import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { QueueEvents } from './queue-events';
import { dayColumn } from './tickets.service';

/** What a ticket's marks are after a change. */
export interface PriorityMark {
  code: string;
  urgent: boolean;
  priorityCategoryId: string | null;
}

/** D-026: staff mark a waiting ticket of today urgent or set its priority category. */
@Injectable()
export class PriorityMarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: QueueEvents,
  ) {}

  activeCategories() {
    return this.prisma.priorityCategory.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  async mark(rawCode: string, urgent: boolean, priorityCategoryId: string | null, actorUserId: string): Promise<PriorityMark> {
    const code = rawCode.toUpperCase();
    if (priorityCategoryId && !(await this.prisma.priorityCategory.count({ where: { id: priorityCategoryId, active: true } }))) {
      throw new BadRequestException('Categoria aleasă nu este disponibilă.');
    }
    await this.prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { issuingService: { letter: code[0] }, number: Number(code.slice(1)), serviceDay: dayColumn(new Date()) },
      });
      if (!ticket) {
        throw new NotFoundException(`Bonul ${code} nu există azi.`);
      }
      // Guarded by the status: a ticket called meanwhile is not changed.
      const changed = await tx.ticket.updateMany({ where: { id: ticket.id, status: 'WAITING' }, data: { urgent, priorityCategoryId } });
      if (changed.count === 0) {
        throw new ConflictException(`Bonul ${code} nu mai este în așteptare.`);
      }
      await tx.ticketEvent.create({ data: { ticketId: ticket.id, kind: 'PRIORITY_SET', serviceId: ticket.serviceId, actorUserId } });
    });
    this.events.changed();
    return { code, urgent, priorityCategoryId };
  }
}
