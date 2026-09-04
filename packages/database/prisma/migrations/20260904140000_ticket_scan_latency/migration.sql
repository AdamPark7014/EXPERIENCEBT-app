-- Additive: scan latency for ops dashboards (avg / p95).
ALTER TABLE "TicketScan" ADD COLUMN "clientLatencyMs" INTEGER;
ALTER TABLE "TicketScan" ADD COLUMN "serverMs" INTEGER;

CREATE INDEX "TicketScan_scannedAt_serverMs_idx" ON "TicketScan"("scannedAt", "serverMs");
