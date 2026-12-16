-- Bóveda de accesos de estaciones (aditiva).
CREATE TABLE "StationCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "sealed" TEXT NOT NULL,
    "rotatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StationCredential_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StationCredential_userId_key" ON "StationCredential"("userId");
CREATE INDEX "StationCredential_eventId_idx" ON "StationCredential"("eventId");
CREATE INDEX "StationCredential_organizationId_idx" ON "StationCredential"("organizationId");

ALTER TABLE "StationCredential" ADD CONSTRAINT "StationCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StationCredential" ADD CONSTRAINT "StationCredential_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
