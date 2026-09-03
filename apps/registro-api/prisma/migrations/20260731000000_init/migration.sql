-- CreateTable
CREATE TABLE "registrations" (
    "id" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "apellidoPaterno" TEXT,
    "apellidoMaterno" TEXT,
    "telefono" TEXT,
    "cargo" TEXT,
    "empresa" TEXT,
    "ciudad" TEXT,
    "codigoPostal" TEXT,
    "posicionEmpresa" TEXT,
    "posicionOtro" TEXT,
    "areaResponsabilidad" TEXT,
    "productosInteres" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "confirmado" BOOLEAN NOT NULL DEFAULT false,
    "confirmationToken" TEXT,
    "qrPayload" TEXT,
    "asistencias" INTEGER NOT NULL DEFAULT 0,
    "lastScanAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "registrations_uuid_key" ON "registrations"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "registrations_confirmationToken_key" ON "registrations"("confirmationToken");

-- CreateIndex
CREATE INDEX "registrations_email_kind_idx" ON "registrations"("email", "kind");
