-- CreateTable
CREATE TABLE "ticket_requests" (
    "id" BIGSERIAL NOT NULL,
    "ip" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_requests_ip_created_at_idx" ON "ticket_requests"("ip", "created_at");
