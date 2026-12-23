-- CreateEnum
CREATE TYPE "PriorityLane" AS ENUM ('URGENT', 'APPOINTMENT', 'CATEGORY', 'NORMAL');

-- AlterEnum
ALTER TYPE "TicketEventKind" ADD VALUE 'PRIORITY_SET';

-- AlterTable
ALTER TABLE "ticket_events" ADD COLUMN     "lane" "PriorityLane";

-- D-026: only a CALLED event says which lane the ticket was called from.
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_lane_only_on_called" CHECK ("lane" IS NULL OR "kind" = 'CALLED');
