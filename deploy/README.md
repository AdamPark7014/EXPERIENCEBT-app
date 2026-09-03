# Deploy — ExperienceBT platform (Hetzner / Traefik)

Compose: [`experiencebt-platform.yml`](./experiencebt-platform.yml).  
This is **phase 8 PREP**. Do not SSH-apply from this note. Do not change GoDaddy.  
Do **not** point apex, `admin.`, `demo.`, or `panel.` at Hetzner until phase 9.

## Hosts

| Host | Service | Notes |
|------|---------|--------|
| `terror.experiencebt.com` | `web` + `/api` | Live terror storefront |
| `taquilla.terror.experiencebt.com` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com` | `manager` (pumpkin-admin) + `/api` | Organizer |
| `admin-preview.experiencebt.com` | same `manager` container + `/api` | Preview only. **Not** `admin.experiencebt.com` (still DigitalOcean) |
| `corporate.experiencebt.com` | `corporate` (profile `preview`) | Landing preview. **Apex stays on DigitalOcean until phase 9.** No `/api`. |

Optional corporate:

```bash
docker compose -f experiencebt-platform.yml --profile preview up -d
```

## Let's Encrypt staging (first `up`)

Production ACME rate-limits will lock the domain if the first Traefik start fails HTTP-01.

**First bring-up must use the staging CA.** That setting is Traefik **static** config (`traefik-main`), not Docker labels in this compose. **Do not edit `traefik-main` as part of this PREP** unless you are doing the real first `up` on the VPS.

Documented knob (do not paste into compose labels):

```yaml
# Traefik static (certificatesResolvers.letsencrypt.acme)
caServer: https://acme-staging-v02.api.letsencrypt.org/directory
```

Browsers will warn on staging certs; that is expected. After routers and HTTP-01 work, remove `caServer` (default production directory) and restart Traefik so real certificates can be issued.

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
