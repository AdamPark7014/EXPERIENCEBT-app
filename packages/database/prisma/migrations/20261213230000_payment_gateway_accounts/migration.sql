-- Pasarela por organización y por evento: cada quien cobra con sus llaves.
ALTER TYPE "PaymentGateway" ADD VALUE IF NOT EXISTS 'CENTUMPAY';

CREATE TABLE "PaymentGatewayAccount" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "eventId" TEXT,
    "provider" TEXT NOT NULL,
    "label" TEXT,
    "credentialsEnc" TEXT,
    "credentialHints" JSONB,
    "statementDescriptor" TEXT,
    "testMode" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastVerifiedAt" TIMESTAMP(3),
    "lastVerifyError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "PaymentGatewayAccount_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PaymentGatewayAccount_organizationId_eventId_idx" ON "PaymentGatewayAccount"("organizationId", "eventId");
CREATE INDEX "PaymentGatewayAccount_eventId_idx" ON "PaymentGatewayAccount"("eventId");

-- Una sola cuenta por alcance: plataforma, organización, o evento.
CREATE UNIQUE INDEX "PaymentGatewayAccount_scope_key"
  ON "PaymentGatewayAccount"(COALESCE("organizationId", ''), COALESCE("eventId", ''));

ALTER TABLE "PaymentGatewayAccount" ADD CONSTRAINT "PaymentGatewayAccount_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentGatewayAccount" ADD CONSTRAINT "PaymentGatewayAccount_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
