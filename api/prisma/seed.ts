import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import { requireEnv } from '../src/env';
import { PrismaClient } from '../src/generated/prisma/client';
import { seedAccounts, seedPasswordsFromEnv } from '../src/users/seed-accounts';

config({ path: join(__dirname, '../../.env'), quiet: true });

async function main(): Promise<void> {
  const passwords = seedPasswordsFromEnv();
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireEnv('DATABASE_URL') }) });
  try {
    await seedAccounts(prisma, passwords);
    console.log('Seeded 4 test accounts, one per role.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
