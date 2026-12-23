import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { PickCounterDto, PriorityMarkDto, TicketCodeDto, TransferDto } from './console.dto';
import { ConsoleOverview, ConsoleService, ConsoleTicket } from './console.service';
import { sessionCounter } from './counter-session';
import { ConsoleAction } from './domain/console-actions';
import { PriorityMark, PriorityMarksService } from './priority-marks.service';

/** R-05: the counter console; staff act only on the session's counter (D-013). */
@Controller('console')
@UseGuards(SessionGuard)
@Roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)
export class ConsoleController {
  constructor(
    private readonly console: ConsoleService,
    private readonly prisma: PrismaService,
    private readonly marks: PriorityMarksService,
  ) {}

  @Put('counter')
  async pickCounter(@Body() body: PickCounterDto, @Req() request: AuthenticatedRequest) {
    const counter = await this.console.pickCounter(body.counterId);
    request.session.counterId = counter.id;
    return counter;
  }

  @Get()
  async overview(@Req() request: AuthenticatedRequest): Promise<ConsoleOverview> {
    return this.console.overview(await this.counter(request));
  }

  @Post('call')
  @HttpCode(200)
  async call(@Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.console.call(await this.counter(request), request.user.id);
  }

  @Post('recall')
  @HttpCode(200)
  recall(@Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.act(request, 'recall');
  }

  @Post('start')
  @HttpCode(200)
  start(@Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.act(request, 'start');
  }

  @Post('finish')
  @HttpCode(200)
  finish(@Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.act(request, 'finish');
  }

  @Post('absent')
  @HttpCode(200)
  absent(@Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.act(request, 'absent');
  }

  @Post('transfer')
  @HttpCode(200)
  transfer(@Body() body: TransferDto, @Req() request: AuthenticatedRequest): Promise<ConsoleTicket> {
    return this.act(request, 'transfer', body.serviceId);
  }

  /** D-026: the categories staff can give a ticket. */
  @Get('priority-categories')
  priorityCategories() {
    return this.marks.activeCategories();
  }

  /** D-026: needs no counter; a supervisor can mark from anywhere. */
  @Put('tickets/:code/priority')
  markPriority(@Param() params: TicketCodeDto, @Body() body: PriorityMarkDto, @Req() request: AuthenticatedRequest): Promise<PriorityMark> {
    return this.marks.mark(params.code, body.urgent, body.priorityCategoryId ?? null, request.user.id);
  }

  private counter(request: AuthenticatedRequest) {
    return sessionCounter(this.prisma, request.session.counterId);
  }

  private async act(request: AuthenticatedRequest, action: ConsoleAction, transferTo?: string): Promise<ConsoleTicket> {
    return this.console.act(await this.counter(request), request.user.id, action, transferTo);
  }
}
