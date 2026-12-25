import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { ReportQueryDto } from './reports.dto';
import { Report, ReportsService } from './reports.service';

/** D-029: reports are for a supervisor and an admin, not for operators. */
@Controller('reports')
@UseGuards(SessionGuard)
@Roles(Role.SUPERVISOR, Role.ADMIN)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  report(@Query() query: ReportQueryDto): Promise<Report> {
    return this.reports.ofPeriod(query.from, query.to);
  }
}
