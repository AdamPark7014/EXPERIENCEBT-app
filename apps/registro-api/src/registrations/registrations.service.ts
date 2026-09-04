import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type RegistrationKind } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  BadgeService,
  type BadgePreview,
} from '../badges/badge.service';
import { emailsMatch, normalizeEmail } from '../common/email.util';
import {
  formatFechaHoraMx,
  formatFechaMx,
  formatHoraMx,
  REPORT_TIME_ZONE,
} from '../common/mx-datetime.util';
import { createConfirmationToken } from '../common/tokens';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ElisaDto } from './dto/elisa.dto';
import { EmpresaDto } from './dto/empresa.dto';
import { EstudianteDto } from './dto/estudiante.dto';
import {
  clampSearchLimit,
  digitsOnly,
  normalizeQuery,
  rankRegistrationMatch,
  SEARCH_MIN_CHARS,
  type RankedSearchHit,
} from './search.util';

/** Spanish message when new registration inserts are disabled. */
export const REGISTRATION_CLOSED_MESSAGE =
  'Registro cerrado temporalmente. Solo estamos coordinando boletos existentes (reenvío de QR / aforo).';

function envFlagTrue(value: string | undefined): boolean {
  if (value == null || value === '') return false;
  const v = value.trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

function parseKindFilter(kind?: string): RegistrationKind | null {
  const v = kind?.trim().toLowerCase();
  if (v === 'empresa' || v === 'estudiante' || v === 'elisa') return v;
  return null;
}

/**
 * Kill-switch for NEW registration DB inserts.
 * Closed unless ALLOW_NEW_REGISTRATIONS or REGISTRATIONS_OPEN is explicitly true.
 * Confirm / boleto / scan / badge for existing records stay available.
 */
export function areNewRegistrationsAllowed(
  config?: ConfigService,
): boolean {
  const allow =
    config?.get<string>('ALLOW_NEW_REGISTRATIONS') ??
    process.env.ALLOW_NEW_REGISTRATIONS;
  const open =
    config?.get<string>('REGISTRATIONS_OPEN') ??
    process.env.REGISTRATIONS_OPEN;
  if (allow != null && allow !== '') return envFlagTrue(allow);
  if (open != null && open !== '') return envFlagTrue(open);
  return false;
}

function parseKindFilter(kind?: string): RegistrationKind | null {
  const v = (kind ?? '').trim().toLowerCase();
  if (v === 'empresa' || v === 'estudiante' || v === 'elisa') return v;
  return null;
}

export type RegistrationResult = {
  ok: boolean;
  message: string;
  uuid?: string;
  redirect?: string;
  alreadyConfirmed?: boolean;
  nombre?: string;
  /** Present only when NODE_ENV=development (E2E testing). Never in production. */
  confirmationToken?: string;
};

export type EstadisticoRow = {
  uuid: string;
  tipo: RegistrationKind;
  nombre: string;
  email: string;
  telefono: string | null;
  /** empresa for empresa/elisa, institución educativa for estudiante. */
  procedencia: string | null;
  ciudad: string | null;
  estado: string | null;
  confirmado: boolean;
  asistencias: number;
  /** Formatted in America/Mexico_City, null when never scanned. */
  ultimoEscaneo: string | null;
  /** ISO UTC — for sorting / re-formatting client-side. */
  createdAt: string;
  fechaRegistro: string;
  horaRegistro: string;
};

export type Estadistico = {
  generatedAt: string;
  timeZone: string;
  totals: {
    total: number;
    empresa: number;
    estudiante: number;
    elisa: number;
    confirmados: number;
    pendientes: number;
    escaneados: number;
    /** Sum of asistencias — people currently inside under entrada/salida parity. */
    dentro: number;
  };
  porDia: { fecha: string; total: number }[];
  rows: EstadisticoRow[];
};

@Injectable()
export class RegistrationsService {
  private readonly logger = new Logger(RegistrationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly badges: BadgeService,
    private readonly config: ConfigService,
  ) {}

  private buildQrPayload(uuid: string): string {
    const base = (this.config.get<string>('PUBLIC_APP_URL') ?? '').replace(
      /\/$/,
      '',
    );
    return `${base}/validar/${uuid}`;
  }

  /** E2E only: expose confirmationToken when NODE_ENV=development. Never in production. */
  private maybeDevConfirmationToken(
    token: string | null | undefined,
  ): { confirmationToken?: string } {
    if (process.env.NODE_ENV !== 'development' || !token) {
      return {};
    }
    return { confirmationToken: token };
  }

  private assertRegistrationsOpen(): void {
    if (!areNewRegistrationsAllowed(this.config)) {
      // 403 so clients can distinguish from validation errors; message is user-facing.
      throw new ForbiddenException(REGISTRATION_CLOSED_MESSAGE);
    }
  }

  isOpen(): { open: boolean; message?: string } {
    const open = areNewRegistrationsAllowed(this.config);
    return open
      ? { open: true }
      : { open: false, message: REGISTRATION_CLOSED_MESSAGE };
  }

  private async assertUniqueEmail(
    email: string,
    kind: RegistrationKind,
  ): Promise<void> {
    const existing = await this.prisma.registration.findFirst({
      where: { email, kind },
    });
    if (existing) {
      throw new ConflictException('Este correo ya está registrado para este evento.');
    }
  }

  private async finalizeCreate(
    id: string,
    uuid: string,
  ): Promise<{ id: string; uuid: string }> {
    const updated = await this.prisma.registration.update({
      where: { id },
      data: { qrPayload: this.buildQrPayload(uuid) },
    });
    // Legacy parity: on create send confirmation LINK only (no QR / gafete).
    await this.mail.enqueueConfirmationLink(updated.id);
    return { id: updated.id, uuid: updated.uuid };
  }

  async createEmpresa(dto: EmpresaDto): Promise<RegistrationResult> {
    this.assertRegistrationsOpen();

    if (!emailsMatch(dto.email, dto.emailConfirm)) {
      throw new BadRequestException('Los correos electrónicos no coinciden.');
    }

    const email = normalizeEmail(dto.email);
    await this.assertUniqueEmail(email, 'empresa');

    const created = await this.prisma.registration.create({
      data: {
        uuid: randomUUID(),
        kind: 'empresa',
        email,
        nombre: dto.nombre.trim(),
        apellidoPaterno: dto.apellidoPaterno.trim(),
        telefono: dto.telefono.trim(),
        cargo: dto.cargo?.trim() || null,
        empresa: dto.empresa.trim(),
        ciudad: dto.ciudad.trim(),
        estado: dto.estado.trim(),
        posicionEmpresa: dto.posicionEmpresa.trim(),
        posicionOtro: dto.posicionOtro?.trim() || null,
        areaResponsabilidad: dto.areaResponsabilidad.trim(),
        productosInteres: dto.productosInteres,
        confirmado: false,
        confirmationToken: createConfirmationToken(),
      },
    });

    const { uuid } = await this.finalizeCreate(created.id, created.uuid);

    return {
      ok: true,
      message: 'Registro recibido. Revisa tu correo para confirmar.',
      uuid,
      ...this.maybeDevConfirmationToken(created.confirmationToken),
    };
  }

  async createEstudiante(dto: EstudianteDto): Promise<RegistrationResult> {
    this.assertRegistrationsOpen();

    const email = normalizeEmail(dto.email);
    await this.assertUniqueEmail(email, 'estudiante');

    const created = await this.prisma.registration.create({
      data: {
        uuid: randomUUID(),
        kind: 'estudiante',
        email,
        nombre: dto.nombre.trim(),
        apellidoPaterno: dto.apellidoPaterno.trim(),
        telefono: dto.telefono.trim(),
        institucionEducativa: dto.institucionEducativa.trim(),
        grado: dto.grado.trim(),
        confirmado: false,
        confirmationToken: createConfirmationToken(),
      },
    });

    const { uuid } = await this.finalizeCreate(created.id, created.uuid);

    return {
      ok: true,
      message: 'Registro recibido. Revisa tu correo para confirmar.',
      uuid,
      ...this.maybeDevConfirmationToken(created.confirmationToken),
    };
  }

  /** Public ELISA registration is retired; do not insert new `kind: elisa` rows. */
  async createElisa(_dto: ElisaDto): Promise<never> {
    throw new GoneException(
      'Este registro ya no está disponible. El formulario público de Evento ELISA está retirado.',
    );
  }

  async confirmByToken(token: string): Promise<RegistrationResult> {
    const registration = await this.prisma.registration.findUnique({
      where: { confirmationToken: token },
    });

    if (!registration) {
      throw new NotFoundException('Enlace de confirmación no válido.');
    }

    const displayName = [registration.nombre, registration.apellidoPaterno]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (registration.confirmado) {
      return {
        ok: true,
        alreadyConfirmed: true,
        message: 'Tu cuenta ya había sido confirmada previamente.',
        uuid: registration.uuid,
        redirect: `/boleto/${registration.uuid}`,
        nombre: displayName || registration.nombre,
      };
    }

    const updated = await this.prisma.registration.update({
      where: { id: registration.id },
      data: { confirmado: true },
    });

    // Legacy parity: after confirm, send gafete/boleto email with QR.
    await this.mail.enqueueBadge(updated.id);

    return {
      ok: true,
      message: '¡Registro confirmado!',
      uuid: updated.uuid,
      redirect: `/boleto/${updated.uuid}`,
      nombre: displayName || updated.nombre,
    };
  }

  async getByUuid(uuid: string) {
    const registration = await this.prisma.registration.findUnique({
      where: { uuid },
    });

    if (!registration) {
      throw new NotFoundException('Registro no encontrado.');
    }

    return registration;
  }

  /**
   * Estadístico for the admin page and the Excel report: totals, per-day
   * counts, and every registration with fecha y hora de registro
   * (America/Mexico_City).
   */
  async getEstadistico(): Promise<Estadistico> {
    const registrations = await this.prisma.registration.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        uuid: true,
        kind: true,
        nombre: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        email: true,
        telefono: true,
        empresa: true,
        institucionEducativa: true,
        ciudad: true,
        estado: true,
        confirmado: true,
        asistencias: true,
        lastScanAt: true,
        createdAt: true,
      },
    });

    const porTipo: Record<RegistrationKind, number> = {
      empresa: 0,
      estudiante: 0,
      elisa: 0,
    };
    let confirmados = 0;
    let escaneados = 0;
    let dentro = 0;
    const porDiaMap = new Map<string, number>();

    const rows: EstadisticoRow[] = registrations.map((r) => {
      porTipo[r.kind] += 1;
      if (r.confirmado) confirmados += 1;
      if (r.lastScanAt) escaneados += 1;
      dentro += r.asistencias;

      const fechaRegistro = formatFechaMx(r.createdAt);
      porDiaMap.set(fechaRegistro, (porDiaMap.get(fechaRegistro) ?? 0) + 1);

      return {
        uuid: r.uuid,
        tipo: r.kind,
        nombre: [r.nombre, r.apellidoPaterno, r.apellidoMaterno]
          .filter(Boolean)
          .join(' ')
          .trim(),
        email: r.email,
        telefono: r.telefono,
        procedencia:
          r.kind === 'estudiante' ? r.institucionEducativa : r.empresa,
        ciudad: r.ciudad,
        estado: r.estado,
        confirmado: r.confirmado,
        asistencias: r.asistencias,
        ultimoEscaneo: r.lastScanAt ? formatFechaHoraMx(r.lastScanAt) : null,
        createdAt: r.createdAt.toISOString(),
        fechaRegistro,
        horaRegistro: formatHoraMx(r.createdAt),
      };
    });

    // rows come newest-first; present días oldest-first.
    const porDia = Array.from(porDiaMap, ([fecha, total]) => ({
      fecha,
      total,
    })).reverse();

    return {
      generatedAt: new Date().toISOString(),
      timeZone: REPORT_TIME_ZONE,
      totals: {
        total: rows.length,
        ...porTipo,
        confirmados,
        pendientes: rows.length - confirmados,
        escaneados,
        dentro,
      },
      porDia,
      rows,
    };
  }

  /**
   * Fast ranked lookup for badge print desk (estadístico search).
   * Selects only columns needed for the result row + print link.
   */
  async lookupForPrint(q: string, signal?: AbortSignal) {
    const needle = q.trim();
    if (needle.length < 2) {
      throw new BadRequestException('Escribe al menos 2 caracteres.');
    }
    if (signal?.aborted) {
      throw new BadRequestException('Aborted');
    }

    const lower = needle.toLowerCase();
    const looksLikeEmail = needle.includes('@');
    const LOOKUP_TAKE = 40;
    const LOOKUP_RETURN = 20;

    const rows = await this.prisma.registration.findMany(
      {
        where: {
          OR: looksLikeEmail
            ? [
                { email: { contains: needle, mode: 'insensitive' } },
                { nombre: { contains: needle, mode: 'insensitive' } },
              ]
            : [
                { nombre: { contains: needle, mode: 'insensitive' } },
                { apellidoPaterno: { contains: needle, mode: 'insensitive' } },
                { apellidoMaterno: { contains: needle, mode: 'insensitive' } },
                { email: { contains: needle, mode: 'insensitive' } },
                { empresa: { contains: needle, mode: 'insensitive' } },
                {
                  institucionEducativa: {
                    contains: needle,
                    mode: 'insensitive',
                  },
                },
              ],
        },
        take: LOOKUP_TAKE,
        orderBy: { createdAt: 'desc' },
        select: {
          uuid: true,
          kind: true,
          nombre: true,
          apellidoPaterno: true,
          apellidoMaterno: true,
          email: true,
          empresa: true,
          institucionEducativa: true,
          confirmado: true,
        },
      },
      { signal },
    );

    if (signal?.aborted) {
      throw new BadRequestException('Aborted');
    }

    return rows
      .map((r) => {
        const nombre = [r.nombre, r.apellidoPaterno, r.apellidoMaterno]
          .filter(Boolean)
          .join(' ')
          .trim();
        const company = r.empresa || r.institucionEducativa || null;
        const nameL = nombre.toLowerCase();
        const emailL = r.email.toLowerCase();
        const companyL = (company || '').toLowerCase();
        let score = 0;
        if (nameL === lower || emailL === lower) score += 100;
        else if (nameL.startsWith(lower) || emailL.startsWith(lower)) score += 60;
        else if (nameL.includes(lower) || emailL.includes(lower)) score += 25;
        if (companyL === lower) score += 40;
        else if (companyL.startsWith(lower)) score += 25;
        else if (companyL.includes(lower)) score += 10;
        if (r.confirmado) score += 5;
        return {
          score,
          uuid: r.uuid,
          tipo: r.kind,
          nombre,
          email: r.email,
          empresa: company,
          confirmado: r.confirmado,
          secondary: [r.email, company].filter(Boolean).join(' · '),
        };
      })
      .sort((a, b) => b.score - a.score || a.nombre.localeCompare(b.nombre))
      .slice(0, LOOKUP_RETURN)
      .map(({ score: _score, ...row }) => row);
  }

  async getBadgeByUuid(uuid: string): Promise<BadgePreview> {
    const registration = await this.prisma.registration.findUnique({
      where: { uuid },
    });

    if (!registration) {
      throw new NotFoundException('Registro no encontrado.');
    }

    const fullName = [registration.nombre, registration.apellidoPaterno]
      .filter(Boolean)
      .join(' ')
      .trim();

    return this.badges.generatePreview({
      kind: registration.kind,
      nombre: fullName || registration.nombre,
      empresa: registration.empresa,
      cargo: registration.cargo,
      uuid: registration.uuid,
      qrPayload: registration.qrPayload,
    });
  }

  async getBadgePdfByUuid(uuid: string): Promise<{ buffer: Buffer; filename: string }> {
    const registration = await this.prisma.registration.findUnique({
      where: { uuid },
    });

    if (!registration) {
      throw new NotFoundException('Registro no encontrado.');
    }

    const fullName = [registration.nombre, registration.apellidoPaterno]
      .filter(Boolean)
      .join(' ')
      .trim();

    const input = {
      kind: registration.kind,
      nombre: fullName || registration.nombre,
      empresa: registration.empresa,
      cargo: registration.cargo,
      uuid: registration.uuid,
      qrPayload: registration.qrPayload,
    };
    const preview = await this.badges.generatePreview(input);
    const buffer = await this.badges.generateSimplePdf(input, preview);
    const safe = (fullName || registration.nombre || 'gafete')
      .replace(/[^\w\-]+/g, '_')
      .slice(0, 48);
    return {
      buffer,
      filename: `gafete-${safe}-${registration.uuid.slice(0, 8)}.pdf`,
    };
  }

  /**
   * Ops typeahead for gafete print. Prefer Postgres trigram/unaccent indexes;
   * fall back to ILIKE + in-memory rank if extensions are missing.
   */
  async searchRegistrations(
    q: string,
    limit?: number,
    kind?: string,
  ): Promise<{ q: string; results: RankedSearchHit[] }> {
    const raw = q.trim();
    const take = clampSearchLimit(limit);
    const kindFilter = parseKindFilter(kind);
    if (raw.length < SEARCH_MIN_CHARS) {
      return { q: raw, results: [] };
    }

    try {
      const results = await this.searchWithTrigram(raw, take, kindFilter);
      return { q: raw, results };
    } catch (err) {
      this.logger.warn(
        `Trigram search unavailable, using ILIKE fallback: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      const results = await this.searchWithIlikeFallback(raw, take, kindFilter);
      return { q: raw, results };
    }
  }

  private async searchWithTrigram(
    raw: string,
    take: number,
    kindFilter: RegistrationKind | null,
  ): Promise<RankedSearchHit[]> {
    const norm = normalizeQuery(raw);
    const digits = digitsOnly(raw);
    const kindSql =
      kindFilter == null
        ? Prisma.empty
        : Prisma.sql`AND r.kind = ${kindFilter}::"RegistrationKind"`;

    type Row = {
      uuid: string;
      kind: RegistrationKind;
      nombre: string;
      apellidoPaterno: string | null;
      apellidoMaterno: string | null;
      email: string;
      telefono: string | null;
      empresa: string | null;
      institucionEducativa: string | null;
      confirmado: boolean;
      legacyNumericId: number | null;
      match_kind: RankedSearchHit['matchKind'];
      score: number;
    };

    const rows = await this.prisma.$queryRaw<Row[]>(Prisma.sql`
      WITH q AS (
        SELECT
          ${raw}::text AS raw,
          ${norm}::text AS norm,
          ${digits}::text AS digits
      ),
      scored AS (
        SELECT
          r.uuid,
          r.kind,
          r.nombre,
          r."apellidoPaterno",
          r."apellidoMaterno",
          r.email,
          r.telefono,
          r.empresa,
          r."institucionEducativa",
          r.confirmado,
          r."legacyNumericId",
          CASE
            WHEN public.immutable_unaccent(lower(r.email)) = q.norm
              THEN 'exact_email'::text
            WHEN lower(r.uuid::text) = lower(q.raw)
              OR (r."qrPayload" IS NOT NULL AND r."qrPayload" = q.raw)
              OR (
                r."legacyNumericId" IS NOT NULL
                AND q.digits <> ''
                AND r."legacyNumericId"::text = q.digits
              )
              THEN 'exact_code'::text
            WHEN public.immutable_unaccent(lower(r.email)) LIKE q.norm || '%'
              THEN 'email_prefix'::text
            WHEN public.immutable_unaccent(
              lower(
                trim(
                  both
                  FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                )
              )
            ) LIKE q.norm || '%'
              OR public.immutable_unaccent(
                lower(
                  trim(
                    both
                    FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                  )
                )
              ) LIKE '% ' || q.norm || '%'
              THEN 'name_prefix'::text
            WHEN q.digits <> ''
              AND length(q.digits) >= 4
              AND regexp_replace(coalesce(r.telefono, ''), '\\D', '', 'g') LIKE '%' || q.digits || '%'
              THEN 'phone'::text
            WHEN public.immutable_unaccent(lower(coalesce(r.empresa, ''))) LIKE '%' || q.norm || '%'
              OR public.immutable_unaccent(lower(coalesce(r."institucionEducativa", ''))) LIKE '%' || q.norm || '%'
              THEN 'company'::text
            WHEN length(q.raw) >= 4 AND lower(r.uuid::text) LIKE '%' || lower(q.raw) || '%'
              THEN 'uuid_fragment'::text
            ELSE 'fuzzy_name'::text
          END AS match_kind,
          CASE
            WHEN public.immutable_unaccent(lower(r.email)) = q.norm THEN 1000
            WHEN lower(r.uuid::text) = lower(q.raw)
              OR (r."qrPayload" IS NOT NULL AND r."qrPayload" = q.raw)
              OR (
                r."legacyNumericId" IS NOT NULL
                AND q.digits <> ''
                AND r."legacyNumericId"::text = q.digits
              )
              THEN 950
            WHEN public.immutable_unaccent(lower(r.email)) LIKE q.norm || '%' THEN 900
            WHEN public.immutable_unaccent(
              lower(
                trim(
                  both
                  FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                )
              )
            ) LIKE q.norm || '%'
              OR public.immutable_unaccent(
                lower(
                  trim(
                    both
                    FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                  )
                )
              ) LIKE '% ' || q.norm || '%'
              THEN 700
            WHEN q.digits <> ''
              AND length(q.digits) >= 4
              AND regexp_replace(coalesce(r.telefono, ''), '\\D', '', 'g') LIKE '%' || q.digits || '%'
              THEN 650
            WHEN public.immutable_unaccent(lower(coalesce(r.empresa, ''))) LIKE '%' || q.norm || '%'
              OR public.immutable_unaccent(lower(coalesce(r."institucionEducativa", ''))) LIKE '%' || q.norm || '%'
              THEN 600
            WHEN length(q.raw) >= 4 AND lower(r.uuid::text) LIKE '%' || lower(q.raw) || '%'
              THEN 550
            ELSE greatest(
              0,
              round(
                similarity(
                  public.immutable_unaccent(
                    lower(
                      trim(
                        both
                        FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                      )
                    )
                  ),
                  q.norm
                ) * 400
              )::int
            )
          END AS score
        FROM registrations r
        CROSS JOIN q
        WHERE
          (1 = 1)
          ${kindSql}
          AND (
          lower(r.uuid::text) = lower(q.raw)
          OR (r."qrPayload" IS NOT NULL AND r."qrPayload" = q.raw)
          OR (
            r."legacyNumericId" IS NOT NULL
            AND q.digits <> ''
            AND r."legacyNumericId"::text = q.digits
          )
          OR public.immutable_unaccent(lower(r.email)) LIKE '%' || q.norm || '%'
          OR public.immutable_unaccent(
            lower(
              trim(
                both
                FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
              )
            )
          ) LIKE '%' || q.norm || '%'
          OR public.immutable_unaccent(lower(coalesce(r.empresa, ''))) LIKE '%' || q.norm || '%'
          OR public.immutable_unaccent(lower(coalesce(r."institucionEducativa", ''))) LIKE '%' || q.norm || '%'
          OR (
            q.digits <> ''
            AND length(q.digits) >= 4
            AND regexp_replace(coalesce(r.telefono, ''), '\\D', '', 'g') LIKE q.digits || '%'
          )
          OR (
            length(q.raw) >= 4
            AND lower(r.uuid::text) LIKE '%' || lower(q.raw) || '%'
          )
          OR (
            length(q.norm) >= 3
            AND public.immutable_unaccent(
              lower(
                trim(
                  both
                  FROM concat_ws(' ', r.nombre, r."apellidoPaterno", r."apellidoMaterno")
                )
              )
            ) % q.norm
          )
          )
      )
      SELECT *
      FROM scored
      WHERE score >= 280
      ORDER BY score DESC, nombre ASC
      LIMIT ${take}
    `);

    return rows.map((r) => ({
      uuid: r.uuid,
      kind: r.kind,
      nombre: [r.nombre, r.apellidoPaterno, r.apellidoMaterno]
        .filter(Boolean)
        .join(' ')
        .trim(),
      email: r.email,
      telefono: r.telefono,
      procedencia:
        r.kind === 'estudiante' ? r.institucionEducativa : r.empresa,
      confirmado: r.confirmado,
      legacyNumericId: r.legacyNumericId,
      matchKind: r.match_kind,
      score: Number(r.score),
    }));
  }

  private async searchWithIlikeFallback(
    raw: string,
    take: number,
    kindFilter: RegistrationKind | null,
  ): Promise<RankedSearchHit[]> {
    const norm = normalizeQuery(raw);
    const digits = digitsOnly(raw);
    const candidates = await this.prisma.registration.findMany({
      where: {
        ...(kindFilter ? { kind: kindFilter } : {}),
        OR: [
          { uuid: { contains: raw, mode: 'insensitive' } },
          { email: { contains: raw, mode: 'insensitive' } },
          { nombre: { contains: raw, mode: 'insensitive' } },
          { apellidoPaterno: { contains: raw, mode: 'insensitive' } },
          { apellidoMaterno: { contains: raw, mode: 'insensitive' } },
          { empresa: { contains: raw, mode: 'insensitive' } },
          { institucionEducativa: { contains: raw, mode: 'insensitive' } },
          ...(digits.length >= 4
            ? [{ telefono: { contains: digits } }]
            : []),
          ...(digits.length > 0 && /^\d+$/.test(digits)
            ? [{ legacyNumericId: Number.parseInt(digits, 10) }]
            : []),
        ],
      },
      take: Math.min(80, take * 4),
      orderBy: { createdAt: 'desc' },
      select: {
        uuid: true,
        kind: true,
        nombre: true,
        apellidoPaterno: true,
        apellidoMaterno: true,
        email: true,
        telefono: true,
        empresa: true,
        institucionEducativa: true,
        confirmado: true,
        legacyNumericId: true,
        qrPayload: true,
      },
    });

    const ranked: RankedSearchHit[] = [];
    for (const row of candidates) {
      const hit = rankRegistrationMatch(row, raw);
      if (!hit) continue;
      // Soft accent match when Prisma ILIKE already fetched rows
      if (
        hit.score < 280 &&
        !normalizeQuery(
          [row.nombre, row.apellidoPaterno, row.apellidoMaterno]
            .filter(Boolean)
            .join(' '),
        ).includes(norm)
      ) {
        continue;
      }
      ranked.push({
        uuid: row.uuid,
        kind: row.kind,
        nombre: [row.nombre, row.apellidoPaterno, row.apellidoMaterno]
          .filter(Boolean)
          .join(' ')
          .trim(),
        email: row.email,
        telefono: row.telefono,
        procedencia:
          row.kind === 'estudiante'
            ? row.institucionEducativa
            : row.empresa,
        confirmado: row.confirmado,
        legacyNumericId: row.legacyNumericId,
        matchKind: hit.matchKind,
        score: hit.score,
      });
    }

    ranked.sort((a, b) => b.score - a.score || a.nombre.localeCompare(b.nombre));
    return ranked.slice(0, take);
  }
}
