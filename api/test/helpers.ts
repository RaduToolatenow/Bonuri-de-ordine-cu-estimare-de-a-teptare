import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { config } from 'dotenv';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/auth/password';
import { configureApp } from '../src/configure-app';
import { Role } from '../src/generated/prisma/enums';
import { PrismaService } from '../src/prisma/prisma.service';

/** Every table, for TRUNCATE: the append-only trigger on ticket_events allows it (D-009). */
export const ALL_TABLES =
  'users, login_failures, session, services, counters, counter_services, counter_breaks, priority_categories, appointments, tickets, ticket_events, settings, ticket_requests';

export const TEST_PASSWORD = 'o-parola-de-test-lunga';

export function useTestDatabase(): void {
  config({ path: join(__dirname, '../../.env'), quiet: true });
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.SESSION_SECRET = 'secret-used-only-by-tests';
}

export async function createTestApp() {
  useTestDatabase();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false });
  const sessionStore = configureApp(app);
  await app.init();
  const prisma = app.get(PrismaService);

  return {
    app,
    prisma,
    close: async () => {
      await app.close();
      await sessionStore.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export async function clearDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE ${ALL_TABLES} CASCADE`);
}

export async function createUser(prisma: PrismaService, email: string, role: Role, password = TEST_PASSWORD) {
  return prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), fullName: `Test ${role}`, role },
  });
}

/** Creates a user with TEST_PASSWORD and returns a supertest agent signed in as them. */
export async function signedIn(ctx: TestApp, email: string, role: Role) {
  const user = await createUser(ctx.prisma, email, role);
  const agent = request.agent(ctx.app.getHttpServer());
  await agent.post('/api/auth/login').send({ email, password: TEST_PASSWORD }).expect(200);
  return { user, agent };
}
