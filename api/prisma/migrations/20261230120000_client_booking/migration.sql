-- D-031: how long an online appointment lasts, per service; the admin sets it.
ALTER TABLE "services" ADD COLUMN "appointment_min" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "services" ADD CONSTRAINT "services_appointment_min_range" CHECK ("appointment_min" BETWEEN 15 AND 30);

-- D-031: the client who booked online; null when staff booked.
ALTER TABLE "appointments" ADD COLUMN "client_user_id" UUID;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_client_user_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "appointments_client_user_id_window_start_idx" ON "appointments"("client_user_id", "window_start");

-- D-032: sign-ups per IP, for the limit; rows older than the window are pruned.
CREATE TABLE "signup_attempts" (
    "id" BIGSERIAL NOT NULL,
    "ip" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signup_attempts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "signup_attempts_ip_created_at_idx" ON "signup_attempts"("ip", "created_at");
