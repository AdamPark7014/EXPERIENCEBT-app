# Deploy — ExperienceBT platform (Hetzner / Traefik)

Compose: [`experiencebt-platform.yml`](./experiencebt-platform.yml).  
This is **phase 8 PREP**. Do not SSH-apply from this note. Do not change GoDaddy.  
Do **not** point apex, `admin.`, `demo.`, or `panel.` at Hetzner until phase 9.

## Hosts

| Host | Service | Notes |
|------|---------|--------|
| `terror.experiencebt.com` | `web` + `/api` | Live terror storefront |
| `taquilla.terror.experiencebt.com` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com.mx` | `manager` (pumpkin-admin) + `/api` | Organizer |
| `admin-preview.experiencebt.com.mx` | same `manager` container + `/api` | Platform ops preview (IA ExperienceBT). Labels **commented** in compose until A → Hetzner. **Not** `admin.` (still DigitalOcean). |
| `corporate.experiencebt.com.mx` | `corporate` (profile `preview`) | Landing preview. **Apex stays on DigitalOcean until phase 9.** No `/api`. |

Local platform IA without Host: `NEXT_PUBLIC_ADMIN_SURFACE=platform` on the admin app. Uncomment `ebt-admin-preview` Traefik labels in `experiencebt-platform.yml` only after the A record exists.

Optional corporate:

```bash
docker compose -f experiencebt-platform.yml --profile preview up -d
```

## Let's Encrypt staging (first `up`)

Production ACME rate-limits will lock the domain if the first Traefik start fails HTTP-01.

**Preferred:** separate Traefik resolver `letsencrypt-staging` + EBT router labels
`tls.certresolver=letsencrypt-staging` (this compose). Do **not** put staging
`caServer` on the shared `letsencrypt` resolver.

Exact Traefik flags, `/acme-staging.json`, and how to flip to prod:
[`docs/TRAEFIK-STAGING-EBT.md`](../docs/TRAEFIK-STAGING-EBT.md).

Do not recreate `traefik-main` until Adam approves. Browsers warn on staging certs — expected.

## Out of scope here

- Apex / `admin.experiencebt.com` cutover (phase 9)
- `demo.` / `panel.`
- Building images (`docker build`) from this PREP


## Fase 8 REAL (scripts)

Step-by-step for Adam: [docs/DEPLOY-HETZNER-TERROR.md](../docs/DEPLOY-HETZNER-TERROR.md).

`powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
`

On the VPS (after images exist): \ash /opt/experiencebt/scripts/remote-up.sh --dry-run\.
Env template: [\.env.example\](./.env.example) — no real MP secrets.
