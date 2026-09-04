/**
 * Import legacy Flask tables into `registrations`.
 * Does NOT drop or alter the old tables.
 *
 * CRITICAL: stores `legacyNumericId` (old integer PK) so printed badges that
 * encode `EMPRESARIO-{id}` / `ALUMNO-{id}` / `ELISA_CARRILLO-{id}` / bare digits
 * keep working via ScanService fallback. Without this field, old QRs break.
 *
 * Also stores dropped empresa CRM/address fields (and alumno multi-email leftovers)
 * in nullable JSON `legacyPayload` so analytics/export still have the data after
 * the new forms no longer collect those columns.
 *
 * Usage (from apps/api):
 *   npm run prisma:import-legacy
 *   npm run prisma:import-legacy -- --dry-run
 *   npm run prisma:import-legacy -- --sync                 # refresh confirmado/asistencias/qrPayload (+ payload if NULL)
 *   npm run prisma:import-legacy -- --backfill-payload     # fill NULL legacyPayload on existing rows
 *   npm run prisma:import-legacy -- --skip-elisa           # skip Registro_elisaCarrillo (org demo / non-Elisa)
 *   SKIP_ELISA=1 npm run prisma:import-legacy             # same as --skip-elisa
 *   npm run prisma:import-legacy -- --dry-run --sync
 *   npm run prisma:import-legacy -- --backfill-payload --dry-run
 */
import { randomUUID } from 'crypto';
import { resolve } from 'path';
import { Prisma, PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: resolve(__dirname, '../../../.env') });
loadEnv();

const dryRun = process.argv.includes('--dry-run');
/** When set, re-apply confirmado/asistencias/qrPayload for rows matched by legacyNumericId. */
const syncExisting = process.argv.includes('--sync');
/** Fill NULL legacyPayload on rows already imported without the soft bag. */
const backfillPayload = process.argv.includes('--backfill-payload');
/**
 * Skip Registro_elisaCarrillo → kind elisa. Required for org-demo imports;
 * Elisa path remains available when this flag/env is unset.
 */
const skipElisa =
  process.argv.includes('--skip-elisa') ||
  process.env.SKIP_ELISA === '1';

type LegacyEmpresa = {
  idEmpresario: number;
  Nombre: string | null;
  ApellidoPaterno: string | null;
  ApellidoMaterno: string | null;
  Correo: string | null;
  Telefono: string | null;
  Empresa: string | null;
  Cargo: string | null;
  Ciudad: string | null;
  CodigoPostal: string | null;
  PosicionEmpresa: string | null;
  AreaResponsabilidad: string | null;
  ProductosInteres: string[] | null;
  LadaPais: string | null;
  Pais: string | null;
  CalleNumero: string | null;
  SectorIndustria: string[] | null;
  NumEmpleados: string | null;
  DecisionesCompra: string | null;
  Presupuesto: string | null;
  TiempoInversion: string | null;
  confirmado: boolean | null;
  asistencias: number | null;
};

type LegacyAlumno = {
  idAlumno: number;
  Nombre: string | null;
  Correo: string[] | string | null;
  confirmado: boolean | null;
  asistencias: number | null;
};

type LegacyElisa = {
  idUsuario: number;
  Nombre: string | null;
  Correo: string | null;
  Telefono: string | null;
  CodigoPostal: string | null;
  confirmado: boolean | null;
  asistencias: number | null;
};

type ImportStats = {
  source: string;
  kind: string;
  found: number;
  inserted: number;
  synced: number;
  skippedDuplicate: number;
  skippedInvalid: number;
};

type BackfillStats = {
  source: string;
  kind: string;
  candidates: number;
  updated: number;
  skippedEmpty: number;
};

type LegacyPayload = Record<string, unknown>;

const LEGACY_QR_TAG: Record<string, string> = {
  empresa: 'EMPRESARIO',
  estudiante: 'ALUMNO',
  elisa: 'ELISA_CARRILLO',
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function firstEmail(value: string[] | string | null | undefined): string | null {
  if (value == null) return null;
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string' && v.trim());
    return first ? normalizeEmail(first) : null;
  }
  if (typeof value === 'string' && value.trim()) {
    return normalizeEmail(value);
  }
  return null;
}

function allEmails(value: string[] | string | null | undefined): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .filter((v): v is string => typeof v === 'string')
      .map((v) => normalizeEmail(v))
      .filter(Boolean);
  }
  if (typeof value === 'string' && value.trim()) {
    return [normalizeEmail(value)];
  }
  return [];
}

function asString(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

/** Preserve Postgres/Flask boolean fidelity (null → false matches Flask default). */
function asBool(value: unknown): boolean {
  if (value === true || value === false) return value;
  if (value == null) return false;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 't' || v === 'true' || v === '1') return true;
    if (v === 'f' || v === 'false' || v === '0' || v === '') return false;
  }
  return Boolean(value);
}

/** Preserve non-negative attendance counts (null → 0 matches Flask default). */
function asInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function asPositiveInt(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Keep only defined/non-empty soft fields so JSON stays compact. */
function compactPayload(parts: LegacyPayload): LegacyPayload | null {
  const out: LegacyPayload = {};
  for (const [key, value] of Object.entries(parts)) {
    if (value == null) continue;
    if (typeof value === 'string' && !value.trim()) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

function legacyQrPayload(kind: string, legacyNumericId: number): string {
  const tag = LEGACY_QR_TAG[kind] ?? kind.toUpperCase();
  return `${tag}-${legacyNumericId}`;
}

function empresaPayload(
  source: string,
  legacyNumericId: number,
  row: Pick<
    LegacyEmpresa,
    | 'LadaPais'
    | 'Pais'
    | 'CalleNumero'
    | 'SectorIndustria'
    | 'NumEmpleados'
    | 'DecisionesCompra'
    | 'Presupuesto'
    | 'TiempoInversion'
  >,
): LegacyPayload | null {
  return compactPayload({
    sourceTable: source,
    sourcePk: { idEmpresario: legacyNumericId },
    LadaPais: asString(row.LadaPais),
    Pais: asString(row.Pais),
    CalleNumero: asString(row.CalleNumero),
    SectorIndustria: asStringArray(row.SectorIndustria),
    NumEmpleados: asString(row.NumEmpleados),
    DecisionesCompra: asString(row.DecisionesCompra),
    Presupuesto: asString(row.Presupuesto),
    TiempoInversion: asString(row.TiempoInversion),
  });
}

function alumnoPayload(
  source: string,
  legacyNumericId: number,
  correos: string[],
): LegacyPayload | null {
  return compactPayload({
    sourceTable: source,
    sourcePk: { idAlumno: legacyNumericId },
    correos: correos.length > 1 ? correos : undefined,
    correosExtra: correos.length > 1 ? correos.slice(1) : undefined,
  });
}

function elisaPayload(
  source: string,
  legacyNumericId: number,
): LegacyPayload | null {
  return compactPayload({
    sourceTable: source,
    sourcePk: { idUsuario: legacyNumericId },
  });
}

async function tableExists(
  prisma: PrismaClient,
  tableName: string,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ${tableName}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

async function emailKindExists(
  prisma: PrismaClient,
  email: string,
  kind: string,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT COUNT(*)::bigint AS n
    FROM "registrations"
    WHERE lower(trim(email)) = ${email}
      AND kind = CAST(${kind} AS "RegistrationKind")
  `;
  return Number(rows[0]?.n ?? 0n) > 0;
}

async function legacyIdExists(
  prisma: PrismaClient,
  kind: string,
  legacyNumericId: number,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT COUNT(*)::bigint AS n
    FROM "registrations"
    WHERE kind = CAST(${kind} AS "RegistrationKind")
      AND "legacyNumericId" = ${legacyNumericId}
  `;
  return Number(rows[0]?.n ?? 0n) > 0;
}

async function updateLegacyPayload(
  prisma: PrismaClient,
  kind: string,
  legacyNumericId: number,
  legacyPayload: LegacyPayload | null,
): Promise<number> {
  if (legacyPayload == null) return 0;
  const payloadJson = JSON.stringify(legacyPayload);
  const result = await prisma.$executeRaw`
    UPDATE "registrations"
    SET
      "legacyPayload" = ${payloadJson}::jsonb,
      "updatedAt" = NOW()
    WHERE kind = CAST(${kind} AS "RegistrationKind")
      AND "legacyNumericId" = ${legacyNumericId}
      AND "legacyPayload" IS NULL
  `;
  return Number(result);
}

async function syncRegistrationByLegacyId(
  prisma: PrismaClient,
  data: {
    kind: string;
    legacyNumericId: number;
    confirmado: boolean;
    asistencias: number;
    legacyPayload?: LegacyPayload | null;
  },
): Promise<number> {
  const qrPayload = legacyQrPayload(data.kind, data.legacyNumericId);
  const payloadJson =
    data.legacyPayload == null ? null : JSON.stringify(data.legacyPayload);

  // Always refresh door-critical counters; only fill legacyPayload when still NULL.
  return prisma.$executeRaw`
    UPDATE "registrations"
    SET
      "confirmado" = ${data.confirmado},
      "asistencias" = ${data.asistencias},
      "qrPayload" = ${qrPayload},
      "legacyPayload" = CASE
        WHEN "legacyPayload" IS NULL AND ${payloadJson}::text IS NOT NULL
          THEN ${payloadJson}::jsonb
        ELSE "legacyPayload"
      END,
      "updatedAt" = NOW()
    WHERE kind = CAST(${data.kind} AS "RegistrationKind")
      AND "legacyNumericId" = ${data.legacyNumericId}
  `;
}

async function insertRegistration(
  prisma: PrismaClient,
  data: {
    kind: string;
    email: string;
    nombre: string;
    legacyNumericId: number;
    apellidoPaterno?: string | null;
    apellidoMaterno?: string | null;
    telefono?: string | null;
    cargo?: string | null;
    empresa?: string | null;
    ciudad?: string | null;
    codigoPostal?: string | null;
    posicionEmpresa?: string | null;
    areaResponsabilidad?: string | null;
    productosInteres?: string[];
    confirmado: boolean;
    asistencias: number;
    legacyPayload?: LegacyPayload | null;
  },
): Promise<void> {
  const id = randomUUID();
  const uuid = randomUUID();
  const productos = data.productosInteres ?? [];
  const qrPayload = legacyQrPayload(data.kind, data.legacyNumericId);
  const payloadJson =
    data.legacyPayload == null ? null : JSON.stringify(data.legacyPayload);

  // Parameterized insert via $executeRaw — never touches legacy tables.
  await prisma.$executeRaw`
    INSERT INTO "registrations" (
      "id",
      "uuid",
      "kind",
      "legacyNumericId",
      "email",
      "nombre",
      "apellidoPaterno",
      "apellidoMaterno",
      "telefono",
      "cargo",
      "empresa",
      "ciudad",
      "codigoPostal",
      "posicionEmpresa",
      "areaResponsabilidad",
      "productosInteres",
      "confirmado",
      "qrPayload",
      "asistencias",
      "legacyPayload",
      "createdAt",
      "updatedAt"
    ) VALUES (
      ${id},
      ${uuid},
      CAST(${data.kind} AS "RegistrationKind"),
      ${data.legacyNumericId},
      ${data.email},
      ${data.nombre},
      ${data.apellidoPaterno ?? null},
      ${data.apellidoMaterno ?? null},
      ${data.telefono ?? null},
      ${data.cargo ?? null},
      ${data.empresa ?? null},
      ${data.ciudad ?? null},
      ${data.codigoPostal ?? null},
      ${data.posicionEmpresa ?? null},
      ${data.areaResponsabilidad ?? null},
      ${productos.length
        ? Prisma.sql`ARRAY[${Prisma.join(productos)}]::text[]`
        : Prisma.sql`ARRAY[]::text[]`},
      ${data.confirmado},
      ${qrPayload},
      ${data.asistencias},
      ${payloadJson == null
        ? Prisma.sql`NULL`
        : Prisma.sql`${payloadJson}::jsonb`},
      NOW(),
      NOW()
    )
  `;
}

async function importEmpresarios(prisma: PrismaClient): Promise<ImportStats> {
  const source = 'Registro_Empresarios';
  const kind = 'empresa';
  const stats: ImportStats = {
    source,
    kind,
    found: 0,
    inserted: 0,
    synced: 0,
    skippedDuplicate: 0,
    skippedInvalid: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<LegacyEmpresa[]>(Prisma.sql`
    SELECT
      "idEmpresario",
      "Nombre",
      "ApellidoPaterno",
      "ApellidoMaterno",
      "Correo",
      "Telefono",
      "Empresa",
      "Cargo",
      "Ciudad",
      "CodigoPostal",
      "PosicionEmpresa",
      "AreaResponsabilidad",
      "ProductosInteres",
      "LadaPais",
      "Pais",
      "CalleNumero",
      "SectorIndustria",
      "NumEmpleados",
      "DecisionesCompra",
      "Presupuesto",
      "TiempoInversion",
      "confirmado",
      "asistencias"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  stats.found = rows.length;

  for (const row of rows) {
    const email = firstEmail(row.Correo);
    const nombre = asString(row.Nombre);
    const legacyNumericId = asPositiveInt(row.idEmpresario);
    if (!email || !nombre || legacyNumericId == null) {
      stats.skippedInvalid += 1;
      continue;
    }

    const legacyPayload = empresaPayload(source, legacyNumericId, row);
    const byLegacy = await legacyIdExists(prisma, kind, legacyNumericId);
    if (byLegacy) {
      if (syncExisting) {
        if (!dryRun) {
          await syncRegistrationByLegacyId(prisma, {
            kind,
            legacyNumericId,
            confirmado: asBool(row.confirmado),
            asistencias: asInt(row.asistencias),
            legacyPayload,
          });
        }
        stats.synced += 1;
      } else {
        stats.skippedDuplicate += 1;
      }
      continue;
    }

    if (await emailKindExists(prisma, email, kind)) {
      stats.skippedDuplicate += 1;
      continue;
    }

    if (!dryRun) {
      await insertRegistration(prisma, {
        kind,
        email,
        nombre,
        legacyNumericId,
        apellidoPaterno: asString(row.ApellidoPaterno),
        apellidoMaterno: asString(row.ApellidoMaterno),
        telefono: asString(row.Telefono),
        empresa: asString(row.Empresa),
        cargo: asString(row.Cargo),
        ciudad: asString(row.Ciudad),
        codigoPostal: asString(row.CodigoPostal),
        posicionEmpresa: asString(row.PosicionEmpresa),
        areaResponsabilidad: asString(row.AreaResponsabilidad),
        productosInteres: asStringArray(row.ProductosInteres),
        confirmado: asBool(row.confirmado),
        asistencias: asInt(row.asistencias),
        legacyPayload,
      });
    }
    stats.inserted += 1;
  }

  return stats;
}

async function importAlumnos(prisma: PrismaClient): Promise<ImportStats> {
  const source = 'Registro_Alumnos';
  const kind = 'estudiante';
  const stats: ImportStats = {
    source,
    kind,
    found: 0,
    inserted: 0,
    synced: 0,
    skippedDuplicate: 0,
    skippedInvalid: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<LegacyAlumno[]>(Prisma.sql`
    SELECT
      "idAlumno",
      "Nombre",
      "Correo",
      "confirmado",
      "asistencias"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  stats.found = rows.length;

  for (const row of rows) {
    const emails = allEmails(row.Correo);
    const email = emails[0] ?? null;
    const nombre = asString(row.Nombre);
    const legacyNumericId = asPositiveInt(row.idAlumno);
    if (!email || !nombre || legacyNumericId == null) {
      stats.skippedInvalid += 1;
      continue;
    }

    const legacyPayload = alumnoPayload(source, legacyNumericId, emails);
    const byLegacy = await legacyIdExists(prisma, kind, legacyNumericId);
    if (byLegacy) {
      if (syncExisting) {
        if (!dryRun) {
          await syncRegistrationByLegacyId(prisma, {
            kind,
            legacyNumericId,
            confirmado: asBool(row.confirmado),
            asistencias: asInt(row.asistencias),
            legacyPayload,
          });
        }
        stats.synced += 1;
      } else {
        stats.skippedDuplicate += 1;
      }
      continue;
    }

    if (await emailKindExists(prisma, email, kind)) {
      stats.skippedDuplicate += 1;
      continue;
    }

    if (!dryRun) {
      await insertRegistration(prisma, {
        kind,
        email,
        nombre,
        legacyNumericId,
        confirmado: asBool(row.confirmado),
        asistencias: asInt(row.asistencias),
        legacyPayload,
      });
    }
    stats.inserted += 1;
  }

  return stats;
}

async function importElisa(prisma: PrismaClient): Promise<ImportStats> {
  const source = 'Registro_elisaCarrillo';
  const kind = 'elisa';
  const stats: ImportStats = {
    source,
    kind,
    found: 0,
    inserted: 0,
    synced: 0,
    skippedDuplicate: 0,
    skippedInvalid: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<LegacyElisa[]>(Prisma.sql`
    SELECT
      "idUsuario",
      "Nombre",
      "Correo",
      "Telefono",
      "CodigoPostal",
      "confirmado",
      "asistencias"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  stats.found = rows.length;

  for (const row of rows) {
    const email = firstEmail(row.Correo);
    const nombre = asString(row.Nombre);
    const legacyNumericId = asPositiveInt(row.idUsuario);
    if (!email || !nombre || legacyNumericId == null) {
      stats.skippedInvalid += 1;
      continue;
    }

    const legacyPayload = elisaPayload(source, legacyNumericId);
    const byLegacy = await legacyIdExists(prisma, kind, legacyNumericId);
    if (byLegacy) {
      if (syncExisting) {
        if (!dryRun) {
          await syncRegistrationByLegacyId(prisma, {
            kind,
            legacyNumericId,
            confirmado: asBool(row.confirmado),
            asistencias: asInt(row.asistencias),
            legacyPayload,
          });
        }
        stats.synced += 1;
      } else {
        stats.skippedDuplicate += 1;
      }
      continue;
    }

    if (await emailKindExists(prisma, email, kind)) {
      stats.skippedDuplicate += 1;
      continue;
    }

    if (!dryRun) {
      await insertRegistration(prisma, {
        kind,
        email,
        nombre,
        legacyNumericId,
        telefono: asString(row.Telefono),
        codigoPostal: asString(row.CodigoPostal),
        confirmado: asBool(row.confirmado),
        asistencias: asInt(row.asistencias),
        legacyPayload,
      });
    }
    stats.inserted += 1;
  }

  return stats;
}

function logStats(stats: ImportStats): void {
  const insertVerb = dryRun ? 'would insert' : 'inserted';
  const syncVerb = dryRun ? 'would sync' : 'synced';
  console.log(
    `[${stats.source} → kind=${stats.kind}] found=${stats.found}, ${insertVerb}=${stats.inserted}, ${syncVerb}=${stats.synced}, skippedDuplicate=${stats.skippedDuplicate}, skippedInvalid=${stats.skippedInvalid}`,
  );
}

function logBackfill(stats: BackfillStats): void {
  const verb = dryRun ? 'would update' : 'updated';
  console.log(
    `[backfill ${stats.source} → kind=${stats.kind}] candidates=${stats.candidates}, ${verb}=${stats.updated}, skippedEmpty=${stats.skippedEmpty}`,
  );
}

async function backfillEmpresaPayloads(
  prisma: PrismaClient,
): Promise<BackfillStats> {
  const source = 'Registro_Empresarios';
  const kind = 'empresa';
  const stats: BackfillStats = {
    source,
    kind,
    candidates: 0,
    updated: 0,
    skippedEmpty: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<LegacyEmpresa[]>(Prisma.sql`
    SELECT
      "idEmpresario",
      "LadaPais",
      "Pais",
      "CalleNumero",
      "SectorIndustria",
      "NumEmpleados",
      "DecisionesCompra",
      "Presupuesto",
      "TiempoInversion"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  for (const row of rows) {
    const legacyNumericId = asPositiveInt(row.idEmpresario);
    if (legacyNumericId == null) continue;
    stats.candidates += 1;

    const legacyPayload = empresaPayload(source, legacyNumericId, row);
    if (legacyPayload == null) {
      stats.skippedEmpty += 1;
      continue;
    }

    if (!dryRun) {
      stats.updated += await updateLegacyPayload(
        prisma,
        kind,
        legacyNumericId,
        legacyPayload,
      );
    } else {
      stats.updated += 1;
    }
  }

  return stats;
}

async function backfillAlumnoPayloads(
  prisma: PrismaClient,
): Promise<BackfillStats> {
  const source = 'Registro_Alumnos';
  const kind = 'estudiante';
  const stats: BackfillStats = {
    source,
    kind,
    candidates: 0,
    updated: 0,
    skippedEmpty: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<LegacyAlumno[]>(Prisma.sql`
    SELECT "idAlumno", "Correo"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  for (const row of rows) {
    const legacyNumericId = asPositiveInt(row.idAlumno);
    if (legacyNumericId == null) continue;
    stats.candidates += 1;

    const emails = allEmails(row.Correo);
    const legacyPayload =
      alumnoPayload(source, legacyNumericId, emails) ??
      compactPayload({
        sourceTable: source,
        sourcePk: { idAlumno: legacyNumericId },
      });

    if (legacyPayload == null) {
      stats.skippedEmpty += 1;
      continue;
    }

    if (!dryRun) {
      stats.updated += await updateLegacyPayload(
        prisma,
        kind,
        legacyNumericId,
        legacyPayload,
      );
    } else {
      stats.updated += 1;
    }
  }

  return stats;
}

async function backfillElisaPayloads(
  prisma: PrismaClient,
): Promise<BackfillStats> {
  const source = 'Registro_elisaCarrillo';
  const kind = 'elisa';
  const stats: BackfillStats = {
    source,
    kind,
    candidates: 0,
    updated: 0,
    skippedEmpty: 0,
  };

  if (!(await tableExists(prisma, source))) {
    console.log(`[skip] Table "${source}" does not exist`);
    return stats;
  }

  const rows = await prisma.$queryRaw<Array<{ idUsuario: number }>>(Prisma.sql`
    SELECT "idUsuario"
    FROM ${Prisma.raw(`"${source}"`)}
  `);

  for (const row of rows) {
    const legacyNumericId = asPositiveInt(row.idUsuario);
    if (legacyNumericId == null) continue;
    stats.candidates += 1;

    const legacyPayload = elisaPayload(source, legacyNumericId);
    if (legacyPayload == null) {
      stats.skippedEmpty += 1;
      continue;
    }

    if (!dryRun) {
      stats.updated += await updateLegacyPayload(
        prisma,
        kind,
        legacyNumericId,
        legacyPayload,
      );
    } else {
      stats.updated += 1;
    }
  }

  return stats;
}

async function main(): Promise<void> {
  if (backfillPayload) {
    console.log(
      dryRun
        ? 'Legacy payload backfill (DRY RUN) — no writes will be made'
        : 'Legacy payload backfill — filling NULL legacyPayload on existing rows',
    );

    const prisma = new PrismaClient();
    try {
      if (skipElisa) {
        console.log(
          '[skip-elisa] Skipping backfill for Registro_elisaCarrillo (flag --skip-elisa or SKIP_ELISA=1)',
        );
      }
      const results = [
        await backfillEmpresaPayloads(prisma),
        await backfillAlumnoPayloads(prisma),
        ...(skipElisa ? [] : [await backfillElisaPayloads(prisma)]),
      ];
      for (const stats of results) {
        logBackfill(stats);
      }
      const total = results.reduce((sum, s) => sum + s.updated, 0);
      console.log(
        dryRun
          ? `Done (dry-run). Would touch up to ${total} legacyPayload rows.`
          : `Done. Updated ${total} rows with legacyPayload.`,
      );
    } finally {
      await prisma.$disconnect();
    }
    return;
  }

  const modeParts = [
    dryRun ? 'DRY RUN' : 'WRITE',
    syncExisting
      ? 'SYNC existing by legacyNumericId'
      : 'insert-only for new rows',
    skipElisa ? 'SKIP elisa' : null,
  ].filter(Boolean);
  console.log(
    `Legacy import (${modeParts.join(' + ')}) — old tables untouched`,
  );

  const prisma = new PrismaClient();
  try {
    if (skipElisa) {
      console.log(
        '[skip-elisa] Skipping importElisa / Registro_elisaCarrillo (flag --skip-elisa or SKIP_ELISA=1)',
      );
    }
    const results = [
      await importEmpresarios(prisma),
      await importAlumnos(prisma),
      ...(skipElisa ? [] : [await importElisa(prisma)]),
    ];

    for (const stats of results) {
      logStats(stats);
    }

    const totalInserted = results.reduce((sum, s) => sum + s.inserted, 0);
    const totalSynced = results.reduce((sum, s) => sum + s.synced, 0);
    const totalFound = results.reduce((sum, s) => sum + s.found, 0);
    const totalInvalid = results.reduce((sum, s) => sum + s.skippedInvalid, 0);
    console.log(
      dryRun
        ? `Done (dry-run). Would insert ${totalInserted}, would sync ${totalSynced} of ${totalFound} legacy rows.`
        : `Done. Inserted ${totalInserted}, synced ${totalSynced} of ${totalFound} legacy rows.`,
    );
    if (totalInvalid > 0) {
      console.log(
        `Warning: skippedInvalid=${totalInvalid} (missing email, nombre, or PK).`,
      );
    }
    console.log(
      'Note: legacyNumericId is required for old printed QR badges to remain scannable.',
    );
    console.log(
      'Note: dropped empresa CRM/address fields land in legacyPayload (JSON); qr_code binary is not copied.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
