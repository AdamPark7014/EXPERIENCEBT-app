import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PLACEHOLDER_CANJE_LEYENDA } from '@registro/shared';
import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { BadgeService } from '../badges/badge.service';
import { PrismaService } from '../prisma/prisma.service';

export const REGISTRATION_MAIL_QUEUE = 'registration-mail';
/** Job: send confirmation LINK only (no QR). Enqueued on create. */
export const REGISTRATION_MAIL_JOB_CONFIRMATION_LINK = 'confirmation-link';
/** Job: send gafete/boleto with QR. Enqueued after confirmByToken. */
export const REGISTRATION_MAIL_JOB_BADGE = 'badge';

/** @deprecated Use REGISTRATION_MAIL_JOB_CONFIRMATION_LINK / REGISTRATION_MAIL_JOB_BADGE */
export const REGISTRATION_MAIL_JOB = REGISTRATION_MAIL_JOB_CONFIRMATION_LINK;

/** Re-export boceto de canje (copy legal definitivo pendiente). */
export { PLACEHOLDER_CANJE_LEYENDA };

export interface RegistrationMailJobData {
  registrationId: string;
}

export interface MailJobLike {
  name?: string;
  data: RegistrationMailJobData;
}

const KIND_LABELS: Record<string, string> = {
  empresa: 'Empresario',
  estudiante: 'Estudiante',
  elisa: 'Evento ELISA',
};

const EVENT_TITLES: Record<string, string> = {
  empresa: 'Ballet Elisa Carrillo - Empresario',
  estudiante: 'Ballet Elisa Carrillo - Alumno',
  elisa: 'Evento Gala Elisa y Amigos 2026 con orquesta en vivo',
};

function createRedisConnection(redisUrl: string) {
  return new IORedis(redisUrl, { maxRetriesPerRequest: null });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function eventTitle(kind: string): string {
  return EVENT_TITLES[kind] ?? 'Evento';
}

/**
 * Legacy parity:
 * - estudiante → /confirmar/{token}
 * - empresa / elisa → /confirmar_generico/{token}
 */
export function confirmationPathForKind(kind: string): string {
  return kind === 'estudiante' ? 'confirmar' : 'confirmar_generico';
}

function publicAppBase(url: string | undefined): string {
  return (url ?? '').replace(/\/$/, '');
}

function displayNameFrom(registration: {
  nombre: string;
  apellidoPaterno: string | null;
}): string {
  const fullName = [registration.nombre, registration.apellidoPaterno]
    .filter(Boolean)
    .join(' ')
    .trim();
  return fullName || registration.nombre;
}

/** Confirmation-link email: CTA only, no QR (legacy enviar_correo_confirmacion). */
function buildConfirmationLinkHtml(input: {
  displayName: string;
  kind: string;
  confirmUrl: string;
}): string {
  const name = escapeHtml(input.displayName);
  const title = escapeHtml(eventTitle(input.kind));
  const url = escapeHtml(input.confirmUrl);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Confirma tu registro</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background:#111;padding:28px 32px;text-align:center;">
              <div style="font-size:30px;font-weight:800;letter-spacing:0.18em;color:#ffffff;line-height:1.2;">GABOR</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#111;">¡Hola ${name}!</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#555;">
                Gracias por registrarte para el <strong>${title}</strong>.
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#555;">
                Haz clic en el siguiente enlace para confirmar tu asistencia y recibir tu boleto:
              </p>
              <p style="margin:0;text-align:center;">
                <a href="${url}" style="background-color:#28a745;color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:5px;display:inline-block;font-weight:bold;font-size:15px;">
                  Confirmar Registro y Recibir tu Boleto
                </a>
              </p>
              <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#9ca3af;word-break:break-all;">
                Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
                <a href="${url}" style="color:#666;">${url}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#fafafa;border-top:1px solid #eee;padding:16px 28px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#aaa;">GABOR · Registro de eventos</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Badge / gafete email after confirm: QR + Gabor + canje leyenda. */
function buildBadgeHtml(input: {
  displayName: string;
  kind: string;
  color: string;
  qrDataUrl: string;
  uuid: string;
  empresa?: string | null;
  cargo?: string | null;
}): string {
  const { displayName, kind, color, qrDataUrl, uuid } = input;
  const label = escapeHtml(kindLabel(kind));
  const name = escapeHtml(displayName);
  const metaBits = [input.cargo, input.empresa].filter(Boolean).map((v) => escapeHtml(String(v)));
  const metaLine = metaBits.length
    ? `<p style="margin:0 0 20px;font-size:14px;color:#666;text-align:center;">${metaBits.join(' · ')}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tu boleto / gafete</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <!-- Brand header -->
          <tr>
            <td style="background:${color};padding:28px 32px;text-align:center;">
              <div style="font-size:30px;font-weight:800;letter-spacing:0.18em;color:#ffffff;line-height:1.2;">GABOR</div>
              <div style="margin-top:6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:rgba(255,255,255,0.9);">${label}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 8px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#111;text-align:center;">¡Registro confirmado!</h1>
              <p style="margin:0 0 8px;font-size:15px;line-height:1.55;color:#333;text-align:center;">
                Hola <strong>${name}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#555;text-align:center;">
                Tu registro ha sido confirmado. Guarda este correo: contiene tu código QR de acceso al evento.
              </p>
              ${metaLine}
            </td>
          </tr>
          <!-- QR -->
          <tr>
            <td align="center" style="padding:0 28px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="border:4px solid ${color};border-radius:14px;overflow:hidden;">
                <tr>
                  <td style="padding:12px;background:#fff;">
                    <img src="${qrDataUrl}" alt="Código QR de registro" width="220" height="220" style="display:block;width:220px;height:220px;border:0;" />
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0;font-size:12px;color:#888;letter-spacing:0.04em;">BOLETO DIGITAL</p>
            </td>
          </tr>
          <!-- Canje leyenda (boceto ES) -->
          <tr>
            <td style="padding:0 28px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f8fa;border-radius:10px;border-left:4px solid ${color};">
                <tr>
                  <td style="padding:16px 18px;">
                    <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#222;">
                      Canje de gafete físico <span style="font-weight:400;color:#888;">(borrador)</span>
                    </p>
                    <p style="margin:0;font-size:13px;line-height:1.55;color:#555;">
                      ${escapeHtml(PLACEHOLDER_CANJE_LEYENDA)}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Folio -->
          <tr>
            <td style="padding:0 28px 28px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#9ca3af;letter-spacing:0.02em;">
                Folio: ${escapeHtml(uuid)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#fafafa;border-top:1px solid #eee;padding:16px 28px;text-align:center;">
              <p style="margin:0;font-size:11px;color:#aaa;">GABOR · Registro de eventos</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface BrevoAttachment {
  name: string;
  content: string; // base64
}

async function sendViaBrevo(options: {
  apiKey?: string;
  senderEmail: string;
  senderName: string;
  toEmail: string;
  toName: string;
  subject: string;
  html: string;
  attachment?: BrevoAttachment[];
  logger: Logger;
  logLabel: string;
  registrationId: string;
}): Promise<void> {
  const {
    apiKey,
    senderEmail,
    senderName,
    toEmail,
    toName,
    subject,
    html,
    attachment,
    logger,
    logLabel,
    registrationId,
  } = options;

  const payload: Record<string, unknown> = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: toEmail, name: toName }],
    subject,
    htmlContent: html,
  };
  if (attachment?.length) {
    payload.attachment = attachment;
  }

  const key = apiKey?.trim();
  if (!key) {
    const attachNote = attachment?.length
      ? ` attachment=${attachment.map((a) => a.name).join(',')}`
      : '';
    logger.log(
      `[dev mode] API_KEYY empty — ${logLabel} not sent. To=${toEmail} subject="${subject}"${attachNote}`,
    );
    logger.debug(html.slice(0, 500) + (html.length > 500 ? '…' : ''));
    return;
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': key,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Brevo API ${response.status}: ${body}`);
  }

  logger.log(`${logLabel} sent to ${toEmail} (${registrationId})`);
}

function safePdfFileName(displayName: string, uuid: string): string {
  const clean = displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 40)
    .replace(/^_|_$/g, '');
  const short = uuid.slice(0, 8);
  return `Gafete_${clean || 'registro'}_${short}.pdf`;
}

export async function processConfirmationLinkMailJob(options: {
  prisma: PrismaClient;
  registrationId: string;
  publicAppUrl: string;
  apiKey?: string;
  senderEmail: string;
  senderName: string;
  logger?: Logger;
}): Promise<void> {
  const log = options.logger ?? new Logger('MailProcessor');
  const registration = await options.prisma.registration.findUnique({
    where: { id: options.registrationId },
  });

  if (!registration) {
    log.warn(`Registration ${options.registrationId} not found — skipping confirmation-link mail`);
    return;
  }

  if (!registration.confirmationToken) {
    log.warn(
      `Registration ${options.registrationId} has no confirmationToken — skipping confirmation-link mail`,
    );
    return;
  }

  const displayName = displayNameFrom(registration);
  const base = publicAppBase(options.publicAppUrl);
  const path = confirmationPathForKind(registration.kind);
  const confirmUrl = `${base}/${path}/${registration.confirmationToken}`;

  const html = buildConfirmationLinkHtml({
    displayName,
    kind: registration.kind,
    confirmUrl,
  });

  const subject = `Confirma tu registro - ${eventTitle(registration.kind)}`;

  await sendViaBrevo({
    apiKey: options.apiKey,
    senderEmail: options.senderEmail,
    senderName: options.senderName,
    toEmail: registration.email,
    toName: displayName,
    subject,
    html,
    logger: log,
    logLabel: 'Confirmation-link email',
    registrationId: registration.id,
  });
}

export async function processBadgeMailJob(options: {
  prisma: PrismaClient;
  badges: BadgeService;
  registrationId: string;
  apiKey?: string;
  senderEmail: string;
  senderName: string;
  logger?: Logger;
}): Promise<void> {
  const log = options.logger ?? new Logger('MailProcessor');
  const registration = await options.prisma.registration.findUnique({
    where: { id: options.registrationId },
  });

  if (!registration) {
    log.warn(`Registration ${options.registrationId} not found — skipping badge mail`);
    return;
  }

  const displayName = displayNameFrom(registration);

  const badgeInput = {
    kind: registration.kind,
    nombre: displayName,
    empresa: registration.empresa,
    cargo: registration.cargo,
    uuid: registration.uuid,
    qrPayload: registration.qrPayload,
  };

  const badge = await options.badges.generatePreview(badgeInput);

  const html = buildBadgeHtml({
    displayName,
    kind: registration.kind,
    color: badge.color,
    qrDataUrl: badge.qrDataUrl,
    uuid: registration.uuid,
    empresa: registration.empresa,
    cargo: registration.cargo,
  });

  // Optional PDF attach (pdfkit). HTML remains primary; PDF failure must not block mail.
  let attachment: BrevoAttachment[] | undefined;
  try {
    const pdf = await options.badges.generateSimplePdf(badgeInput, badge);
    attachment = [
      {
        name: safePdfFileName(displayName, registration.uuid),
        content: pdf.toString('base64'),
      },
    ];
  } catch (err) {
    log.warn(
      `Badge PDF generation failed for ${registration.id} — sending HTML only: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  const subject = `Tu boleto / gafete — ${displayName}`;

  await sendViaBrevo({
    apiKey: options.apiKey,
    senderEmail: options.senderEmail,
    senderName: options.senderName,
    toEmail: registration.email,
    toName: displayName,
    subject,
    html,
    attachment,
    logger: log,
    logLabel: 'Badge email',
    registrationId: registration.id,
  });
}

/** @deprecated Prefer processConfirmationLinkMailJob / processBadgeMailJob */
export async function processRegistrationMailJob(options: {
  prisma: PrismaClient;
  badges: BadgeService;
  registrationId: string;
  publicAppUrl?: string;
  jobName?: string;
  apiKey?: string;
  senderEmail: string;
  senderName: string;
  logger?: Logger;
}): Promise<void> {
  const name = options.jobName ?? REGISTRATION_MAIL_JOB_BADGE;
  if (name === REGISTRATION_MAIL_JOB_CONFIRMATION_LINK) {
    await processConfirmationLinkMailJob({
      prisma: options.prisma,
      registrationId: options.registrationId,
      publicAppUrl: options.publicAppUrl ?? '',
      apiKey: options.apiKey,
      senderEmail: options.senderEmail,
      senderName: options.senderName,
      logger: options.logger,
    });
    return;
  }

  await processBadgeMailJob({
    prisma: options.prisma,
    badges: options.badges,
    registrationId: options.registrationId,
    apiKey: options.apiKey,
    senderEmail: options.senderEmail,
    senderName: options.senderName,
    logger: options.logger,
  });
}

@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private queue: Queue<RegistrationMailJobData> | null = null;
  private connection: IORedis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly badges: BadgeService,
  ) {}

  async onModuleInit() {
    const redisUrl =
      this.config.get<string>('REDIS_URL') || 'redis://localhost:6379';
    this.connection = createRedisConnection(redisUrl);
    this.queue = new Queue<RegistrationMailJobData>(REGISTRATION_MAIL_QUEUE, {
      connection: this.connection,
    });
    this.logger.log(`Connected BullMQ queue "${REGISTRATION_MAIL_QUEUE}"`);
  }

  async onModuleDestroy() {
    await this.queue?.close();
    await this.connection?.quit();
  }

  private async enqueueJob(
    jobName: string,
    registrationId: string,
    logLabel: string,
  ): Promise<void> {
    if (!this.queue) {
      throw new Error('Mail queue is not initialized');
    }
    await this.queue.add(
      jobName,
      { registrationId },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );
    this.logger.log(`Enqueued ${logLabel} for ${registrationId}`);
  }

  /** On create: confirmation LINK only (no QR). */
  async enqueueConfirmationLink(registrationId: string): Promise<void> {
    await this.enqueueJob(
      REGISTRATION_MAIL_JOB_CONFIRMATION_LINK,
      registrationId,
      'confirmation-link mail',
    );
  }

  /** After confirm: gafete/boleto with QR + canje. */
  async enqueueBadge(registrationId: string): Promise<void> {
    await this.enqueueJob(
      REGISTRATION_MAIL_JOB_BADGE,
      registrationId,
      'badge mail',
    );
  }

  /** @deprecated Use enqueueConfirmationLink */
  async enqueueConfirmation(registrationId: string): Promise<void> {
    await this.enqueueConfirmationLink(registrationId);
  }

  async processJob(job: MailJobLike): Promise<void> {
    const { registrationId } = job.data;
    const jobName = job.name ?? REGISTRATION_MAIL_JOB_BADGE;
    const common = {
      prisma: this.prisma,
      registrationId,
      apiKey: this.config.get<string>('API_KEYY') || '',
      senderEmail:
        this.config.get<string>('BREVO_SENDER_EMAIL') ||
        'myticket@experiencebt.com.mx',
      senderName:
        this.config.get<string>('BREVO_SENDER_NAME') || 'Registro Eventos',
      logger: this.logger,
    };

    if (jobName === REGISTRATION_MAIL_JOB_CONFIRMATION_LINK) {
      await processConfirmationLinkMailJob({
        ...common,
        publicAppUrl: this.config.get<string>('PUBLIC_APP_URL') || '',
      });
      return;
    }

    await processBadgeMailJob({
      ...common,
      badges: this.badges,
    });
  }
}
