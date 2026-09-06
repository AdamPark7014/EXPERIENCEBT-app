-- Indexed scan idempotency: avoid AuditEvent JSON path filters on the hot gate path.
ALTER TABLE "TicketScan" ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "TicketScan_idempotencyKey_key" ON "TicketScan"("idempotencyKey");
