import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { AppointmentDto, AppointmentsQueryDto } from './appointments.dto';
import { AppointmentRow, AppointmentsService } from './appointments.service';

const ID_PIPE = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Id-ul nu este valid.') });

/** D-028: any staff role books appointments; no counter is needed. */
@Controller('appointments')
@UseGuards(SessionGuard)
@Roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  list(@Query() query: AppointmentsQueryDto): Promise<AppointmentRow[]> {
    return this.appointments.ofDay(query.day);
  }

  @Post()
  book(@Body() body: AppointmentDto): Promise<AppointmentRow> {
    return this.appointments.book(body.serviceId, new Date(body.windowStart), new Date(body.windowEnd));
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ID_PIPE) id: string): Promise<void> {
    return this.appointments.remove(id);
  }
}
