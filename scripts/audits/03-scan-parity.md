# Audit 03 — Scan / QR parity (legacy Flask ↔ Nest + ScannerPanel)

**Date:** 2026-07-30  
**Scope:** `backend/app.py` `escanear()`, `apps/api/src/scan/*`, `apps/web/components/scanner/ScannerPanel.tsx`  
**Deploy:** none (audit + local fix only)

## Verdict

**FAIL (critical) — mitigated in-repo**

The new scanner accepted only UUID / `/validar/:uuid` payloads. Already-printed legacy badges encode **numeric** `idAlumno` / `idEmpresario` / `idUsuario` (plain or tagged). Those scans would return “Código inválido”.

**Mitigation applied (this change set):**

- Additive Prisma column `legacyNumericId Int?` + composite unique `(kind, legacyNumericId)` — migration `20260731010000_legacy_numeric_id` (init left untouched)
- Dual lookup in `ScanService`: UUID first, then legacy numeric / `TAG-id`
- `import-legacy.ts` copies source PK → `legacyNumericId`

Without a successful import that populates `legacyNumericId`, dual lookup still cannot resolve old printed QRs.

---

## Old QR payload

| Source | Payload written into QR | Example |
|--------|-------------------------|---------|
| Alumno confirm (`generar_bytes_qr(idAlumno)`) | plain integer | `42` |
| Empresario / generic confirm (`generar_bytes_qr(id_reg)`) | plain integer | `17` |
| PDF gafete Elisa | `ELISA_CARRILLO-{idUsuario}` | `ELISA_CARRILLO-9` |
| PDF gafete generic (`crear_pdf_gafete`) | `{tipo_usuario}-{id_usuario}` | `EMPRESARIO-17` |

**Lookup in old `escanear()`:**

1. If payload contains `-` and trailing segment is digits → parse tag + id  
   - `EMPRESARIO` → `Empresario`  
   - `ELISA_CARRILLO` → `eventlisa`  
   - else → `Alumno`
2. Else if whole payload is digits → try Empresario → Elisa → Alumno (same numeric id can exist in more than one table)

## New QR payload

| Source | Payload |
|--------|---------|
| `RegistrationsService.buildQrPayload` | `{PUBLIC_APP_URL}/validar/{uuid}` |
| Badge preview | `qrPayload` or bare `uuid` |

**Migration impact for already-printed badges**

- Physical/PDF badges printed from Flask will **not** contain the new UUID URL.
- Cutover must either:
  1. Re-print / re-email badges with the new URL, **or**
  2. Import legacy rows with `legacyNumericId` set and keep dual lookup forever for those badges.
- Recommendation: always store `legacyNumericId` on import; optionally keep a one-off map `legacyNumericId+kind → uuid` for support.

---

## Entrada / salida modes

| | Old | New |
|--|-----|-----|
| Entrada | Default `modo=entrada`; increments `asistencias` if `< 1` | Default `modo=entrada`; first confirmed scan succeeds (`asistencias` set/incremented); duplicate error (still recounts) |
| Salida | UI toggle; decrements `asistencias` if `> 0` | **FIXED** — `ScanDto.modo` + `ScannerPanel` Entrada/Salida toggle; `asistencias>=1` → `Salida registrada` (decrement); never entered → `Sin entrada previa` |

**FIXED (this change set):**

- Optional `modo: 'entrada' | 'salida'` on `POST /api/scan` (and form posts `/escanear` / `/validar`); default `entrada`
- Entrada keeps prior behavior (first success / duplicate deny)
- Salida does not require a separate “unused” flag — only `asistencias >= 1`
- `ScannerPanel` toggle mirrors legacy Zebra UI and sends `modo` in the JSON body

---

## Duplicate handling

| | Old (entrada) | New |
|--|---------------|-----|
| First scan (`asistencias == 0`) | Success; `asistencias += 1` | Success; `asistencias = 1`, set `lastScanAt` |
| Later scans | Error “LÍMITE ALCANZADO”; **does not** increment | Error “Ya registrado (entrada previa)”; **still increments** `asistencias` (recount) |

Both treat duplicates as error tone / deny UI. New behavior counts repeat scans in DB; old froze at 1.

---

## Sound feedback

| | Old | New |
|--|-----|-----|
| Success | WebAudio sine 880 Hz, 0.15s | `useBeep` — same |
| Error | WebAudio sawtooth 150 Hz, 0.25s | `useBeep` — same |
| Trigger | `responder_escaneo` on result page load | `ScannerPanel` after API response |

**PASS** for tone parity.

---

## Field names: `qr_data` vs `code` vs `qr_input`

| Layer | Field |
|-------|-------|
| Old HTML form | `name="qr_data"`, DOM `id="qr_input"` |
| Old POST | `request.form.get('qr_data')` |
| New `ScannerPanel` | controlled input `id/name="qr_input"`; JSON body `{ code }` via `postJson('/scan', { code })` |
| New `POST /api/scan` | DTO `code` (required) |
| New `POST /escanear` / `POST /validar` | Accepts `code` **or** `qr_input` **or** `qr_data` (`extractCode`) |

Legacy form posts to `/escanear` with `qr_data` are accepted by the Nest controller. The React panel uses `code` only (OK for SPA).

---

## Critical FAIL detail — legacy numeric IDs

**Before fix:** `ScanService.scan` → `parseUuid` → `findUnique({ uuid })` only.  
Numeric `42` or `EMPRESARIO-17` never matched.

**After fix (required for cutover):**

1. Try UUID / URL last-segment lookup.
2. Else parse legacy: plain digits or `TAG-{id}`.
3. Resolve `Registration` by `legacyNumericId` (+ `kind` when tag implies it; plain digits try `empresa` → `elisa` → `estudiante`).

**Schema:** additive `legacyNumericId Int?` — do **not** rewrite `20260731000000_init`; migration `20260731010000_legacy_numeric_id`.

**Import:** `prisma/import-legacy.ts` must SELECT legacy PKs and write `legacyNumericId`. Rows imported before this column remain unscannable by old QR until backfilled.

---

## Checklist

| Item | Status |
|------|--------|
| Accept new `/validar/:uuid` | PASS |
| Accept legacy plain numeric IDs | FAIL → fixed via dual lookup + `legacyNumericId` |
| Accept legacy `TAG-id` payloads | FAIL → fixed (tag → kind) |
| Import maps legacy PK → `legacyNumericId` | Required; script updated |
| Entrada duplicate deny | PASS (message differs) |
| Salida mode | **FIXED** — API `modo` + ScannerPanel toggle |
| Beep success/error | PASS |
| Field alias `qr_data` / `qr_input` / `code` on form POSTs | PASS |

**Overall:** critical FAIL on legacy QR acceptance; remediation landed locally (schema + service + import). Re-run legacy import (or backfill) before relying on already-printed badges. Do not deploy from this audit alone.
