-- Gate scan direction + explicit venue presence for same-QR re-entry.

CREATE TYPE "ScanDirection" AS ENUM ('ENTRY', 'EXIT');

ALTER TABLE "TicketScan" ADD COLUMN "direction" "ScanDirection";

-- Legacy successful scans stored direction in reason.
UPDATE "TicketScan"
SET "direction" = 'ENTRY'
WHERE "success" = true AND "reason" = 'ENTRY';

UPDATE "TicketScan"
SET "direction" = 'EXIT'
WHERE "success" = true AND "reason" = 'EXIT';

CREATE INDEX "TicketScan_ticketId_success_direction_scannedAt_idx"
  ON "TicketScan"("ticketId", "success", "direction", "scannedAt");

ALTER TABLE "Ticket" ADD COLUMN "currentlyInside" BOOLEAN NOT NULL DEFAULT false;

-- USED meant "inside" under the previous SOLD↔ USED toggle.
UPDATE "Ticket" SET "currentlyInside" = true WHERE "status" = 'USED';

CREATE INDEX "Ticket_eventId_currentlyInside_idx" ON "Ticket"("eventId", "currentlyInside");
