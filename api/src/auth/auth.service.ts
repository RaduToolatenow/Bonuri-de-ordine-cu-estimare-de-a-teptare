import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PublicUser } from '../users/public-user';
import { hashForUnknownUser, verifyPassword } from './password';

const BAD_CREDENTIALS = 'Email sau parolă greșite.';

// D-022: failures in the window block login until the window has passed since the latest failure.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_EMAIL_AND_IP = 5;
const MAX_FAILURES_PER_IP = 50;
const MAX_FAILURES_PER_EMAIL = 20;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async validateCredentials(email: string, password: string, ip: string): Promise<PublicUser> {
    // D-023: the attempt counts as a failure before the password is checked, so attempts arriving at once cannot all pass.
    await this.recordAttemptUnlessBlocked(email, ip);

    const user = await this.prisma.user.findUnique({ where: { email } });
    // An unknown email is checked against a fixed hash, so it takes as long as a wrong password.
    const valid = await verifyPassword(user?.passwordHash ?? (await hashForUnknownUser()), password);
    if (!user || !valid) {
      throw new UnauthorizedException(BAD_CREDENTIALS);
    }

    await this.prisma.loginFailure.deleteMany({ where: { email, ip } });
    return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
  }

  /** Refuses with 429 when a limit is reached, otherwise records the attempt as a failure. */
  private async recordAttemptUnlessBlocked(email: string, ip: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Always the IP first, then the email, so two logins never wait on each other's lock.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`login-ip:${ip}`}, 0))`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`login-email:${email}`}, 0))`;
      // Failures older than the window no longer count, so they are removed here.
      await tx.loginFailure.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - WINDOW_MS) } } });
      // Checked before the user is looked up, so a block looks the same for every email.
      await this.refuseIfBlocked(tx, email, ip);
      await tx.loginFailure.create({ data: { email, ip } });
    });
  }

  private async refuseIfBlocked(tx: Prisma.TransactionClient, email: string, ip: string): Promise<void> {
    const recent = (where: Prisma.LoginFailureWhereInput) =>
      tx.loginFailure.aggregate({ where: { ...where, createdAt: { gt: new Date(Date.now() - WINDOW_MS) } }, _count: true, _max: { createdAt: true } });
    const [forPair, forIp, forEmail] = await Promise.all([recent({ email, ip }), recent({ ip }), recent({ email })]);

    const latestBlocking = [
      forPair._count >= MAX_FAILURES_PER_EMAIL_AND_IP ? forPair._max.createdAt : null,
      forIp._count >= MAX_FAILURES_PER_IP ? forIp._max.createdAt : null,
      forEmail._count >= MAX_FAILURES_PER_EMAIL ? forEmail._max.createdAt : null,
    ].filter((date): date is Date => date !== null);
    if (latestBlocking.length === 0) {
      return;
    }

    const latest = Math.max(...latestBlocking.map((date) => date.getTime()));
    const minutes = Math.max(1, Math.ceil((latest + WINDOW_MS - Date.now()) / 60_000));
    throw new HttpException(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Prea multe încercări. Mai încearcă peste ${minutes} min.`, error: 'Too Many Requests' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
