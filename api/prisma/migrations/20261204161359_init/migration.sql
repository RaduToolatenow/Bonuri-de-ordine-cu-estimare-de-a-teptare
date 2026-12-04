-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENT', 'OPERATOR', 'SUPERVISOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('WAITING', 'CALLED', 'SERVING', 'DONE', 'ABSENT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TicketEventKind" AS ENUM ('CREATED', 'CALLED', 'RECALLED', 'ABSENT', 'REACTIVATED', 'TRANSFERRED', 'STARTED', 'FINISHED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_failures" (
    "id" BIGSERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_failures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "sid" VARCHAR NOT NULL,
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "letter" VARCHAR(1) NOT NULL,
    "name" TEXT NOT NULL,
    "initial_duration_sec" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counters" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counter_services" (
    "counter_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,

    CONSTRAINT "counter_services_pkey" PRIMARY KEY ("counter_id","service_id")
);

-- CreateTable
CREATE TABLE "counter_breaks" (
    "id" UUID NOT NULL,
    "counter_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "counter_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "priority_categories" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "priority_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "window_end" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "service_day" DATE NOT NULL,
    "number" INTEGER NOT NULL,
    "public_token" UUID NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'WAITING',
    "priority_category_id" UUID,
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "appointment_id" UUID,
    "counter_id" UUID,
    "client_user_id" UUID,
    "call_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "called_at" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_events" (
    "id" BIGSERIAL NOT NULL,
    "ticket_id" UUID NOT NULL,
    "kind" "TicketEventKind" NOT NULL,
    "counter_id" UUID,
    "service_id" UUID,
    "actor_user_id" UUID,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "login_failures_email_ip_created_at_idx" ON "login_failures"("email", "ip", "created_at");

-- CreateIndex
CREATE INDEX "login_failures_ip_created_at_idx" ON "login_failures"("ip", "created_at");

-- CreateIndex
CREATE INDEX "IDX_session_expire" ON "session"("expire");

-- CreateIndex
CREATE UNIQUE INDEX "services_letter_key" ON "services"("letter");

-- CreateIndex
CREATE UNIQUE INDEX "counters_name_key" ON "counters"("name");

-- CreateIndex
CREATE INDEX "counter_services_service_id_idx" ON "counter_services"("service_id");

-- CreateIndex
CREATE INDEX "counter_breaks_counter_id_starts_at_idx" ON "counter_breaks"("counter_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "priority_categories_name_key" ON "priority_categories"("name");

-- CreateIndex
CREATE INDEX "appointments_service_id_window_start_idx" ON "appointments"("service_id", "window_start");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_public_token_key" ON "tickets"("public_token");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_appointment_id_key" ON "tickets"("appointment_id");

-- CreateIndex
CREATE INDEX "tickets_status_service_id_created_at_idx" ON "tickets"("status", "service_id", "created_at");

-- CreateIndex
CREATE INDEX "tickets_priority_category_id_idx" ON "tickets"("priority_category_id");

-- CreateIndex
CREATE INDEX "tickets_counter_id_idx" ON "tickets"("counter_id");

-- CreateIndex
CREATE INDEX "tickets_client_user_id_idx" ON "tickets"("client_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_service_id_service_day_number_key" ON "tickets"("service_id", "service_day", "number");

-- CreateIndex
CREATE INDEX "ticket_events_ticket_id_at_idx" ON "ticket_events"("ticket_id", "at");

-- CreateIndex
CREATE INDEX "ticket_events_counter_id_at_idx" ON "ticket_events"("counter_id", "at");

-- CreateIndex
CREATE INDEX "ticket_events_service_id_at_idx" ON "ticket_events"("service_id", "at");

-- CreateIndex
CREATE INDEX "ticket_events_actor_user_id_idx" ON "ticket_events"("actor_user_id");

-- AddForeignKey
ALTER TABLE "counter_services" ADD CONSTRAINT "counter_services_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "counters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_services" ADD CONSTRAINT "counter_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_breaks" ADD CONSTRAINT "counter_breaks_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "counters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_priority_category_id_fkey" FOREIGN KEY ("priority_category_id") REFERENCES "priority_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "counters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_client_user_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "counters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules the database holds, so no route or script can bypass them (AGENTS.md: one rule, one place).
ALTER TABLE "services" ADD CONSTRAINT "services_initial_duration_positive" CHECK ("initial_duration_sec" > 0);
ALTER TABLE "services" ADD CONSTRAINT "services_letter_uppercase" CHECK ("letter" ~ '^[A-Z]$');
ALTER TABLE "counter_breaks" ADD CONSTRAINT "counter_breaks_ends_after_start" CHECK ("ends_at" > "starts_at");
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_window_ends_after_start" CHECK ("window_end" > "window_start");
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_number_positive" CHECK ("number" > 0);
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_call_count_not_negative" CHECK ("call_count" >= 0);

-- A counter serves at most one ticket at a time (T-02).
CREATE UNIQUE INDEX "tickets_one_active_per_counter" ON "tickets" ("counter_id")
  WHERE "status" IN ('CALLED', 'SERVING');

-- D-009: the ticket history is append-only. TRUNCATE (used by tests) is not a row change.
CREATE FUNCTION "ticket_events_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ticket_events is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "ticket_events_no_update_or_delete"
  BEFORE UPDATE OR DELETE ON "ticket_events"
  FOR EACH ROW EXECUTE FUNCTION "ticket_events_append_only"();
