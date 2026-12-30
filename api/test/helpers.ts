import { join } from 'node:path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModuleBuilder } from '@nestjs/testing';
import { config } from 'dotenv';
import request from 'supertest';
import { generateVAPIDKeys } from 'web-push';
import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/auth/password';
import { configureApp } from '../src/configure-app';
import { Role } from '../src/generated/prisma/enums';
import { PrismaService } from '../src/prisma/prisma.service';

/** Every table, for TRUNCATE: the append-only trigger on ticket_events allows it (D-009). */
export const ALL_TABLES =
  'users, login_failures, session, services, counters, counter_services, counter_breaks, priority_categories, appointments, tickets, ticket_events, settings, ticket_requests, push_subscriptions, signup_attempts';

export const TEST_PASSWORD = 'o-parola-de-test-lunga';

export function useTestDatabase(): void {
  config({ path: join(__dirname, '../../.env'), quiet: true });
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.SESSION_SECRET = 'secret-used-only-by-tests';
  // D-027: a key pair made for this run only.
  const keys = generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = 'https://bonuri.test';
}

/** `replace` swaps a provider that reaches outside the app, such as the push services (D-027). */
export async function createTestApp(replace: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder) {
  useTestDatabase();
  const moduleRef = await replace(Test.createTestingModule({ imports: [AppModule] })).compile();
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
  try {
    await prisma.$executeRawUnsafe(`TRUNCATE ${ALL_TABLES} CASCADE`);
  } catch (error) {
    // 40P01: the previous test's notification pass (D-027) can still be reading several tables;
    // TRUNCATE locks them all, and Postgres may pick it as the deadlock victim. Once more is enough.
    if (!String(error).includes('40P01')) throw error;
    await prisma.$executeRawUnsafe(`TRUNCATE ${ALL_TABLES} CASCADE`);
  }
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
