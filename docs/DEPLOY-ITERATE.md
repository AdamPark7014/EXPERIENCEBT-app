# Deploy iterate — rebuild / push / recreate (Hetzner)

Fast loop for **manager / taquilla / web / api** on the live terror stack.
**No DNS cutover. No Traefik recreate. No nexara ACME. No GoDaddy.**

VPS: `5.78.215.109` SSH `:2222`  
Compose on server: `/opt/experiencebt/experiencebt-platform.yml`  
Services: `db`, `redis`, `api`, `worker`, `web`, `manager`, `taquilla` (+ `corporate` profile)

## Copias de regreso: solo una por parte (Adam, 26-12-2026)

Al guardar una copia nueva en el servidor se elimina la anterior de esa misma parte (API, panel, taquilla, tienda).
Sustituye al máximo de 2 del 13-12. Solo copias de ExperienceBT; nunca volúmenes, bases ni otros proyectos.

1. Copia la anterior a la PC (`C:\dev\datos\respaldos-servidor`) y compara sus capas con las del servidor.
2. Etiqueta lo que está en vivo como `antes-<commit nuevo>`.
3. Comprueba que ningún contenedor usa la anterior y quítala con `docker rmi`, sin `-f` ni `prune`. Tiene dos etiquetas
   (`antes-…` y la de su commit): hasta quitar las dos no se libera espacio.

## Inefficiencies this doc / scripts fix

| Pain | Fix |
|------|-----|
| Parallel `docker/build.ps1` races on root `.dockerignore` | Exclusive `docker/.build.lock`; builds must be **sequential** |
| `pwsh -File … -Images @(a,b)` → 2nd item steals `-SshKey` | `-Images` is a **comma string**; or `-Preset frontends` |
| Full 5-image save every UI tweak | `-Preset frontends` → only web+admin+taquilla |
| Opaque remote recreate | `remote-recreate.sh --dry-run` then named services |
| API still on env-scrub overlay | Clean image rebuild path below (Adam SSH once) |

## 0) Dry-run first (safe)

```powershell
# From repo root — builds nothing; shows push plan
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends -DryRun

# Build plan + push dry-run (will build if you omit care — use -DryRunPush after build)
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends
# After images exist locally:
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images "experiencebt-admin:latest,experiencebt-taquilla:latest" -DryRun
```

On VPS (after `push-to-hetzner.ps1` has synced scripts):

```bash
cd /opt/experiencebt
bash scripts/remote-recreate.sh --dry-run manager taquilla web
```

## 1) Fast frontend loop (manager / taquilla / web)

Laptop — **sequential** builds (lock-enforced):

```powershell
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends -Push
```

Equivalent manual (do **not** start these in three terminals at once):

```powershell
./docker/build.ps1 -Dockerfile docker/web.Dockerfile -Tag experiencebt-feria-web:latest -BuildArgs @{
  NEXT_PUBLIC_API_URL = "https://terror.experiencebt.com.mx/api/v1"
  NEXT_PUBLIC_WEB_URL = "https://terror.experiencebt.com.mx"
}
./docker/build.ps1 -Dockerfile docker/admin.Dockerfile -Tag experiencebt-admin:latest -BuildArgs @{
  NEXT_PUBLIC_ADMIN_API_URL = "https://terror.experiencebt.com.mx/api/v1"
}
./docker/build.ps1 -Dockerfile docker/taquilla.Dockerfile -Tag experiencebt-taquilla:latest -BuildArgs @{
  NEXT_PUBLIC_API_URL = "https://terror.experiencebt.com.mx/api/v1"
}

# Comma list — NOT @(…) across nested pwsh
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Images "experiencebt-feria-web:latest,experiencebt-admin:latest,experiencebt-taquilla:latest"
```

VPS recreate (Traefik untouched):

```bash
cd /opt/experiencebt
bash scripts/remote-recreate.sh --dry-run manager taquilla web
bash scripts/remote-recreate.sh manager taquilla web
```

Smoke:

- https://manager.terror.experiencebt.com.mx  
- https://taquilla.terror.experiencebt.com.mx  
- https://terror.experiencebt.com.mx  

## 2) API limpia — drop overlay / entrypoint-clean

### Why the overlay existed

Older API images could bake a leftover `apps/api/.env.local` into `/app`.  
`load-env.ts` used to call dotenv with `override: true`, so that file **beat** Compose `DATABASE_URL`.

Mitigation on the VPS was a one-shot Cmd / `entrypoint-clean` that deleted `/app/.env*` before `node dist/main.js`.

### Already fixed in repo (no overlay needed after rebuild)

1. `apps/api/src/load-env.ts` — `override = process.env.NODE_ENV !== 'production'` (Compose wins in prod).
2. `docker/api.Dockerfile` runner — `RUN rm -f .env .env.local .env.*` before `USER boletera`.
3. `docker/.dockerignore` — excludes `apps/api/.env.local`.

### Adam action (one SSH session — no Traefik)

```powershell
# Laptop
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset api -Push
# Sync scripts/compose templates if remote-recreate.sh is missing on VPS:
pwsh -File deploy/scripts/push-to-hetzner.ps1
```

```bash
# VPS
cd /opt/experiencebt
# Confirm image has no .env.local layer (optional):
docker run --rm --entrypoint sh experiencebt-api:latest -c 'ls -la /app/.env* 2>/dev/null || echo NONE'
bash scripts/remote-recreate.sh --dry-run api
bash scripts/remote-recreate.sh api
# Expect default Cmd ["node","dist/main.js"] — not rm -f /app/.env…
docker inspect ebt-api --format '{{json .Config.Cmd}}'
curl -fsS https://terror.experiencebt.com.mx/api/v1/health
```

If `/opt/experiencebt/experiencebt-platform.yml` still has a `command:` scrub under `api:`, **remove that `command:` block** on the VPS (or re-scp compose from repo — current repo compose has no scrub) and recreate `api` again. Do **not** restart `traefik-main`.

## 3) Sync scripts to VPS

`push-to-hetzner.ps1` copies compose, `.env.example`, `remote-up.sh`, README.  
It now also copies `remote-recreate.sh`. Re-run after pulling this branch:

```powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
```

## 4) Still requires Adam (not automated here)

| Item | Why |
|------|-----|
| Approve / run real `-Push` + remote recreate | Touches live terror containers |
| SSH key for DigitalOcean dump | `scripts/dump-gafetes-do.ps1` |
| Traefik / nexara ACME | Out of scope — never from these scripts |
| DNS / apex / `admin.` cutover | Fase 9 |
| MP tokens / rotate seed passwords | Secrets |
| Confirm VPS compose has no API `command:` overlay | One-time inspect |

## Scripts map

| Script | Role |
|--------|------|
| `docker/build.ps1` | Single image; lock; restores `.dockerignore` |
| `deploy/scripts/rebuild-and-push.ps1` | Sequential preset builds; optional `-Push` |
| `deploy/scripts/push-images-to-hetzner.ps1` | `docker save` → scp → `docker load`; `-Preset` / comma `-Images` / `-DryRun` |
| `deploy/scripts/push-to-hetzner.ps1` | scp compose + scripts (no secrets, no up) |
| `deploy/scripts/remote-up.sh` | First bring-up / full stack (image guards) |
| `deploy/scripts/remote-recreate.sh` | Force-recreate named services only |
