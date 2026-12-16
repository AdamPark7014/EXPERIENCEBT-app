-- Conversacion por evento con carriles (fase 1 del panel del promotor, 16-12-2026).
--
-- Migracion aditiva: tres tablas y tres enums nuevos. No toca ni reescribe ninguna fila existente.
-- Quien lee cada hilo se decide en apps/api/src/modules/conversations/conversation-access.ts.

-- CreateEnum
CREATE TYPE "ConversationLane" AS ENUM ('INTERNAL', 'TABLE', 'FIELD', 'PUBLIC');

-- CreateEnum
CREATE TYPE "ConversationThreadKind" AS ENUM ('TOPIC', 'STATION', 'BROADCAST', 'CASE');

-- CreateEnum
CREATE TYPE "ConversationAuthor" AS ENUM ('USER', 'AI', 'SYSTEM');

-- CreateTable
CREATE TABLE "EventThread" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "lane" "ConversationLane" NOT NULL,
    "kind" "ConversationThreadKind" NOT NULL DEFAULT 'TOPIC',
    "title" VARCHAR(120) NOT NULL,
    "stationUserId" TEXT,
    "createdById" TEXT,
    "closedAt" TIMESTAMP(3),
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventMessage" (
    "id" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "authorKind" "ConversationAuthor" NOT NULL DEFAULT 'USER',
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "internalNote" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventThreadRead" (
    "threadId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastReadAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventThreadRead_pkey" PRIMARY KEY ("threadId","userId")
);

-- CreateIndex
CREATE INDEX "EventThread_eventId_lane_idx" ON "EventThread"("eventId", "lane");

-- CreateIndex
CREATE INDEX "EventThread_organizationId_idx" ON "EventThread"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "EventThread_eventId_stationUserId_key" ON "EventThread"("eventId", "stationUserId");

-- CreateIndex
CREATE INDEX "EventMessage_threadId_createdAt_idx" ON "EventMessage"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "EventThreadRead_userId_idx" ON "EventThreadRead"("userId");

-- AddForeignKey
ALTER TABLE "EventThread" ADD CONSTRAINT "EventThread_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventThread" ADD CONSTRAINT "EventThread_stationUserId_fkey" FOREIGN KEY ("stationUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventMessage" ADD CONSTRAINT "EventMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "EventThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventMessage" ADD CONSTRAINT "EventMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventThreadRead" ADD CONSTRAINT "EventThreadRead_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "EventThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventThreadRead" ADD CONSTRAINT "EventThreadRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

