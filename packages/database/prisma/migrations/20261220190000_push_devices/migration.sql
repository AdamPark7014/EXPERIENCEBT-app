-- Teléfonos de la app del comprador con avisos push (ronda 9 §3.3). Aditiva: tabla nueva, nada se toca.
CREATE TABLE "PushDevice" (
    "id" TEXT NOT NULL,
    "token" VARCHAR(512) NOT NULL,
    "platform" VARCHAR(16) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "eventIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "publicIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PushDevice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PushDevice_token_key" ON "PushDevice"("token");
CREATE INDEX "PushDevice_organizationId_idx" ON "PushDevice"("organizationId");
CREATE INDEX "PushDevice_eventIds_idx" ON "PushDevice" USING GIN ("eventIds");
CREATE INDEX "PushDevice_publicIds_idx" ON "PushDevice" USING GIN ("publicIds");
