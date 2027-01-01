-- Zonas que solo aceptan ciertos boletos, abonos en línea y reportes por correo. Aditiva: nada existente cambia de valor.
-- AlterTable
ALTER TABLE "AccessZone" ADD COLUMN     "restricted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "seasonPassPurchaseId" TEXT;

-- AlterTable
ALTER TABLE "SeasonPass" ADD COLUMN     "onlineSale" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SeasonPassEvent" ADD COLUMN     "offerId" TEXT;

-- AlterTable
ALTER TABLE "SeasonPassPurchase" ADD COLUMN     "expiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ReportSchedule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "eventId" TEXT,
    "frequency" VARCHAR(10) NOT NULL,
    "weekday" INTEGER,
    "hour" INTEGER NOT NULL,
    "recipients" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastSentAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_AccessZoneToOffer" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_AccessZoneToOffer_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "ReportSchedule_organizationId_idx" ON "ReportSchedule"("organizationId");

-- CreateIndex
CREATE INDEX "ReportSchedule_active_nextRunAt_idx" ON "ReportSchedule"("active", "nextRunAt");

-- CreateIndex
CREATE INDEX "_AccessZoneToOffer_B_index" ON "_AccessZoneToOffer"("B");

-- CreateIndex
CREATE INDEX "Order_seasonPassPurchaseId_idx" ON "Order"("seasonPassPurchaseId");

-- CreateIndex
CREATE INDEX "SeasonPassEvent_offerId_idx" ON "SeasonPassEvent"("offerId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_seasonPassPurchaseId_fkey" FOREIGN KEY ("seasonPassPurchaseId") REFERENCES "SeasonPassPurchase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeasonPassEvent" ADD CONSTRAINT "SeasonPassEvent_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportSchedule" ADD CONSTRAINT "ReportSchedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportSchedule" ADD CONSTRAINT "ReportSchedule_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AccessZoneToOffer" ADD CONSTRAINT "_AccessZoneToOffer_A_fkey" FOREIGN KEY ("A") REFERENCES "AccessZone"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_AccessZoneToOffer" ADD CONSTRAINT "_AccessZoneToOffer_B_fkey" FOREIGN KEY ("B") REFERENCES "Offer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
