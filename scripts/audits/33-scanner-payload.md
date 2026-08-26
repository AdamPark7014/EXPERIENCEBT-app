# 33 — Scanner POST payload (`code` / `modo` vs `codigo`)

**Date:** 2026-07-31  
**Source:** `C:/Users/adpoz/OneDrive/Documentos/SOFTWARE/Registro-eventos-app`  
**Build host tree:** `C:/dev/Registro-eventos-app`  
**Mode:** VERIFY (+ sync) — **no deploy**

---

## Question

Does `apps/web` `POST /api/scan` body use `code` + `modo` matching Nest `ScanDto`, or the wrong field `codigo`?

---

## Contract (Nest)

`apps/api/src/scan/scan.dto.ts` — `ScanDto`:

| Field | Required | Values |
|-------|----------|--------|
| `code` | yes (`@IsString` `@IsNotEmpty`) | trimmed string (UUID URL, bare UUID, or legacy QR) |
| `modo` | optional | `'entrada' \| 'salida'` (default `'entrada'`) |

Controller: `POST /api/scan` → `scanService.scan(dto.code, dto.modo ?? 'entrada')`.

A body with `codigo` (and no `code`) would fail validation (`code` missing).

---

## Client evidence

### `ScannerPanel.tsx`

`runScan` calls:

```ts
await postJson<ScanApiResult>('/scan', {
  code,
  modo: currentModo,
});
```

- Path resolves via `getApiBase()` → `/api` + `/scan` → **`POST /api/scan`**
- Body keys: **`code`**, **`modo`** — not `codigo`
- `rg codigo` under `apps/web/components/scanner` and `apps/web/lib/api.ts`: **no matches**

### `lib/api.ts`

`postJson` JSON-stringifies the caller-supplied body as-is. No rename / alias layer. Field names are entirely owned by `ScannerPanel`.

---

## Cross-tree hashes (pre-sync check)

| File | OneDrive SHA-256 | `C:/dev` SHA-256 | Match |
|------|------------------|------------------|-------|
| `apps/web/components/scanner/ScannerPanel.tsx` | `18CB811F…0BE6` | `18CB811F…0BE6` | yes |
| `apps/web/lib/api.ts` | `3D7918D3…7EF7` | `3D7918D3…7EF7` | yes |
| `apps/api/src/scan/scan.dto.ts` | `A47BD69A…D0B` | `A47BD69A…D0B` | yes |

---

## Fix applied?

**None required.** Payload already matches `ScanDto`. No `codigo` → `code` rename was needed.

---

## Sync

| Step | Result |
|------|--------|
| `robocopy` OneDrive → `C:/dev/Registro-eventos-app` | **OK** (exit 3 = copied + extras; no failure) |
| Excluded | `node_modules`, `.git`, `.next`, `dist`, `coverage` |
| Deploy | **none** |

---

## Verdict

**PASS** — web scanner POST body uses `{ code, modo }` aligned with Nest `ScanDto`. Both workspaces synced; no code change and no deploy.
