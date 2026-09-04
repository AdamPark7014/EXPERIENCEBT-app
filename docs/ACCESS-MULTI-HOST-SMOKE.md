# Smoke checklist — access control multi-host

Rama: `cursor/access-multi-host`. **Sin cutover DNS** de demo/panel/apex/admin.

Adam policies (deben valer en **terror**, **demo** y **panel/registro**):

| Capacidad | Quién |
|-----------|--------|
| Scan, zones CRUD, devices, live ops, latency | INTERNAL ops only (`ADMIN`/`OWNER`/`MANAGER`/`SCANNER`/…) |
| Informes / CSV·XLSX de accesos | Ops **y** `PROMOTER` |
| ENTRY/EXIT + capacity + reentry | API `POST /access/scan` + `currentlyInside` |
| Escáner PDA/móvil | `/scanner` (manager.*) |
| Gafete search + print 5×8 | `panel` / registro-web desk |

---

## Inventory (main vs cursor/*)

### Already on main (antes de este worktree)

- `access-entry-exit-rules`, `access-scan-auth`, `access-zones-crud`, `scanner-zone-seed`
- `surface-brand-hydrate`, terror UX (manager/taquilla/storefront), `print-lookup-fast`, `pwa-ops-harden`
- Seeds AccessZone terror + demo (`seed-lib/access-zones`)

### Brought into `cursor/access-multi-host` (este turno)

- Live ops `/access` + `GET /metrics/access/live`
- Devices `/access-control/devices` + `GET/POST /admin/terminals`
- Scan reports API `GET /access/reports/scans` (+ filters)
- Scanner ENTRY/EXIT UX (PDA)
- Capacity deny on ENTRY when zone full
- DEMO FICTI brand (`data-brand=demo`) + hosts allowlist (no DNS cutover)
- Nav **Control de accesos** + RBAC (PROMOTER → informes only)
- Registro: search util + `/buscar-gafete` / `/gafetes` + badge 5×8 + trgm migration
- Taquilla ticket face 5×8

### Siguen fuera / parcial (siguiente)

- Merge limpio de ramas hermanas enteras (`access-analytics-reports` UI completa, latency branch tip, etc.) — piezas clave ya cableadas
- DNS cutover demo/panel — **no** en este turno

---

## Hosts a verificar

| Host | Brand esperado | Superficie |
|------|----------------|------------|
| `manager.terror.experiencebt.com.mx` | Casa del Terror (`data-brand=terror`) | event_manager |
| `taquilla.terror.experiencebt.com.mx` | Casa del Terror | event_boxoffice |
| `terror.experiencebt.com.mx` | Casa del Terror storefront | event_storefront |
| `manager.demo.experiencebt.com.mx` | FICTI Demo (`data-brand=demo`) | event_manager |
| `demo.experiencebt.com.mx` | FICTI Demo | legacy_demo |
| `panel.experiencebt.com.mx` | FICTI Demo chrome | legacy_panel → registro desk |

CORS: `isExperienceSurfaceOrigin` ya acepta cualquier host bajo `experiencebt.com(.mx)` cuyo `parseExperienceHost` ≠ `unknown`.

`next.config` `allowedOrigins` incluye demo/panel (+ terror) en admin/web/taquilla — **sin** cambiar DNS.

---

## Checklist — terror (manager)

1. Login ops en `manager.terror…` → sidebar **Control de accesos** (Live, Escáner, Zonas, Dispositivos, Informes).
2. `/scanner`: toggle ENTRY/EXIT, PDA-friendly; deny “ya dentro”; zone picker si hay seed.
3. `/access-zones`: CRUD (PROMOTER no debe mutar).
4. `/access`: live KPIs (presencia / flujo); polling ~15s.
5. `/access-control/devices`: listar/registrar terminal + heartbeat.
6. `/access/reports`: KPIs; descarga CSV/XLSX vía API reports.
7. Login **PROMOTER**: solo **Informes de acceso**; no escáner/zonas/dispositivos/live.
8. `POST /access/scan` sin `ticket:scan` → 403.

## Checklist — demo (manager.demo / demo)

1. Host `manager.demo…` o `demo…` → wordmark **FICTI · DEMO**, `data-brand=demo` (B/N/plata).
2. Misma nav Control de accesos + RBAC que terror.
3. Seed zones General/VIP (o Acreditación/VIP) visibles en picker.
4. Informes PROMOTER OK; ops scan OK.

## Checklist — panel / registro (gafetes)

1. Migración registro: `apps/registro-api` → `20260904140000_registration_search_trgm`.
2. `GET /api/registrations/search?q=…` typeahead slim (ver `.ai/SMOKE-GAFETES-SEARCH.md`).
3. UI `/buscar-gafete` o `/gafetes`: debounce, IMPRIMIR → PDF 5×8.
4. Badge PDF: 360×576 pts, nombre grande + QR.

## Checklist — taquilla print

1. Taquilla terror: impresión face 5×8 (Chrome) vs thermal 80mm aparte.
2. Brand printHeader terror / demo según host.

---

## Comandos útiles

```bash
# API access report (ops/promoter)
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$API/access/reports/scans?organizationId=$ORG&format=csv" -o scans.csv

# Live metrics
curl -sS -H "Authorization: Bearer $TOKEN" \
  "$API/metrics/access/live?organizationId=$ORG"

# Gafete search
curl -sS -H "x-scan-key: $SCAN_API_KEY" \
  "http://localhost:4001/api/registrations/search?q=garcia&limit=20"
```

Detalle gafetes: `.ai/SMOKE-GAFETES-SEARCH.md`  
SOP acceso: `docs/ACCESS-CONTROL.md` · zonas: `docs/ACCESS-ZONES.md`
