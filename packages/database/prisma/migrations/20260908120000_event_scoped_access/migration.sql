-- Alcance por evento y permisos afinados por usuario.
--
-- Hasta aqui el unico eje de aislamiento era la organizacion: cualquier usuario
-- de una org veia TODOS sus eventos, y sus permisos salian enteros del enum de
-- rol. Esto anade el eje que faltaba sin romper nada de lo que ya corre:
-- `User.eventScoped` nace en false, asi que toda cuenta existente conserva
-- exactamente el alcance que tenia.
--
-- Migracion aditiva: no borra ni reescribe ninguna fila.

ALTER TABLE "User" ADD COLUMN "eventScoped" BOOLEAN NOT NULL DEFAULT false;

-- Permisos por encima del rol, validos en toda la organizacion del usuario.
CREATE TABLE "UserAccessPolicy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grants" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "revokes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "note" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAccessPolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserAccessPolicy_userId_key" ON "UserAccessPolicy"("userId");
CREATE INDEX "UserAccessPolicy_userId_idx" ON "UserAccessPolicy"("userId");

ALTER TABLE "UserAccessPolicy"
    ADD CONSTRAINT "UserAccessPolicy_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Asignacion de un usuario a un evento concreto.
CREATE TABLE "EventAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "grants" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "revokes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "station" VARCHAR(120),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventAssignment_userId_eventId_key" ON "EventAssignment"("userId", "eventId");
CREATE INDEX "EventAssignment_eventId_idx" ON "EventAssignment"("eventId");
CREATE INDEX "EventAssignment_organizationId_idx" ON "EventAssignment"("organizationId");
CREATE INDEX "EventAssignment_userId_idx" ON "EventAssignment"("userId");

ALTER TABLE "EventAssignment"
    ADD CONSTRAINT "EventAssignment_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventAssignment"
    ADD CONSTRAINT "EventAssignment_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- El autor se conserva como rastro: si se borra su cuenta, la asignacion sigue
-- viva y solo se pierde quien la hizo.
ALTER TABLE "EventAssignment"
    ADD CONSTRAINT "EventAssignment_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Roles personalizados por organizacion.
CREATE TABLE "AccessRole" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(300),
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccessRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccessRole_organizationId_name_key" ON "AccessRole"("organizationId", "name");
CREATE INDEX "AccessRole_organizationId_idx" ON "AccessRole"("organizationId");

ALTER TABLE "AccessRole"
    ADD CONSTRAINT "AccessRole_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "User" ADD COLUMN "accessRoleId" TEXT;

ALTER TABLE "User"
    ADD CONSTRAINT "User_accessRoleId_fkey"
    FOREIGN KEY ("accessRoleId") REFERENCES "AccessRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;
