import { ConflictException } from '@nestjs/common';
import 'express-session';
import { PrismaService } from '../prisma/prisma.service';

declare module 'express-session' {
  interface SessionData {
    // D-013: the counter the operator picked for this session.
    counterId: string;
  }
}

export interface SessionCounter {
  id: string;
  name: string;
  serviceIds: string[];
}

/** The session's counter, read on every request so a counter the admin closes stops at once. */
export async function sessionCounter(prisma: PrismaService, counterId: string | undefined): Promise<SessionCounter> {
  const counter = counterId ? await prisma.counter.findUnique({ where: { id: counterId }, include: { services: true } }) : null;
  if (!counter?.active) {
    throw new ConflictException('Alege ghișeul.');
  }
  return { id: counter.id, name: counter.name, serviceIds: counter.services.map((link) => link.serviceId) };
}
