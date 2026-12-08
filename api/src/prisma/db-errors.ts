// Rules the database holds (AGENTS.md: one rule, one place) turn into 4xx answers here.

/** A unique constraint refused the row (Prisma P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

/** A CHECK constraint refused the row (PostgreSQL 23514), however Prisma wraps it. */
export function isCheckViolation(error: unknown): boolean {
  const text = JSON.stringify(error, Object.getOwnPropertyNames(error ?? {}));
  return text.includes('23514') || /violates check constraint/i.test(text);
}
