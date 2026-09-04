/**
 * Pure helpers for registration ops search (gafete print typeahead).
 * Accent/case folding mirrors Postgres immutable_unaccent + lower.
 */

export const SEARCH_LIMIT_DEFAULT = 20;
export const SEARCH_LIMIT_MAX = 20;
export const SEARCH_MIN_CHARS = 2;

export type SearchMatchKind =
  | 'exact_code'
  | 'exact_email'
  | 'email_prefix'
  | 'name_prefix'
  | 'phone'
  | 'company'
  | 'uuid_fragment'
  | 'fuzzy_name';

export type RankedSearchHit = {
  uuid: string;
  kind: string;
  nombre: string;
  email: string;
  telefono: string | null;
  procedencia: string | null;
  confirmado: boolean;
  legacyNumericId: number | null;
  matchKind: SearchMatchKind;
  score: number;
};

/** Strip combining marks so "García" ≈ "garcia". */
export function foldAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeQuery(raw: string): string {
  return foldAccents(raw).trim().toLowerCase();
}

export function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function clampSearchLimit(limit?: number): number {
  if (limit == null || !Number.isFinite(limit)) return SEARCH_LIMIT_DEFAULT;
  return Math.min(SEARCH_LIMIT_MAX, Math.max(1, Math.floor(limit)));
}

/**
 * Rank a candidate against a query (used in unit tests + Prisma fallback).
 * Higher score wins. Order of tiers matches the SQL CASE in searchRegistrations.
 */
export function rankRegistrationMatch(
  row: {
    uuid: string;
    email: string;
    nombre: string;
    apellidoPaterno?: string | null;
    apellidoMaterno?: string | null;
    telefono?: string | null;
    empresa?: string | null;
    institucionEducativa?: string | null;
    legacyNumericId?: number | null;
    qrPayload?: string | null;
    kind: string;
  },
  queryRaw: string,
): { matchKind: SearchMatchKind; score: number } | null {
  const raw = queryRaw.trim();
  if (raw.length < SEARCH_MIN_CHARS) return null;

  const norm = normalizeQuery(raw);
  const digits = digitsOnly(raw);
  const fullName = [row.nombre, row.apellidoPaterno, row.apellidoMaterno]
    .filter(Boolean)
    .join(' ')
    .trim();
  const nameNorm = normalizeQuery(fullName);
  const emailNorm = normalizeQuery(row.email);
  const companyNorm = normalizeQuery(
    row.kind === 'estudiante'
      ? row.institucionEducativa ?? ''
      : row.empresa ?? '',
  );
  const phoneDigits = digitsOnly(row.telefono ?? '');

  // Rank: exact email > code/uuid > name prefix > fuzzy (+ phone/company helpers).
  if (emailNorm === norm) {
    return { matchKind: 'exact_email', score: 1000 };
  }

  if (
    row.uuid.toLowerCase() === raw.toLowerCase() ||
    (row.qrPayload && row.qrPayload === raw) ||
    (row.legacyNumericId != null &&
      digits.length > 0 &&
      String(row.legacyNumericId) === digits)
  ) {
    return { matchKind: 'exact_code', score: 950 };
  }

  if (emailNorm.startsWith(norm)) {
    return { matchKind: 'email_prefix', score: 900 };
  }

  const nameTokens = nameNorm.split(/\s+/).filter(Boolean);
  if (
    nameNorm.startsWith(norm) ||
    nameTokens.some((token) => token.startsWith(norm))
  ) {
    return { matchKind: 'name_prefix', score: 700 };
  }

  if (digits.length >= 4 && phoneDigits.startsWith(digits)) {
    return { matchKind: 'phone', score: 650 };
  }

  if (companyNorm.includes(norm) && norm.length >= 2) {
    return { matchKind: 'company', score: 600 };
  }

  if (row.uuid.toLowerCase().includes(raw.toLowerCase()) && raw.length >= 4) {
    return { matchKind: 'uuid_fragment', score: 550 };
  }

  // Lightweight fuzzy: subsequence (typos / missing accents already folded).
  const fuzzy = subsequenceScore(nameNorm, norm);
  if (fuzzy != null && fuzzy >= 0.35) {
    return { matchKind: 'fuzzy_name', score: Math.round(300 + fuzzy * 200) };
  }

  if (emailNorm.includes(norm) || nameNorm.includes(norm)) {
    return { matchKind: 'fuzzy_name', score: 320 };
  }

  return null;
}

/** Fraction of needle chars found in order inside haystack (0–1). */
function subsequenceScore(haystack: string, needle: string): number | null {
  if (!needle || !haystack) return null;
  let hi = 0;
  let matched = 0;
  for (const ch of needle) {
    const found = haystack.indexOf(ch, hi);
    if (found === -1) return null;
    matched += 1;
    hi = found + 1;
  }
  const coverage = matched / Math.max(haystack.length, needle.length);
  const density = matched / (hi || 1);
  return Math.min(1, coverage * 0.55 + density * 0.45);
}
