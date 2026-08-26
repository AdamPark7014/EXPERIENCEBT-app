import { Injectable } from '@nestjs/common';
import { Prisma, type RegistrationKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ScanFiltro } from './scan.dto';

/** Matches @registro/shared ScanResult — keep in sync. */
export interface ScanResult {
  ok: boolean;
  message: string;
  details?: string;
  tone: 'success' | 'error';
}

type RegistrationRow = {
  id: string;
  uuid: string;
  kind: RegistrationKind;
  legacyNumericId: number | null;
  nombre: string;
  apellidoPaterno: string | null;
  confirmado: boolean;
  asistencias: number;
  legacyPayload: Prisma.JsonValue | null;
};

/** Kind order for plain numeric legacy IDs — matches Flask escanear(). */
const LEGACY_KIND_ORDER: RegistrationKind[] = [
  'empresa',
  'elisa',
  'estudiante',
];

/** Live Zebra `tipo_filtro` tag → RegistrationKind. */
const FILTRO_TO_KIND: Record<Exclude<ScanFiltro, 'TODOS'>, RegistrationKind> = {
  ALUMNO: 'estudiante',
  EMPRESARIO: 'empresa',
  ELISA_CARRILLO: 'elisa',
};

function normalizeFiltro(raw?: string | null): ScanFiltro {
  const v = (raw ?? 'TODOS').trim().toUpperCase();
  if (v === 'ALUMNO' || v === 'EMPRESARIO' || v === 'ELISA_CARRILLO') return v;
  return 'TODOS';
}

function boletosLimit(legacyPayload: Prisma.JsonValue | null | undefined): number {
  if (!legacyPayload || typeof legacyPayload !== 'object' || Array.isArray(legacyPayload)) {
    return 1;
  }
  const n = Number((legacyPayload as Record<string, unknown>).boletos);
  if (n === 2) return 2;
  return 1;
}

@Injectable()
export class ScanService {
  constructor(private readonly prisma: PrismaService) {}

  /** Extract uuid from raw QR payload (full URL or bare uuid). Always trims. */
  parseUuid(code: string): string {
    const raw = (code ?? '').trim();
    if (!raw) return '';

    try {
      if (/^https?:\/\//i.test(raw)) {
        const url = new URL(raw);
        const segments = url.pathname.split('/').filter(Boolean);
        return segments.length ? segments[segments.length - 1]! : '';
      }
    } catch {
      // fall through — treat as plain code
    }

    // Path-like payload without scheme: .../validar/<uuid>
    if (raw.includes('/')) {
      const segments = raw.split('/').filter(Boolean);
      return segments.length ? segments[segments.length - 1]! : raw;
    }

    return raw;
  }

  /**
   * Legacy printed QRs: plain digits, or TAG-{id}
   * (EMPRESARIO-17, ELISA_CARRILLO-9, ALUMNO-42, …).
   */
  parseLegacy(
    code: string,
  ): { legacyNumericId: number; kind?: RegistrationKind } | null {
    const raw = (code ?? '').trim();
    if (!raw) return null;

    if (raw.includes('-')) {
      const partes = raw.split('-');
      const last = partes[partes.length - 1] ?? '';
      if (/^\d+$/.test(last) && partes.length >= 2) {
        const legacyNumericId = Number.parseInt(last, 10);
        // Join all but last so ELISA_CARRILLO-9 → tag ELISA_CARRILLO (not ELISA).
        const tag = partes.slice(0, -1).join('-').toUpperCase();
        if (tag === 'EMPRESARIO') return { legacyNumericId, kind: 'empresa' };
        if (tag === 'ELISA_CARRILLO')
          return { legacyNumericId, kind: 'elisa' };
        // ALUMNO / unknown TAG-{id} → estudiante (Flask else branch)
        return { legacyNumericId, kind: 'estudiante' };
      }
      return null;
    }

    if (/^\d+$/.test(raw)) {
      return { legacyNumericId: Number.parseInt(raw, 10) };
    }

    return null;
  }

  /**
   * Dual lookup: uuid (new badges) first, then legacyNumericId (already-printed QRs).
   */
  async findRegistration(code: string): Promise<RegistrationRow | null> {
    const uuidCandidate = this.parseUuid(code);
    if (uuidCandidate) {
      const byUuid = await this.prisma.registration.findUnique({
        where: { uuid: uuidCandidate },
      });
      if (byUuid) return byUuid;
    }

    const legacy =
      this.parseLegacy(code) ??
      (uuidCandidate && uuidCandidate !== code.trim()
        ? this.parseLegacy(uuidCandidate)
        : null);
    if (!legacy) return null;

    if (legacy.kind) {
      return this.prisma.registration.findFirst({
        where: {
          legacyNumericId: legacy.legacyNumericId,
          kind: legacy.kind,
        },
      });
    }

    for (const kind of LEGACY_KIND_ORDER) {
      const row = await this.prisma.registration.findFirst({
        where: { legacyNumericId: legacy.legacyNumericId, kind },
      });
      if (row) return row;
    }

    return null;
  }

  /**
   * Smoke (no unit tests):
   * - empty / whitespace code → { ok:false, message:'Código inválido', tone:'error' }
   * - unknown uuid → Código inválido
   * - legacy numeric / TAG-id → resolve via legacyNumericId when imported
   * - !confirmado → Registro no confirmado
   * - filtro door mismatch → Acceso denegado (tipo no permitido)
   * - modo entrada (default): first confirmado scan → Entrada registrada; at/over boletos limit → Ya registrado
   * - modo salida: asistencias>=1 → Salida registrada (decrement); else → Sin entrada previa
   * - URL or path payload → parse last segment as uuid
   */
  async scan(
    code: string,
    modo: 'entrada' | 'salida' = 'entrada',
    filtro?: string | null,
  ): Promise<ScanResult> {
    const trimmed = (code ?? '').trim();
    if (!trimmed) {
      return { ok: false, message: 'Código inválido', tone: 'error' };
    }

    const registration = await this.findRegistration(trimmed);

    if (!registration) {
      return { ok: false, message: 'Código inválido', tone: 'error' };
    }

    if (!registration.confirmado) {
      return { ok: false, message: 'Registro no confirmado', tone: 'error' };
    }

    const door = normalizeFiltro(filtro);
    if (door !== 'TODOS') {
      const expectedKind = FILTRO_TO_KIND[door];
      if (registration.kind !== expectedKind) {
        return {
          ok: false,
          message: 'Acceso denegado',
          details: `Este boleto no corresponde a ${door.replace(/_/g, ' ')}.`,
          tone: 'error',
        };
      }
    }

    const displayName = [registration.nombre, registration.apellidoPaterno]
      .filter(Boolean)
      .join(' ')
      .trim();

    const now = new Date();
    const maxEntradas = boletosLimit(registration.legacyPayload);

    if (modo === 'salida') {
      if (registration.asistencias < 1) {
        return {
          ok: false,
          message: 'Sin entrada previa',
          details: displayName || undefined,
          tone: 'error',
        };
      }

      await this.prisma.registration.update({
        where: { id: registration.id },
        data: {
          asistencias: { decrement: 1 },
          lastScanAt: now,
        },
      });

      return {
        ok: true,
        message: 'Salida registrada',
        details: displayName || undefined,
        tone: 'success',
      };
    }

    const atLimit = registration.asistencias >= maxEntradas;

    // Recount on every attempt; success only while under boletos / 1 limit.
    await this.prisma.registration.update({
      where: { id: registration.id },
      data: {
        asistencias: atLimit
          ? { increment: 1 }
          : registration.asistencias + 1,
        lastScanAt: now,
      },
    });

    if (atLimit) {
      return {
        ok: false,
        message: 'Ya registrado (entrada previa)',
        details: displayName
          ? `${displayName} (${registration.asistencias}/${maxEntradas})`
          : undefined,
        tone: 'error',
      };
    }

    return {
      ok: true,
      message: 'Entrada registrada',
      details: displayName
        ? `${displayName} (${registration.asistencias + 1}/${maxEntradas})`
        : undefined,
      tone: 'success',
    };
  }
}
