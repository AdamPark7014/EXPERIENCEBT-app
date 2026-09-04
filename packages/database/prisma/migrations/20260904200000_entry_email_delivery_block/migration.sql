-- After first gate ENTRY, ticket/order email delivery stays blocked (including after EXIT).
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "emailDeliveryBlocked" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "emailDeliveryBlocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "emailDeliveryBlockedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "ticketsEmailToken" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Order_ticketsEmailToken_key" ON "Order"("ticketsEmailToken");
CREATE INDEX IF NOT EXISTS "Order_organizationId_emailDeliveryBlocked_idx"
  ON "Order"("organizationId", "emailDeliveryBlocked");
