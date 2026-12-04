import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client';
import { ALL_TABLES } from './helpers';

/** Empties the test database after the run, so a later migration never meets leftover rows. */
export default async function globalTeardown(): Promise<void> {
  config({ path: join(__dirname, '../../.env'), quiet: true });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.TEST_DATABASE_URL! }) });
  try {
    await prisma.$executeRawUnsafe(`TRUNCATE ${ALL_TABLES} CASCADE`);
  } finally {
    await prisma.$disconnect();
  }
}
