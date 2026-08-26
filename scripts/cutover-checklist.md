# Production cutover checklist

Use this when switching from the legacy Flask stack to the Nest/Next monorepo. Keep `backend/`, `frontend/`, and `css/` until every step below is validated.

**Do not commit production secrets.** Copy keys into server `.env` from a secure store / existing `backend/.env`.

## 1. Backup database

- [ ] Take a full Postgres dump of the live DB (schema + data).
- [ ] Store the dump off-box (or at least outside the deploy tree).
- [ ] Note current Flask process / ports / Nginx upstream so you can roll back.

```bash
# Example (adjust user, host, db name):
pg_dump -Fc -h localhost -U postgres bd_pruebas > backup_pre_cutover_$(date +%Y%m%d).dump
```

## 2. Bring up the new stack (alternate ports or staging)

Prefer a parallel stack so Flask keeps serving production until switchover.
**Do not deploy the root `docker-compose.yml` on the live droplet yet** — it binds `80`/`443` and would fight Flask nginx.

### Same host beside live Flask (`docker-compose.staging.yml`)

Use project name `registro-staging` and dedicated volumes so Postgres/Redis never collide with the live stack.

- [ ] Copy `.env.example` → `.env.staging` (or a private staging env file). Fill `POSTGRES_*`, `DATABASE_URL` (host `db` inside Compose), `REDIS_URL`, `SECRET_KEY`, `API_KEYY`, `BREVO_*`. Set `WEB_ORIGIN` / `PUBLIC_APP_URL` to the staging URLs (e.g. `https://HOST:8443`). Leave `NEXT_PUBLIC_API_URL` empty behind Nginx.
- [ ] Confirm live Flask still owns `80`/`443`. Staging publishes **only** `8080:80` and `8443:443`.
- [ ] Confirm volume names will be isolated: `registro_staging_pg`, `registro_staging_redis` (explicit in the staging file; project name `registro-staging`).
- [ ] Build and start staging (does **not** use production `80`/`443`):

```bash
docker compose -f docker-compose.staging.yml --env-file .env.staging up -d --build
```

- [ ] Run migrations against the **staging** DB only:

```bash
docker compose -f docker-compose.staging.yml exec api npx prisma migrate deploy
```

- [ ] Smoke-test via alternate ports (Flask remains on public URLs):
  - `http://HOST:8080/health` (and HTTPS on `:8443` once certs exist in the staging certbot volume)
  - One registration flow, confirm email (or worker log if `API_KEYY` empty), QR/scan path
- [ ] Tear down staging when done rehearsing (omit `-v` unless you intentionally want to drop staging volumes):

```bash
docker compose -f docker-compose.staging.yml down
```

**No-nginx alternative:** edit `docker-compose.staging.yml` to remove/disable `nginx` and publish `api` `4000:4000` + `web` `3000:3000`; set `NEXT_PUBLIC_API_URL=http://HOST:4000` and matching `WEB_ORIGIN` / `PUBLIC_APP_URL`.

### Production-shaped start (only after Flask yields 80/443)

- [ ] Either a dedicated staging host / subdomain, **or** cutover on this host after Flask nginx is stopped.
- [ ] For live TLS, uncomment the example in `infra/docker/docker-compose.cutover.yml` and replace `VOLUME_NAME` (and optional `VOLUME_NAME_VAR`) with the exact live certbot volume from `docker volume ls` / `docker inspect nginx_registro_proxy`, then:

```bash
docker compose -f docker-compose.yml -f infra/docker/docker-compose.cutover.yml up -d --build
# or logging only (no live cert mount yet):
docker compose -f docker-compose.yml -f infra/docker/docker-compose.prod.yml up -d --build
```

## 3. Import legacy data (`import-legacy`)

- [ ] Run the legacy import against the new Postgres (script or documented one-off — see `scripts/migrate-legacy-note.md` and any `import-legacy` tooling when available).
- [ ] Spot-check row counts and a sample of emails / tokens / scan state vs the dump.
- [ ] Re-test confirm and scan with imported records.

## 4. DNS / Nginx switch

- [ ] Point TLS and public traffic at the new Nginx (or swap upstream from Flask to Compose `nginx` on 80/443).
- [ ] Confirm cert paths (`infra/nginx/default.conf` + Let’s Encrypt mounts) match the host.
- [ ] Verify public URLs: home, student/company registration, confirm links, scan, validate.
- [ ] Keep Flask stopped but **not deleted** until a soak period passes (rollback = re-point Nginx / restart Flask).

## 5. Archive legacy tree

Only after production is stable on the new stack:

- [ ] Move into `legacy/` (preserve history; do not delete protected assets):

```bash
mkdir -p legacy
git mv backend frontend css legacy/   # or mv if not yet tracked as desired
```

- [ ] Ensure `backend/gafetes/`, generated PDFs under `gafetes_guardados/`, and any badge paths still resolve (volume mounts or copy into the new layout as needed).
- [ ] Update deploy docs if paths changed.
- [ ] Remove old Flask process from systemd/supervisor once archiving is committed and rollback is no longer required.

## Rollback (if needed)

1. Point Nginx / DNS back to Flask.
2. Restart the previous Flask app.
3. Restore DB from the pre-cutover dump if the new stack wrote conflicting data.
4. Leave `apps/*` running only on alternate ports until the issue is fixed.
