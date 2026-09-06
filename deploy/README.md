# Deploy — ExperienceBT platform (Hetzner / Traefik)

Compose: [`experiencebt-platform.yml`](./experiencebt-platform.yml).  
Live zone: **`.com.mx`**. Hetzner `5.78.215.109`.  
**demo. / panel.** stay on DigitalOcean (`147.182.128.128`) — FICTI.

Day-to-day rebuild / push / recreate:  
[`docs/DEPLOY-ITERATE.md`](../docs/DEPLOY-ITERATE.md).

## Hosts (fase 9 — boletera + terror)

| Host | Service | Notes |
|------|---------|--------|
| `experiencebt.com.mx` / `www` | `corporate` | Landing boletera |
| `admin.experiencebt.com.mx` | `manager` + `/api` | Platform SUPER_ADMIN (todos los eventos) |
| `terror.experiencebt.com.mx` | `web` + `/api` | Storefront Casa del Terror |
| `taquilla.terror.experiencebt.com.mx` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com.mx` | `manager` + `/api` | Organizer (cliente) |
| `admin.terror.experiencebt.com.mx` | same `manager` + `/api` | Organizer full / boletera ops del evento |
| `acceso.terror.experiencebt.com.mx` | same `manager` + `/api` | Access-only chrome — **A → Hetzner required** |
| `panel.experiencebt.com.mx` | DigitalOcean | FICTI ops — **do not route here** |
| `demo.experiencebt.com.mx` | DigitalOcean | FICTI registro — **do not route here** |
| `manager.demo…` | optional Traefik label | **Disabled** — NXDOMAIN burns ACME |
| `corporate.` | not in Traefik SAN | Apex/www only until A exists |

`CORS_ORIGIN` (api): live hosts above + `panel.` (DO). No `manager.demo` / `corporate.` ghosts.

## Let's Encrypt

Prod certs on existing terror hosts. New hosts (`admin.`, apex, `admin.terror`, `acceso.terror`) get HTTP-01 via Traefik labels — ensure DNS A exists **before** recreate or ACME fails for that host only.

## Out of scope

- Moving `demo.` / `panel.` off DO
- Restarting global Traefik / nexara ACME

## Scripts

```powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends
```

```bash
# On VPS after image build:
cd /opt/experiencebt && bash scripts/remote-recreate.sh api manager
docker compose -f experiencebt-platform.yml up -d --force-recreate --no-deps corporate
```

Env template: [`.env.example`](./.env.example) — no real MP secrets.
