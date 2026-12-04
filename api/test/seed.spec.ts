import { verifyPassword } from '../src/auth/password';
import { seedAccounts, seedPasswordsFromEnv } from '../src/users/seed-accounts';
import { clearDatabase, createTestApp, TestApp } from './helpers';

describe('seeded test accounts', () => {
  let ctx: TestApp;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.close();
  });

  const passwords = {
    admin: 'parola-admin-test',
    supervisor: 'parola-supervizor-test',
    operator: 'parola-operator-test',
    client: 'parola-client-test',
  };

  it('creates one account per role, with argon2id hashes, and can run twice', async () => {
    await seedAccounts(ctx.prisma, passwords);
    await seedAccounts(ctx.prisma, passwords);

    const users = await ctx.prisma.user.findMany({ orderBy: { role: 'asc' } });
    expect(users.map((user) => user.role)).toEqual(['CLIENT', 'OPERATOR', 'SUPERVISOR', 'ADMIN']);
    for (const user of users) {
      expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
    }
    const operator = users.find((user) => user.role === 'OPERATOR')!;
    expect(await verifyPassword(operator.passwordHash, passwords.operator)).toBe(true);
  });

  it('refuses to seed when a password variable is missing', () => {
    expect(() => seedPasswordsFromEnv({ SEED_ADMIN_PASSWORD: 'x' })).toThrow(/SEED_SUPERVISOR_PASSWORD/);
  });
});
