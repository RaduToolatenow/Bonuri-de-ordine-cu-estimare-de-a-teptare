import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest, Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { AppointmentsService } from './appointments.service';
import { BookingDto, SlotsQueryDto } from './booking.dto';
import { BookingService, MyAppointment, MyAppointments, Slots } from './booking.service';

const ID_PIPE = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Id-ul nu este valid.') });

/** D-031: a signed-in client books, sees and cancels their own appointments. */
@Controller('my-appointments')
@UseGuards(SessionGuard)
@Roles(Role.CLIENT)
export class BookingController {
  constructor(
    private readonly booking: BookingService,
    private readonly appointments: AppointmentsService,
  ) {}

  @Get()
  list(@Req() request: AuthenticatedRequest): Promise<MyAppointments> {
    return this.booking.ofClient(request.user.id);
  }

  @Get('slots')
  slots(@Query() query: SlotsQueryDto): Promise<Slots> {
    return this.booking.slots(query.serviceId, query.day);
  }

  @Post()
  book(@Body() body: BookingDto, @Req() request: AuthenticatedRequest): Promise<MyAppointment> {
    return this.booking.book(request.user.id, body.serviceId, new Date(body.windowStart));
  }

  @Delete(':id')
  @HttpCode(204)
  cancel(@Param('id', ID_PIPE) id: string, @Req() request: AuthenticatedRequest): Promise<void> {
    return this.appointments.cancel(id, request.user.id);
  }
}
