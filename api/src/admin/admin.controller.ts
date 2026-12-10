import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { isCheckViolation, isUniqueViolation } from '../prisma/db-errors';
import { PrismaService } from '../prisma/prisma.service';
import { AbsentAfterCalls, AbsentSettingService } from '../queue/absent-setting';
import { EstimateRule, EstimateSettingService } from '../queue/estimate-setting';
import { KioskReset, KioskSettingService } from '../queue/kiosk-setting';
import { QueueEvents } from '../queue/queue-events';
import { TicketLimitService, TicketRateLimit } from '../queue/ticket-limit';
import {
  AbsentAfterCallsDto,
  BreakDto,
  BreaksQueryDto,
  CounterDto,
  CounterServicesDto,
  CreateServiceDto,
  EstimateRuleDto,
  KioskResetDto,
  TicketRateLimitDto,
  UpdateCounterDto,
  UpdateServiceDto,
} from './admin.dto';

/** A path id that is not a UUID answers 400 in Romanian (C-001). */
const ID_PIPE = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Id-ul nu este valid.') });

/** R-01: the configuration. Only ADMIN writes it; the routes are thin over Prisma. */
@Controller('admin')
@UseGuards(SessionGuard)
@Roles(Role.ADMIN)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ticketLimit: TicketLimitService,
    private readonly absentSetting: AbsentSettingService,
    private readonly kioskSetting: KioskSettingService,
    private readonly estimateSetting: EstimateSettingService,
    private readonly events: QueueEvents,
  ) {}

  @Get('services')
  services() {
    return this.prisma.service.findMany({ orderBy: { letter: 'asc' } });
  }

  @Post('services')
  async createService(@Body() body: CreateServiceDto) {
    try {
      return this.announce(await this.prisma.service.create({ data: body }));
    } catch (error) {
      throw isUniqueViolation(error) ? new ConflictException(`Litera ${body.letter} este deja folosită.`) : error;
    }
  }

  @Patch('services/:id')
  async updateService(@Param('id', ID_PIPE) id: string, @Body() body: UpdateServiceDto) {
    await this.mustExist('service', id);
    return this.announce(await this.prisma.service.update({ where: { id }, data: body }));
  }

  @Post('counters')
  async createCounter(@Body() body: CounterDto) {
    try {
      return this.announce(await this.prisma.counter.create({ data: body }));
    } catch (error) {
      throw isUniqueViolation(error) ? new ConflictException(`Ghișeul ${body.name} există deja.`) : error;
    }
  }

  @Patch('counters/:id')
  async updateCounter(@Param('id', ID_PIPE) id: string, @Body() body: UpdateCounterDto) {
    await this.mustExist('counter', id);
    try {
      return this.announce(await this.prisma.counter.update({ where: { id }, data: body }));
    } catch (error) {
      throw isUniqueViolation(error) ? new ConflictException(`Ghișeul ${body.name} există deja.`) : error;
    }
  }

  @Put('counters/:id/services')
  async setCounterServices(@Param('id', ID_PIPE) id: string, @Body() body: CounterServicesDto) {
    await this.mustExist('counter', id);
    const known = await this.prisma.service.count({ where: { id: { in: body.serviceIds } } });
    if (known !== body.serviceIds.length) {
      throw new BadRequestException('Unul dintre servicii nu există.');
    }
    await this.prisma.$transaction([
      this.prisma.counterService.deleteMany({ where: { counterId: id } }),
      this.prisma.counterService.createMany({ data: body.serviceIds.map((serviceId) => ({ counterId: id, serviceId })) }),
    ]);
    return this.announce({ counterId: id, serviceIds: body.serviceIds });
  }

  @Get('counters/:id/breaks')
  async breaks(@Param('id', ID_PIPE) id: string, @Query() query: BreaksQueryDto) {
    await this.mustExist('counter', id);
    return this.prisma.counterBreak.findMany({
      where: { counterId: id, endsAt: { gte: new Date(query.from) } },
      select: { id: true, startsAt: true, endsAt: true },
      orderBy: { startsAt: 'asc' },
    });
  }

  @Post('counters/:id/breaks')
  async addBreak(@Param('id', ID_PIPE) id: string, @Body() body: BreakDto) {
    await this.mustExist('counter', id);
    try {
      return await this.prisma.counterBreak.create({
        data: { counterId: id, startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt) },
      });
    } catch (error) {
      // counter_breaks_ends_after_start holds the rule; the answer only names it.
      throw isCheckViolation(error) ? new BadRequestException('Pauza trebuie să se termine după ce începe.') : error;
    }
  }

  @Delete('counters/:id/breaks/:breakId')
  @HttpCode(204)
  async removeBreak(@Param('id', ID_PIPE) id: string, @Param('breakId', ID_PIPE) breakId: string): Promise<void> {
    const removed = await this.prisma.counterBreak.deleteMany({ where: { id: breakId, counterId: id } });
    if (removed.count === 0) {
      throw new NotFoundException('Pauza nu există.');
    }
  }

  @Get('settings/ticket-rate-limit')
  getTicketRateLimit(): Promise<TicketRateLimit> {
    return this.ticketLimit.get();
  }

  @Put('settings/ticket-rate-limit')
  setTicketRateLimit(@Body() body: TicketRateLimitDto): Promise<TicketRateLimit> {
    return this.ticketLimit.set(body);
  }

  @Get('settings/absent-after-calls')
  getAbsentAfterCalls(): Promise<AbsentAfterCalls> {
    return this.absentSetting.get();
  }

  @Put('settings/absent-after-calls')
  setAbsentAfterCalls(@Body() body: AbsentAfterCallsDto): Promise<AbsentAfterCalls> {
    return this.absentSetting.set(body);
  }

  @Get('settings/kiosk-reset')
  getKioskReset(): Promise<KioskReset> {
    return this.kioskSetting.get();
  }

  @Put('settings/kiosk-reset')
  setKioskReset(@Body() body: KioskResetDto): Promise<KioskReset> {
    return this.kioskSetting.set(body);
  }

  @Get('settings/estimate')
  getEstimateRule(): Promise<EstimateRule> {
    return this.estimateSetting.get();
  }

  @Put('settings/estimate')
  setEstimateRule(@Body() body: EstimateRuleDto): Promise<EstimateRule> {
    if (body.lowPercentile >= body.highPercentile) {
      throw new BadRequestException('Percentila de jos trebuie să fie mai mică decât cea de sus.');
    }
    return this.estimateSetting.set(body);
  }

  /** D-017: open screens reload after a change to services or counters. */
  private announce<T>(saved: T): T {
    this.events.changed();
    return saved;
  }

  private async mustExist(kind: 'service' | 'counter', id: string): Promise<void> {
    const found =
      kind === 'service'
        ? await this.prisma.service.count({ where: { id } })
        : await this.prisma.counter.count({ where: { id } });
    if (!found) {
      throw new NotFoundException(kind === 'service' ? 'Serviciul nu există.' : 'Ghișeul nu există.');
    }
  }
}
