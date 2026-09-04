# Deploy — ExperienceBT platform (Hetzner / Traefik)

Compose: [`experiencebt-platform.yml`](./experiencebt-platform.yml).  
Live terror hosts use **`.com.mx`**. Do not change GoDaddy.  
Do **not** point apex, `admin.`, `demo.`, or `panel.` at Hetzner until phase 9.

Day-to-day rebuild / push / recreate (dry-run friendly):  
[`docs/DEPLOY-ITERATE.md`](../docs/DEPLOY-ITERATE.md).

## Hosts (live / fase terror)

| Host | Service | Notes |
|------|---------|--------|
<<<<<<< HEAD
| `terror.experiencebt.com` | `web` + `/api` | Live terror storefront |
| `taquilla.terror.experiencebt.com` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com` | `manager` (pumpkin-admin) + `/api` | Organizer |
| `admin-preview.experiencebt.com` | same `manager` container + `/api` | Preview only. **Not** `admin.experiencebt.com` (still DigitalOcean) |
| `corporate.experiencebt.com.mx` | `corporate` (profile `preview`) | Landing preview only. **Apex / www / admin. / demo. / panel. stay off Hetzner until phase 9.** No `/api`. |
=======
| `terror.experiencebt.com.mx` | `web` + `/api` | Storefront |
| `taquilla.terror.experiencebt.com.mx` | `taquilla` + `/api` | POS |
| `manager.terror.experiencebt.com.mx` | `manager` (pumpkin-admin) + `/api` | Organizer |
| `corporate.experiencebt.com.mx` | `corporate` (profile `preview`) | Landing preview. **Apex stays on DO until phase 9.** |
>>>>>>> cursor/deploy-build-iter

## Let's Encrypt

Prod certs already on terror hosts (YR1/YR2). Do **not** restart `traefik-main` / touch nexara ACME from iterate scripts.

Staging notes (historical): [`docs/TRAEFIK-STAGING-EBT.md`](../docs/TRAEFIK-STAGING-EBT.md).

## Out of scope here

- Apex / `admin.experiencebt.com.mx` cutover (phase 9)
- `demo.` / `panel.`
- Traefik recreate

## Scripts

First bring-up: [`docs/DEPLOY-HETZNER-TERROR.md`](../docs/DEPLOY-HETZNER-TERROR.md).  
Iterate: [`docs/DEPLOY-ITERATE.md`](../docs/DEPLOY-ITERATE.md).

```powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
pwsh -File deploy/scripts/rebuild-and-push.ps1 -Preset frontends
pwsh -File deploy/scripts/push-images-to-hetzner.ps1 -Preset frontends -DryRun
```

```bash
bash /opt/experiencebt/scripts/remote-up.sh --dry-run
bash /opt/experiencebt/scripts/remote-recreate.sh --dry-run manager taquilla web
```

Env template: [`.env.example`](./.env.example) — no real MP secrets.
