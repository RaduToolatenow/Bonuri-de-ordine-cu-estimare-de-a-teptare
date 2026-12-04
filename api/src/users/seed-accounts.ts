import { hashPassword } from '../auth/password';
import { requireEnv } from '../env';
import { PrismaClient } from '../generated/prisma/client';
import { Role } from '../generated/prisma/enums';

export interface SeedPasswords {
  admin: string;
  supervisor: string;
  operator: string;
  client: string;
}

/** The test accounts' passwords; each comes from the environment, never from the code. */
export function seedPasswordsFromEnv(env: NodeJS.ProcessEnv = process.env): SeedPasswords {
  return {
    admin: requireEnv('SEED_ADMIN_PASSWORD', env),
    supervisor: requireEnv('SEED_SUPERVISOR_PASSWORD', env),
    operator: requireEnv('SEED_OPERATOR_PASSWORD', env),
    client: requireEnv('SEED_CLIENT_PASSWORD', env),
  };
}

/** Creates or updates one test account per role (D-005). Safe to run more than once. */
export async function seedAccounts(prisma: PrismaClient, passwords: SeedPasswords): Promise<void> {
  const accounts = [
    { email: 'admin@bonuri.test', fullName: 'Cont test admin', role: Role.ADMIN, password: passwords.admin },
    { email: 'supervizor@bonuri.test', fullName: 'Cont test supervizor', role: Role.SUPERVISOR, password: passwords.supervisor },
    { email: 'operator@bonuri.test', fullName: 'Cont test operator', role: Role.OPERATOR, password: passwords.operator },
    { email: 'client@bonuri.test', fullName: 'Cont test client', role: Role.CLIENT, password: passwords.client },
  ];

  for (const { password, ...account } of accounts) {
    const passwordHash = await hashPassword(password);
    await prisma.user.upsert({
      where: { email: account.email },
      create: { ...account, passwordHash },
      update: { ...account, passwordHash },
    });
  }
}
