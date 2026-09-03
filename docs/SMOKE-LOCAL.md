# Smoke local — API tenant Host resolution

Fecha: 2026-09-03  
Repo: EXPERIENCEBT-app (main)  
Infra: `boletera-postgres` (:5434) + `boletera-redis` (:6379) healthy; seeds terror + demo ya aplicados.

## Env (sin tocar root `.env` de registro)

`apps/api/src/load-env.ts` carga candidatos con `dotenv` `override: true`. El `.env` raíz (`postgresql://...@localhost:5432/bd_pruebas`) **pisa** variables de shell y `apps/api/.env.local`.

Para este smoke:

1. Se escribió `apps/api/.env.local` con URLs de plataforma local (no secretos de prod).
2. Se **aparó** temporalmente el root `.env` → `.env.registro-parked-smoke` (restaurado al cerrar).
3. Claves mínimas en `.env.local` (dummies ≥32 chars):
   - `DATABASE_URL` / `DIRECT_DATABASE_URL` → `127.0.0.1:5434/boletera`
   - `REDIS_URL=redis://127.0.0.1:6379`
   - `JWT_SECRET`, `TICKET_QR_SECRET`, `INTERNAL_API_SECRET`
   - `CORS_ORIGIN` con localhost/127.0.0.1 :3000–3002
   - `NODE_ENV=development`, `API_PORT=4000`, `API_HOST=127.0.0.1`

Plantilla de referencia: `docker-compose.platform.yml` (servicio api) + `deploy/pumpkin-legacy/pumpkin.env.example`.

## Arranque

Pre-req: faltaba dist de workspace packages.

```
pnpm --filter @boletera/venue-engine build
pnpm --filter @boletera/validators build
pnpm --filter @boletera/api build
pnpm --filter @boletera/api start   # node dist/main.js
```

Log: `Boletera API running on 127.0.0.1:4000`

## Resultados `GET /api/v1/tenant/current`

| Host | HTTP | Resultado |
|------|------|-----------|
| `terror.experiencebt.com` | **200** | Casa del Terror / slug `terror` / customDomain `terror.experiencebt.com` |
| `taquilla.terror.experiencebt.com` | **200** | Mismo tenant terror (surface taquilla) |
| `admin.experiencebt.com` | **404** | `{"statusCode":404,"message":"Tenant not found",...}` (esperado) |
| `demo.experiencebt.com.mx` | **200** | FICTI / Tech Capital / slug `demo` |

### Bodies (curl)

**terror.experiencebt.com** — 200

```json
{"id":"cmtlr7s2l0000bf3csc855nqs","name":"Casa del Terror","slug":"terror","theme":{"id":"cmtlr7s380002bf3cck4ovf7t","organizationId":"cmtlr7s2l0000bf3csc855nqs","primaryColor":"#111111","secondaryColor":"#c0c0c0","logoUrl":null,"faviconUrl":null,"subdomain":"terror","customDomain":"terror.experiencebt.com"}}
```

**taquilla.terror.experiencebt.com** — 200

```json
{"id":"cmtlr7s2l0000bf3csc855nqs","name":"Casa del Terror","slug":"terror","theme":{"id":"cmtlr7s380002bf3cck4ovf7t","organizationId":"cmtlr7s2l0000bf3csc855nqs","primaryColor":"#111111","secondaryColor":"#c0c0c0","logoUrl":null,"faviconUrl":null,"subdomain":"terror","customDomain":"terror.experiencebt.com"}}
```

**admin.experiencebt.com** — 404

```json
{"statusCode":404,"message":"Tenant not found","correlationId":"1dca71eb-fee9-428f-be36-fce900fb34c1"}
```

**demo.experiencebt.com.mx** — 200

```json
{"id":"cmtlr7ts30000bff8tb0zf9s1","name":"FICTI / Tech Capital","slug":"demo","theme":{"id":"cmtlr888t0002bf8k0p3cc0uw","organizationId":"cmtlr7ts30000bff8tb0zf9s1","primaryColor":"#111111","secondaryColor":"#c0c0c0","logoUrl":null,"faviconUrl":null,"subdomain":"demo","customDomain":"demo.experiencebt.com.mx"}}
```

## Cleanup

- Proceso API detenido tras el smoke.
- Root `.env` restaurado desde `.env.registro-parked-smoke`.
- `apps/api/.env.local` queda en disco (local-only; no commit solicitado).
- Sin Hetzner. Sin commit.

## Notas

- Override de shell `DATABASE_URL=...` **no basta** mientras exista root `.env`: `load-env` lo vuelve a aplicar con `override: true`.
- Primer intento `pnpm --filter @boletera/api start` falló por `@boletera/venue-engine/dist` ausente; segundo por `dist/main.js` stale/ausente hasta `nest build`.