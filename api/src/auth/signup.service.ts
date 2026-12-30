import { ConflictException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../prisma/db-errors';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_USER_SELECT, PublicUser } from '../users/public-user';
import { hashPassword } from './password';
import { RegisterDto } from './register.dto';

// D-032: refused sign-ups count too, so used emails cannot be tried without end.
const WINDOW_MS = 60 * 60_000;
const MAX_PER_IP = 10;

/** D-032: clients create their own accounts; staff accounts come only from the seed. */
@Injectable()
export class SignupService {
  constructor(private readonly prisma: PrismaService) {}

  async register({ email, password, fullName }: RegisterDto, ip: string): Promise<PublicUser> {
    await this.recordUnlessBlocked(ip);
    const passwordHash = await hashPassword(password);
    try {
      return await this.prisma.user.create({ data: { email, passwordHash, fullName, role: 'CLIENT' }, select: PUBLIC_USER_SELECT });
    } catch (error) {
      throw isUniqueViolation(error) ? new ConflictException('Există deja un cont cu acest email. Intră în cont.') : error;
    }
  }

  /** D-023: counted and recorded in one step, before the slow hash. */
  private async recordUnlessBlocked(ip: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`signup-ip:${ip}`}, 0))`;
      const now = Date.now();
      await tx.signupAttempt.deleteMany({ where: { createdAt: { lt: new Date(now - WINDOW_MS) } } });
      const { _count, _min } = await tx.signupAttempt.aggregate({ where: { ip }, _count: true, _min: { createdAt: true } });
      if (_count >= MAX_PER_IP && _min.createdAt) {
        const minutes = Math.max(1, Math.ceil((_min.createdAt.getTime() + WINDOW_MS - now) / 60_000));
        throw new HttpException(
          { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Prea multe conturi create de aici. Mai încearcă peste ${minutes} min.`, error: 'Too Many Requests' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await tx.signupAttempt.create({ data: { ip, createdAt: new Date(now) } });
    });
  }
}
