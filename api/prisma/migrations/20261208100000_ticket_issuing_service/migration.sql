-- D-016: a transferred ticket keeps its number and letter, which belong to the issuing service.
ALTER TABLE "tickets" ADD COLUMN "issuing_service_id" UUID;
UPDATE "tickets" SET "issuing_service_id" = "service_id";
ALTER TABLE "tickets" ALTER COLUMN "issuing_service_id" SET NOT NULL;

-- The number is unique per issuing service and day, no longer per current service.
DROP INDEX "tickets_service_id_service_day_number_key";
CREATE UNIQUE INDEX "tickets_issuing_service_id_service_day_number_key" ON "tickets"("issuing_service_id", "service_day", "number");

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_issuing_service_id_fkey" FOREIGN KEY ("issuing_service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
