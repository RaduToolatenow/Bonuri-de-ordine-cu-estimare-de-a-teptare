-- D-028: the code a client types to take the ticket of an appointment. The database makes it:
-- the first 6 hex digits of a random UUID, so it never holds the letters O or I.
ALTER TABLE "appointments" ADD COLUMN "code" VARCHAR(6) NOT NULL DEFAULT upper(substr((gen_random_uuid())::text, 1, 6));

CREATE UNIQUE INDEX "appointments_code_key" ON "appointments"("code");
