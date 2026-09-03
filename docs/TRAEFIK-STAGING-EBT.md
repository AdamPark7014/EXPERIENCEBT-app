# Traefik ACME staging for ExperienceBT (first certs)

**Status:** local plan only. Do **not** restart `traefik-main` until Adam approves.  
**Scope:** HTTP-01 for EBT hosts on Hetzner (`5.78.215.109`). No DNS / no apex cutover.

Inspected 2026-09-03 (read-only SSH).

---

## What runs today (`traefik-main`)

| Item | Value |
|------|--------|
| Compose | `/opt/traefik/docker-compose.yml` |
| Image | `traefik:v2.11` |
| Container | `traefik-main` |
| Network | external `proxy` |
| Static ACME | **CLI flags** under `services.traefik.command` (no `traefik.yml`) |
| Dynamic file provider | `/opt/traefik/config` → `/var/www/nexara-app/deploy/traefik/*.yml` |
| Prod storage | `/opt/traefik/acme.json` → `/acme.json` in container |

### Current resolver (production only)

There is a single resolver, named `letsencrypt`. Equivalent static YAML (actual source is CLI):

```yaml
# Conceptual — live config is CLI in /opt/traefik/docker-compose.yml
certificatesResolvers:
  letsencrypt:
    acme:
      email: admin@nexara.com.mx
      storage: /acme.json
      httpChallenge:
        entryPoint: web
```

Exact live flags (no `caServer` → production directory):

```text
--certificatesresolvers.letsencrypt.acme.email=admin@nexara.com.mx
--certificatesresolvers.letsencrypt.acme.storage=/acme.json
--certificatesresolvers.letsencrypt.acme.httpchallenge=true
--certificatesresolvers.letsencrypt.acme.httpchallenge.entrypoint=web
```

Nexara, Acrobat, Zynoratek, ARTA, etc. all use `tls.certResolver: letsencrypt` (file provider and/or Docker labels). **Do not flip that resolver to staging.**

---

## WARN: option (a) vs (b)

| | (a) Temporary `caServer` on `letsencrypt` | (b) Separate resolver `letsencrypt-staging` |
|--|--|--|
| Change | Add `caServer` staging on existing resolver | Add a **second** resolver; leave prod alone |
| Risk | **All new/renewed certs** on this Traefik (nexara, acrobat, …) hit staging until reverted | Only routers that set `certresolver=letsencrypt-staging` |
| Revert | Remove `caServer`, restart Traefik | Point EBT labels back to `letsencrypt` (resolver can stay) |
| Verdict | Emergency only | **PREFERRED** |

If someone already applied (a), remove the staging `caServer` line from the **`letsencrypt`** block immediately after EBT smoke, then restart Traefik so renewals return to production.

---

## Preferred plan (b) — additive, safe for other sites

### 1) Traefik static: add resolver (server, when approved)

**File:** `/opt/traefik/docker-compose.yml`

Under `services.traefik.command`, **append** (do not replace) these flags:

```yaml
      - "--certificatesresolvers.letsencrypt-staging.acme.email=admin@nexara.com.mx"
      - "--certificatesresolvers.letsencrypt-staging.acme.storage=/acme-staging.json"
      - "--certificatesresolvers.letsencrypt-staging.acme.caServer=https://acme-staging-v02.api.letsencrypt.org/directory"
      - "--certificatesresolvers.letsencrypt-staging.acme.httpchallenge=true"
      - "--certificatesresolvers.letsencrypt-staging.acme.httpchallenge.entrypoint=web"
```

Under `services.traefik.volumes`, add a **separate** ACME store (never share `/acme.json` with staging):

```yaml
      - ./acme-staging.json:/acme-staging.json
```

Create the file once before recreate:

```bash
cd /opt/traefik
touch acme-staging.json
chmod 600 acme-staging.json
```

Conceptual YAML for the new resolver only:

```yaml
certificatesResolvers:
  letsencrypt-staging:
    acme:
      email: admin@nexara.com.mx
      caServer: https://acme-staging-v02.api.letsencrypt.org/directory
      storage: /acme-staging.json
      httpChallenge:
        entryPoint: web
```

Apply when Adam approves:

```bash
cd /opt/traefik
# edit docker-compose.yml as above
docker compose up -d   # recreate traefik-main; brief proxy blip
docker logs traefik-main --tail 80
```

Confirm both resolvers exist in the running args:

```bash
docker inspect traefik-main --format '{{range .Args}}{{println .}}{{end}}' | grep certificatesresolver
```

Expect `letsencrypt` **and** `letsencrypt-staging` (with `caServer=…staging…` only on staging).

**This agent must not restart Traefik without explicit approval.**

### 2) EBT compose labels (already patched in repo)

**File (local):** `deploy/experiencebt-platform.yml`

All EBT routers use:

```text
traefik.http.routers.<name>.tls.certresolver=letsencrypt-staging
```

Routers covered: `ebt-api`, `ebt-web`, `ebt-manager`, `ebt-admin-preview`, `ebt-taquilla`, `ebt-corporate`.

Nexara file configs under `/var/www/nexara-app/deploy/traefik/` stay on `letsencrypt` — **no edits**.

### 3) First EBT `up` order

1. Resolver `letsencrypt-staging` live on Traefik (step 1 approved + applied).
2. Images loaded + `/opt/experiencebt/.env` filled.
3. `bash /opt/experiencebt/scripts/remote-up.sh` (or `--preview`).
4. Expect **browser “not trusted”** on staging certs — normal.
5. Smoke routers / HTTP-01 only. No apex / admin. / demo. / panel. DNS moves.

### 4) Switch EBT to production certs

When staging HTTP-01 is green:

1. In `deploy/experiencebt-platform.yml` (and on VPS copy), change every EBT label:

   `letsencrypt-staging` → `letsencrypt`

2. Redeploy EBT stack only (`remote-up.sh` / compose up). Traefik requests **prod** certs into `/acme.json` for those hosts.

3. Optional cleanup later: remove `letsencrypt-staging` flags + `acme-staging.json` volume from Traefik compose (additive leave-in is fine).

**Do not** put `caServer` staging on the production `letsencrypt` resolver to “revert.”

---

## Anti-pattern (a) — exact snippet if ever needed

**File:** `/opt/traefik/docker-compose.yml`  
**Add under existing `letsencrypt` flags:**

```yaml
      - "--certificatesresolvers.letsencrypt.acme.caServer=https://acme-staging-v02.api.letsencrypt.org/directory"
```

YAML meaning:

```yaml
certificatesResolvers:
  letsencrypt:
    acme:
      caServer: https://acme-staging-v02.api.letsencrypt.org/directory
      # ... existing email / storage / httpChallenge unchanged
```

**Revert to production:** delete that single `caServer` line, `docker compose up -d` in `/opt/traefik`. Until then, renewals for **all** sites can get staging certs.

---

## Checklist

- [ ] Prefer (b): `letsencrypt-staging` + separate `/acme-staging.json`
- [ ] Adam approved Traefik recreate
- [ ] EBT labels = `letsencrypt-staging` (repo + VPS compose)
- [ ] First `remote-up` / smoke
- [ ] Flip EBT labels → `letsencrypt` for real certs
- [ ] Never touch apex / admin. / demo. / panel. DNS here
