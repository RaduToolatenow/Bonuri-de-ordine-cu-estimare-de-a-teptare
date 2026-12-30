import { Module } from '@nestjs/common';
import { AbsentSettingService } from './absent-setting';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingSettingService } from './booking-setting';
import { CallStateService } from './call-state';
import { ConsoleController } from './console.controller';
import { ConsoleService } from './console.service';
import { DisplayController } from './display.controller';
import { DisplayService } from './display.service';
import { EstimateSettingService } from './estimate-setting';
import { EstimateService } from './estimate.service';
import { KioskSettingService } from './kiosk-setting';
import { NotifySettingService } from './notify-setting';
import { PriorityMarksService } from './priority-marks.service';
import { PrioritySettingsService } from './priority-settings';
import { PushNotifier } from './push-notifier.service';
import { PushSender } from './push-sender';
import { QueueEvents } from './queue-events';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { StreamConnections } from './stream-connections';
import { StreamController } from './stream.controller';
import { TicketLimitService } from './ticket-limit';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController, ConsoleController, DisplayController, StreamController, AppointmentsController, BookingController, ReportsController],
  providers: [TicketsService, TicketLimitService, ConsoleService, AbsentSettingService, KioskSettingService, EstimateSettingService, EstimateService, DisplayService, QueueEvents, StreamConnections, PrioritySettingsService, CallStateService, PriorityMarksService, PushSender, PushNotifier, NotifySettingService, AppointmentsService, BookingService, BookingSettingService, ReportsService],
  exports: [TicketLimitService, AbsentSettingService, KioskSettingService, EstimateSettingService, PrioritySettingsService, NotifySettingService, BookingSettingService, QueueEvents],
})
export class QueueModule {}
