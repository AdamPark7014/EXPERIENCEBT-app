import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { LlmClientService } from '../ai-studio/llm/llm-client.service';
import { PrismaService } from '../prisma/prisma.service';
import { describeSheets, heuristicPlan, PLAN_SCHEMA, PLAN_SYSTEM } from './ai-plan';
import { parseUpload, type Sheet } from './parse';
import { normalize, PlanError, sanitizePlan, type ImportPlan, type ImportPreview } from './plan';

/**
 * «Importar datos» (Adam, 13-12-2026: «que todo se interprete adecuadamente, se implemente adecuadamente, sin
 * necesidad de código… por medio del API de Claude»). Una sesión guarda en disco los archivos ya leídos; la IA
 * propone el plan, la persona lo revisa y la carga es una sola transacción. Solo carga en eventos vacíos.
 */

type SessionFile = { name: string; bytes: number; sheets: { name: string; rows: number; columns: string[] }[] };
type SessionMeta = {
  id: string;
  orgId: string;
  eventId: string;
  userId: string;
  createdAt: string;
  files: SessionFile[];
  plan?: ImportPlan;
  aiUsed?: boolean;
  committedAt?: string;
};

export type SessionView = {
  id: string;
  eventId: string;
  files: SessionFile[];
  plan: ImportPlan | null;
  aiUsed: boolean;
  preview: ImportPreview | null;
  committedAt: string | null;
  event: { id: string; title: string; hasData: boolean; startsAt: string; endsAt: string | null };
};

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const CHUNK = 1000;
export const MAX_FILE_BYTES = 60 * 1024 * 1024;

const id22 = (prefix: string, seed: string) =>
  prefix + createHash('sha1').update(seed).digest('hex').slice(0, 22);

@Injectable()
export class DataImportService {
  private readonly logger = new Logger(DataImportService.name);
  private readonly root = process.env.DATA_IMPORT_DIR || join(tmpdir(), 'ebt-import');

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmClientService,
    private readonly audit: AuditService,
  ) {}

  // ---------- sesión ----------

  async create(orgId: string, eventId: string, userId: string): Promise<SessionView> {
    await this.findEvent(orgId, eventId);
    await this.sweep();
    const id = randomBytes(12).toString('hex');
    const meta: SessionMeta = { id, orgId, eventId, userId, createdAt: new Date().toISOString(), files: [] };
    await fs.mkdir(this.dir(id), { recursive: true });
    await this.saveMeta(meta);
    return this.view(meta);
  }

  async addFile(orgId: string, id: string, fileName: string, bytes: Buffer): Promise<SessionView> {
    const meta = await this.load(orgId, id);
    if (meta.committedAt) throw new ConflictException('Esta importación ya se cargó.');
    if (!bytes.length) throw new BadRequestException('El archivo llegó vacío.');
    const name = fileName.replace(/[\\/]/g, '_').slice(0, 120) || 'archivo';
    let sheets: Sheet[];
    try {
      sheets = parseUpload(name, bytes);
    } catch (error) {
      throw new BadRequestException(`No se pudo leer «${name}»: ${(error as Error).message}`);
    }
    sheets = sheets.filter((s) => s.rows.length > 0 && s.columns.length > 0);
    if (sheets.length === 0) throw new BadRequestException(`«${name}» no trae tablas con datos.`);
    const all = await this.loadSheets(id);
    const taken = new Set(all.map((s) => s.name));
    for (const s of sheets) {
      while (taken.has(s.name)) s.name = `${s.name} (2)`;
      taken.add(s.name);
    }
    await fs.writeFile(join(this.dir(id), 'sheets.json'), JSON.stringify([...all, ...sheets]));
    meta.files.push({
      name,
      bytes: bytes.length,
      sheets: sheets.map((s) => ({ name: s.name, rows: s.rows.length, columns: s.columns })),
    });
    meta.plan = undefined;
    await this.saveMeta(meta);
    return this.view(meta);
  }

  async get(orgId: string, id: string): Promise<SessionView> {
    return this.view(await this.load(orgId, id));
  }

  /** La IA (o la heurística sin IA) propone el plan; se guarda y se devuelve con la vista previa. */
  async analyze(orgId: string, id: string): Promise<SessionView> {
    const meta = await this.load(orgId, id);
    const sheets = await this.loadSheets(id);
    if (sheets.length === 0) throw new BadRequestException('Sube al menos un archivo.');
    let plan: ImportPlan;
    let aiUsed = false;
    if (this.llm.isConfigured()) {
      const event = await this.findEvent(orgId, meta.eventId);
      plan = await this.llm.json<ImportPlan>({
        proceso: 'importar-datos',
        system: PLAN_SYSTEM,
        user: `Evento: «${event.title}».\n\n${describeSheets(sheets)}`,
        schema: PLAN_SCHEMA,
        maxTokens: 8000,
      });
      aiUsed = true;
    } else {
      plan = heuristicPlan(sheets);
    }
    meta.plan = sanitizePlan(plan, sheets);
    meta.aiUsed = aiUsed;
    await this.saveMeta(meta);
    return this.view(meta, sheets);
  }

  /** La persona corrigió el plan: se guarda y se recalcula la vista previa. */
  async updatePlan(orgId: string, id: string, plan: ImportPlan): Promise<SessionView> {
    const meta = await this.load(orgId, id);
    const sheets = await this.loadSheets(id);
    meta.plan = sanitizePlan(plan, sheets);
    await this.saveMeta(meta);
    return this.view(meta, sheets);
  }

  // ---------- carga ----------

  async commit(
    orgId: string,
    id: string,
    options: { setEventDates: boolean },
  ): Promise<{ registrations: number; scans: number; categories: number; eventId: string }> {
    const meta = await this.load(orgId, id);
    if (meta.committedAt) throw new ConflictException('Esta importación ya se cargó.');
    if (!meta.plan) throw new BadRequestException('Primero analiza los archivos.');
    const sheets = await this.loadSheets(id);
    const event = await this.findEvent(orgId, meta.eventId);
    let data: ReturnType<typeof normalize>;
    try {
      data = normalize(meta.plan, sheets, event.id);
    } catch (error) {
      if (error instanceof PlanError) throw new BadRequestException(error.message);
      throw error;
    }
    const { registrations, scans, preview } = data;
    if (registrations.length === 0) throw new BadRequestException('No hay registros para cargar.');
    const plan = meta.plan;
    const now = new Date();
    const start = options.setEventDates && preview.eventStart ? new Date(preview.eventStart) : event.startsAt;
    const end = options.setEventDates && preview.eventEnd ? new Date(preview.eventEnd) : (event.endsAt ?? event.startsAt);
    const firstSale = preview.firstActivity ? new Date(preview.firstActivity) : new Date(start.getTime() - 60 * 86_400_000);

    await this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.ticket.count({ where: { eventId: event.id } });
        if (existing > 0) {
          throw new ConflictException('Este evento ya tiene boletos o registros. La importación solo carga en eventos vacíos.');
        }

        // Categorías → ofertas (gratis en registro; en boletos, el precio más alto de la categoría).
        const offerIds = new Map<string, string>();
        const byCat = new Map<string, { n: number; price: number }>();
        for (const r of registrations) {
          const c = byCat.get(r.category) ?? { n: 0, price: 0 };
          c.n++;
          c.price = Math.max(c.price, r.price);
          byCat.set(r.category, c);
        }
        for (const [category, c] of byCat) {
          const price = plan.kind === 'registro' ? 0 : c.price;
          const offer = await tx.offer.upsert({
            where: { eventId_zone: { eventId: event.id, zone: category } },
            update: {
              name: category,
              totalQuantity: c.n,
              soldQuantity: c.n,
              remainingQuantity: 0,
              isAvailable: false,
            },
            create: {
              id: id22('imf', `${event.id}|${category}`),
              eventId: event.id,
              name: category,
              zone: category,
              basePrice: price,
              fees: 0,
              currency: 'MXN',
              totalQuantity: c.n,
              remainingQuantity: 0,
              soldQuantity: c.n,
              maxPerOrder: 1,
              startDate: firstSale,
              endDate: end,
              isAvailable: false,
            },
          });
          offerIds.set(category, offer.id);
        }

        for (let i = 0; i < registrations.length; i += CHUNK) {
          const part = registrations.slice(i, i + CHUNK);
          const rows = part.map((r) => {
            const at = r.registeredAt ?? r.attendedAt ?? start;
            return {
              r,
              at,
              orderId: id22('imo', `${event.id}|${r.key}`),
              itemId: id22('imi', `${event.id}|${r.key}`),
              ticketId: id22('imt', `${event.id}|${r.key}`),
            };
          });
          await tx.order.createMany({
            data: rows.map(({ r, at, orderId }) => ({
              id: orderId,
              publicId: r.code,
              organizationId: orgId,
              eventId: event.id,
              userId: meta.userId,
              status: 'COMPLETED' as const,
              buyerEmail: (r.email ?? 'sin-correo@registro.local').slice(0, 255),
              buyerName: r.name,
              buyerPhone: r.phone,
              subtotal: r.price,
              fees: 0,
              discountAmount: 0,
              taxAmount: 0,
              totalAmount: r.price,
              currency: 'MXN' as const,
              commissionAmount: 0,
              paymentMethod: 'LOCAL_PAYMENT' as const,
              channel: r.onSite ? ('TAQUILLA' as const) : ('WEB' as const),
              posOps: { registro: r.extra } as Prisma.InputJsonValue,
              expiresAt: at,
              completedAt: at,
              createdAt: at,
            })),
          });
          await tx.orderItem.createMany({
            data: rows.map(({ r, at, orderId, itemId }) => ({
              id: itemId,
              orderId,
              offerId: offerIds.get(r.category)!,
              quantity: 1,
              unitPrice: r.price,
              unitFees: 0,
              subtotal: r.price,
              createdAt: at,
            })),
          });
          await tx.ticket.createMany({
            data: rows.map(({ r, at, itemId, ticketId }) => ({
              id: ticketId,
              code: r.code,
              eventId: event.id,
              offerId: offerIds.get(r.category)!,
              status: r.attendedAt ? ('USED' as const) : ('SOLD' as const),
              orderItemId: itemId,
              buyerName: r.name,
              buyerEmail: r.email,
              section: r.category,
              originalPrice: r.price,
              currentlyInside: false,
              checkedInAt: r.attendedAt,
              usedAt: r.attendedAt,
              emailDeliveryBlocked: !!r.attendedAt,
              createdAt: at,
            })),
          });
        }

        if (scans.length) {
          const zones = event.venueId
            ? await tx.accessZone.findMany({ where: { venueId: event.venueId }, select: { id: true, slug: true, name: true } })
            : [];
          const zoneId = (z: string | null) => {
            if (!z) return null;
            const k = z.trim().toLowerCase();
            return zones.find((x) => x.slug.toLowerCase() === k || x.name.toLowerCase() === k)?.id ?? null;
          };
          for (let i = 0; i < scans.length; i += CHUNK) {
            await tx.ticketScan.createMany({
              data: scans.slice(i, i + CHUNK).map((s) => ({
                id: id22('ims', `${event.id}|${s.key}`),
                ticketId: id22('imt', `${event.id}|${s.regKey}`),
                zoneId: zoneId(s.zone),
                scannedBy: (s.operator ?? 'puerta').slice(0, 120),
                channel: 'ADMIN' as const,
                direction: s.direction,
                success: s.success,
                reason: s.reason?.slice(0, 500) ?? null,
                scannedAt: s.at,
              })),
            });
          }
        }

        const metadata = (event.metadata && typeof event.metadata === 'object' ? event.metadata : {}) as Record<string, unknown>;
        await tx.event.update({
          where: { id: event.id },
          data: {
            ...(options.setEventDates && preview.eventStart
              ? { startsAt: start, endsAt: end, doorsAt: start }
              : {}),
            totalCapacity: Math.max(event.totalCapacity ?? 0, registrations.length),
            metadata: {
              ...metadata,
              ...(plan.kind === 'registro' ? { kind: 'registro' } : {}),
              importado: {
                at: now.toISOString(),
                files: meta.files.map((f) => f.name),
                registros: registrations.length,
                escaneos: scans.length,
                ia: !!meta.aiUsed,
              },
            } as Prisma.InputJsonValue,
          },
        });
      },
      { timeout: 600_000, maxWait: 15_000 },
    );

    meta.committedAt = now.toISOString();
    await this.saveMeta(meta);
    await this.audit.log({
      action: 'DATA_IMPORT_COMMITTED',
      entityType: 'Event',
      entityId: event.id,
      organizationId: orgId,
      userId: meta.userId,
      metadata: { files: meta.files.map((f) => f.name), registrations: registrations.length, scans: scans.length },
    });
    this.logger.log(`Importación ${id}: ${registrations.length} registros, ${scans.length} escaneos en ${event.id}`);
    return { registrations: registrations.length, scans: scans.length, categories: preview.byCategory.length, eventId: event.id };
  }

  // ---------- internos ----------

  private dir(id: string): string {
    if (!/^[a-f0-9]{24}$/.test(id)) throw new NotFoundException('Importación no encontrada.');
    return join(this.root, id);
  }

  private async saveMeta(meta: SessionMeta): Promise<void> {
    await fs.writeFile(join(this.dir(meta.id), 'meta.json'), JSON.stringify(meta));
  }

  private async load(orgId: string, id: string): Promise<SessionMeta> {
    let meta: SessionMeta;
    try {
      meta = JSON.parse(await fs.readFile(join(this.dir(id), 'meta.json'), 'utf8')) as SessionMeta;
    } catch {
      throw new NotFoundException('La importación ya no existe (vence en 24 h). Empieza otra.');
    }
    if (meta.orgId !== orgId) throw new NotFoundException('Importación no encontrada.');
    return meta;
  }

  private async loadSheets(id: string): Promise<Sheet[]> {
    try {
      return JSON.parse(await fs.readFile(join(this.dir(id), 'sheets.json'), 'utf8')) as Sheet[];
    } catch {
      return [];
    }
  }

  private async findEvent(orgId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, organizationId: orgId },
      select: { id: true, title: true, startsAt: true, endsAt: true, venueId: true, totalCapacity: true, metadata: true },
    });
    if (!event) throw new NotFoundException('El evento no es de este cliente.');
    return event;
  }

  private async view(meta: SessionMeta, sheets?: Sheet[]): Promise<SessionView> {
    const event = await this.findEvent(meta.orgId, meta.eventId);
    const hasData = (await this.prisma.ticket.count({ where: { eventId: event.id } })) > 0;
    let preview: ImportPreview | null = null;
    if (meta.plan) {
      try {
        preview = normalize(meta.plan, sheets ?? (await this.loadSheets(meta.id)), event.id).preview;
      } catch (error) {
        if (!(error instanceof PlanError)) throw error;
        preview = null;
      }
    }
    return {
      id: meta.id,
      eventId: meta.eventId,
      files: meta.files,
      plan: meta.plan ?? null,
      aiUsed: !!meta.aiUsed,
      preview,
      committedAt: meta.committedAt ?? null,
      event: {
        id: event.id,
        title: event.title,
        hasData,
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt?.toISOString() ?? null,
      },
    };
  }

  /** Borra sesiones de más de 24 h. */
  private async sweep(): Promise<void> {
    try {
      const entries = await fs.readdir(this.root, { withFileTypes: true });
      const cutoff = Date.now() - SESSION_TTL_MS;
      await Promise.all(
        entries
          .filter((e) => e.isDirectory())
          .map(async (e) => {
            const path = join(this.root, e.name);
            const st = await fs.stat(path);
            if (st.mtimeMs < cutoff) await fs.rm(path, { recursive: true, force: true });
          }),
      );
    } catch {
      /* primera vez: no existe la carpeta */
    }
  }
}
