-- Speed will-call / buscar print lookup: org+status first, then buyer fields.
CREATE INDEX IF NOT EXISTS "Order_organizationId_status_buyerName_idx"
  ON "Order" ("organizationId", "status", "buyerName");

CREATE INDEX IF NOT EXISTS "Order_organizationId_status_buyerEmail_idx"
  ON "Order" ("organizationId", "status", "buyerEmail");
