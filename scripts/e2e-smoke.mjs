#!/usr/bin/env node
/**
 * E2E smoke: health → estudiante register → confirm → scan (code) →
 * duplicate scan fail → optional modo salida.
 * Requires API on API_BASE_URL (default http://localhost:4000).
 * confirmationToken is not returned by register; script loads it via Prisma + DATABASE_URL.
 * If the API is unreachable, exits 0 with a SKIP message (local-only smoke).
 *
 * Usage: node scripts/e2e-smoke.mjs
 * Exit 0 on success or skip; non-zero on any failure after connect.
 */

import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const require = createRequire(join(ROOT, 'package.json'));

const BASE_URL = (process.env.API_BASE_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
);
const FETCH_TIMEOUT_MS = Number(process.env.E2E_TIMEOUT_MS ?? 10_000);

function fail(step, detail) {
  console.error(`FAIL [${step}]: ${detail}`);
  process.exit(1);
}

function ok(step, detail = '') {
  console.log(`OK   [${step}]${detail ? ` ${detail}` : ''}`);
}

function skip(reason) {
  console.log(`SKIP [e2e-smoke]: ${reason}`);
  process.exit(0);
}

function loadEnv() {
  try {
    const dotenv = require('dotenv');
    dotenv.config({ path: join(ROOT, '.env') });
    dotenv.config({ path: join(ROOT, 'apps', 'api', '.env') });
  } catch {
    // dotenv optional if env already set
  }
}

/** Pull confirmationToken from a registration response if ever exposed. */
function tokenFromResponse(body) {
  if (!body || typeof body !== 'object') return null;
  return (
    body.confirmationToken ||
    body.confirmation_token ||
    body.token ||
    null
  );
}

function scanHeaders() {
  const key = (process.env.SCAN_API_KEY ?? '').trim();
  return key ? { 'x-scan-key': key } : {};
}

/** Nest ScanDto expects `code` (not uuid / qr_data). Optional `modo`: entrada|salida. */
function scanBody(code, modo) {
  const body = { code };
  if (modo) body.modo = modo;
  return body;
}

async function fetchJson(path, options = {}) {
  const { softSkip = false, headers: extraHeaders, ...fetchOptions } = options;
  const url = `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...scanHeaders(),
        ...extraHeaders,
      },
    });
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { res, body, url };
  } catch (err) {
    const reason =
      err?.name === 'AbortError'
        ? `timeout after ${FETCH_TIMEOUT_MS}ms`
        : err?.cause?.code === 'ECONNREFUSED' || err?.code === 'ECONNREFUSED'
          ? 'connection refused'
          : err?.message ?? String(err);
    // Soft-skip only on first connect (health); callers pass softSkip for that.
    if (softSkip) {
      return { res: null, body: null, url, connectError: reason };
    }
    fail('connect', `${url} — ${reason}`);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchConfirmationToken(uuid) {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    fail(
      'token',
      'confirmationToken not in API response and DATABASE_URL is unset',
    );
  }

  let PrismaClient;
  try {
    ({ PrismaClient } = require('@prisma/client'));
  } catch (err) {
    fail(
      'token',
      `cannot load @prisma/client (${err.message}). Run npm install and prisma generate from repo root.`,
    );
  }

  const prisma = new PrismaClient();
  try {
    const row = await prisma.registration.findUnique({
      where: { uuid },
      select: { confirmationToken: true },
    });
    if (!row?.confirmationToken) {
      fail('token', `no confirmationToken in DB for uuid=${uuid}`);
    }
    return row.confirmationToken;
  } catch (err) {
    fail('token', `prisma lookup failed: ${err.message}`);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function run() {
  loadEnv();
  console.log(`E2E smoke against ${BASE_URL}`);

  // 1) Health — soft-skip if API not listening
  {
    const { res, body, connectError } = await fetchJson('/health', {
      softSkip: true,
    });
    if (connectError) {
      skip(
        `API not reachable at ${BASE_URL} (${connectError}). Start local API (npm run dev:api) or set API_BASE_URL; no remote/prod required.`,
      );
    }
    if (!res.ok) {
      fail('health', `HTTP ${res.status} ${JSON.stringify(body)}`);
    }
    if (!body || body.ok !== true) {
      fail(
        'health',
        `expected { ok: true, … }, got ${JSON.stringify(body)} (db/redis may be down)`,
      );
    }
    ok('health', JSON.stringify(body));
  }

  // 2) Register estudiante
  const email = `e2e.smoke.${Date.now()}.${randomUUID().slice(0, 8)}@example.com`;
  let uuid;
  let registerBody;
  {
    const payload = {
      email,
      nombre: 'E2E',
      apellidoPaterno: 'Smoke',
      telefono: '5512345678',
    };
    const { res, body } = await fetchJson('/api/registrations/estudiante', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    registerBody = body;
    if (res.status !== 201 && res.status !== 200) {
      fail(
        'register',
        `HTTP ${res.status} ${JSON.stringify(body)} (email=${email})`,
      );
    }
    if (!body?.ok || !body?.uuid) {
      fail('register', `expected ok+uuid, got ${JSON.stringify(body)}`);
    }
    uuid = body.uuid;
    ok('register', `uuid=${uuid} email=${email}`);
  }

  // 3) Confirm (token from response or Prisma)
  let token = tokenFromResponse(registerBody);
  if (token) {
    ok('token', 'from API response');
  } else {
    token = await fetchConfirmationToken(uuid);
    ok('token', 'from Prisma (confirmationToken)');
  }

  {
    const { res, body } = await fetchJson(
      `/api/registrations/confirm/${encodeURIComponent(token)}`,
    );
    if (!res.ok) {
      fail('confirm', `HTTP ${res.status} ${JSON.stringify(body)}`);
    }
    if (!body?.ok) {
      fail('confirm', `expected ok, got ${JSON.stringify(body)}`);
    }
    ok('confirm', body.message ?? '');
  }

  // 4) First scan — POST /api/scan { "code": "<uuid>" } (modo defaults to entrada)
  {
    const { res, body } = await fetchJson('/api/scan', {
      method: 'POST',
      body: JSON.stringify(scanBody(uuid)),
    });
    if (!res.ok) {
      fail('scan', `HTTP ${res.status} ${JSON.stringify(body)}`);
    }
    if (!body?.ok || body.tone !== 'success') {
      fail('scan', `expected first scan success, got ${JSON.stringify(body)}`);
    }
    ok('scan', body.message ?? '');
  }

  // 5) Duplicate entrada — expect fail (ok:false)
  {
    const { res, body } = await fetchJson('/api/scan', {
      method: 'POST',
      body: JSON.stringify(scanBody(uuid)),
    });
    if (!res.ok) {
      fail('scan-dup', `HTTP ${res.status} ${JSON.stringify(body)}`);
    }
    if (body?.ok !== false) {
      fail(
        'scan-dup',
        `expected duplicate scan ok:false, got ${JSON.stringify(body)}`,
      );
    }
    ok('scan-dup', body.message ?? '');
  }

  // 6) Optional modo salida — { code, modo: 'salida' } after entrada(s)
  {
    const { res, body } = await fetchJson('/api/scan', {
      method: 'POST',
      body: JSON.stringify(scanBody(uuid, 'salida')),
    });
    if (!res.ok) {
      fail('scan-salida', `HTTP ${res.status} ${JSON.stringify(body)}`);
    }
    if (!body?.ok || body.tone !== 'success') {
      fail(
        'scan-salida',
        `expected salida success, got ${JSON.stringify(body)}`,
      );
    }
    ok('scan-salida', body.message ?? '');
  }

  console.log('E2E smoke passed.');
}

run().catch((err) => {
  fail('uncaught', err?.stack ?? String(err));
});
