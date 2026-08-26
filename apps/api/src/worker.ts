import { unlink, writeFile } from 'fs/promises';
import { resolve } from 'path';
import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import { config as loadEnv } from 'dotenv';
import IORedis from 'ioredis';
import { BadgeService } from './badges/badge.service';
import {
  processBadgeMailJob,
  processConfirmationLinkMailJob,
  REGISTRATION_MAIL_JOB_BADGE,
  REGISTRATION_MAIL_JOB_CONFIRMATION_LINK,
  REGISTRATION_MAIL_QUEUE,
  type RegistrationMailJobData,
} from './mail/mail.service';

// Monorepo root .env (dist/ → ../../../.env) then cwd fallback
loadEnv({ path: resolve(__dirname, '../../../.env') });
loadEnv();

/** Optional ready marker for Docker/orchestration (set WORKER_READY_FILE= to disable). */
const READY_FILE =
  process.env.WORKER_READY_FILE === undefined
    ? '/tmp/worker-ready'
    : process.env.WORKER_READY_FILE.trim();

async function bootstrap() {
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  const prisma = new PrismaClient();
  const badges = new BadgeService();

  const worker = new Worker<RegistrationMailJobData>(
    REGISTRATION_MAIL_QUEUE,
    async (job) => {
      const registrationId = job.data?.registrationId;
      if (!registrationId) {
        throw new Error('Job missing registrationId');
      }

      const common = {
        prisma,
        registrationId,
        apiKey: process.env.API_KEYY || '',
        senderEmail:
          process.env.BREVO_SENDER_EMAIL || 'myticket@experiencebt.com.mx',
        senderName: process.env.BREVO_SENDER_NAME || 'Registro Eventos',
      };

      // Legacy job name 'confirmation' was only enqueued on create — treat as link mail.
      if (
        job.name === REGISTRATION_MAIL_JOB_CONFIRMATION_LINK ||
        job.name === 'confirmation'
      ) {
        await processConfirmationLinkMailJob({
          ...common,
          publicAppUrl: process.env.PUBLIC_APP_URL || '',
        });
        return;
      }

      if (job.name === REGISTRATION_MAIL_JOB_BADGE) {
        await processBadgeMailJob({
          ...common,
          badges,
        });
        return;
      }

      throw new Error(`Unknown mail job name: ${job.name}`);
    },
    { connection },
  );

  worker.on('ready', () => {
    console.log(
      `[worker] ready — listening on queue "${REGISTRATION_MAIL_QUEUE}"`,
    );
    if (READY_FILE) {
      void writeFile(READY_FILE, `${Date.now()}\n`).catch((err: Error) => {
        console.warn(
          `[worker] could not write ready file ${READY_FILE}:`,
          err.message,
        );
      });
    }
  });

  worker.on('completed', (job) => {
    console.log(`[worker] job ${job.id} (${job.name}) completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[worker] job ${job?.id} (${job?.name}) failed:`, err.message);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] ${signal} received — shutting down…`);
    if (READY_FILE) {
      await unlink(READY_FILE).catch(() => undefined);
    }
    await worker.close();
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[worker] fatal:', err);
  process.exit(1);
});
