import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface TicketRateLimit {
  max: number;
  windowMinutes: number;
}

const SETTING_KEY = 'ticketRateLimit';
// D-012: the approved default until the admin changes it.
const DEFAULT_LIMIT: TicketRateLimit = { max: 30, windowMinutes: 10 };

/** D-012: how many tickets one IP may take in a window, and the check itself. */
@Injectable()
export class TicketLimitService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<TicketRateLimit> {
    const row = await this.prisma.setting.findUnique({ where: { key: SETTING_KEY } });
    return row ? (row.value as unknown as TicketRateLimit) : DEFAULT_LIMIT;
  }

  async set(limit: TicketRateLimit): Promise<TicketRateLimit> {
    if (!Number.isInteger(limit.max) || !Number.isInteger(limit.windowMinutes)) {
      throw new BadRequestException('Limita trebuie să fie un număr întreg.');
    }
    const value = { max: limit.max, windowMinutes: limit.windowMinutes };
    await this.prisma.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
    return value;
  }

  /** Counts this request, or refuses it with 429 when the IP is over the limit. */
  async take(ip: string): Promise<void> {
    const { max, windowMinutes } = await this.get();
    const since = new Date(Date.now() - windowMinutes * 60_000);
    // D-023: count and record in one step, so requests from one IP arriving at once cannot all pass.
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`ticket-ip:${ip}`}, 0))`;
      await tx.ticketRequest.deleteMany({ where: { createdAt: { lt: since } } });
      const recent = await tx.ticketRequest.count({ where: { ip, createdAt: { gte: since } } });
      if (recent >= max) {
        throw new HttpException(
          { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Prea multe bonuri luate de aici. Mai încearcă peste ${windowMinutes} min.`, error: 'Too Many Requests' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await tx.ticketRequest.create({ data: { ip } });
    });
  }
}
