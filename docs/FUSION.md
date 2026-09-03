# Fusión registro + PUMPKIN

Este repo es **ExperienceBT**: cabeza de marca y producto. El motor de boletera es una copia del monorepo **PUMPKIN** (pnpm + turbo). El sistema de gafetes/registro queda al lado, no mezclado con los workspaces npm viejos.

## Dónde vive cada cosa

| Pieza | Ruta | Notas |
|--------|------|--------|
| Registro (gafetes) | `apps/registro-api`, `apps/registro-web`, `packages/registro-shared` | Nest/Next del registro. Paquete shared: `@registro/shared`. |
| Plataforma (PUMPKIN) | `apps/{api,web,admin,taquilla,worker}`, `packages/*` (salvo `registro-shared`) | Ticketing. Root usa **pnpm** (`packageManager` pnpm@10). |
| Compose registro (viejo) | `docker-compose.yml` | No sobrescribir. Sigue siendo el stack DO/gafetes. |
| Compose plataforma (local) | `docker-compose.platform.yml` | Copia PUMPKIN. No usar `docker compose` a secas si eso apunta al yaml de registro. |
| Compose terror (Hetzner) | `deploy/experiencebt-platform.yml` | Traefik / terror / taquilla / manager. |

## Corporate

`apps/corporate` (`@experiencebt/corporate`, puerto 3010) es el sitio de marca ExperienceBT (B/N/plata); no es el storefront de eventos en `apps/web`.

## Cómo trabajar

- **Plataforma:** `pnpm` en la raíz. Workspaces `apps/*` y `packages/*`. Turbo en `turbo.json` (`tasks`, no `pipeline`).
- **No uses** los scripts npm workspaces del `package.json` antiguo (`npm run dev --workspace=apps/api`, etc.) para apps de plataforma: `apps/api` y `apps/web` ahora son PUMPKIN, no gafetes.
- **Registro en local:** no hay script root `dev:registro` (rompería el modelo: el root ya no es npm workspaces). Desde cada app, o con pnpm filter:

```bash
pnpm --filter registro-api dev
pnpm --filter registro-web dev
```

- Seed terror (cuando exista el script en `@boletera/database`): `pnpm db:seed:terror`.

## Qué no tocar en esta fusión

- `_brand_from_flask/`
- `docker-compose.yml` (y variantes viejas del registro referenciadas en `infra/`)
- Volúmenes Postgres en DigitalOcean
- Cutover de apex / `admin.experiencebt.*` hasta la fase 8 del plan (`docs/PLATAFORMA.md`)
