import { Controller, Get, UseGuards } from '@nestjs/common';
import { Roles, SessionGuard } from '../auth/session.guard';
import { Role } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';

/** Staff read the counters to pick theirs (D-013) and to see what each serves. */
@Controller('counters')
export class CountersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @UseGuards(SessionGuard)
  @Roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)
  async list() {
    const counters = await this.prisma.counter.findMany({ include: { services: true }, orderBy: { name: 'asc' } });
    return counters.map(({ services, ...counter }) => ({ ...counter, serviceIds: services.map((link) => link.serviceId) }));
  }
}
