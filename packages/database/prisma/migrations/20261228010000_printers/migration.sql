-- Impresoras térmicas de red por organización (taquilla desde el teléfono). Aditiva: tabla nueva, nada se toca.
CREATE TABLE "Printer" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "host" VARCHAR(120) NOT NULL,
    "port" INTEGER NOT NULL DEFAULT 9100,
    "profileId" VARCHAR(40) NOT NULL,
    "settings" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Printer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Printer_organizationId_host_port_key" ON "Printer"("organizationId", "host", "port");
