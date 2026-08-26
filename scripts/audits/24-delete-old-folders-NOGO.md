# Audit 24 — HARD gate: delete `/opt/sistema-registro-eventos` folders?

**Date:** 2026-07-31  
**Workspace:** `Registro-eventos-app` (OneDrive)  
**Live path under review:** `/opt/sistema-registro-eventos`  
**Mode:** Gate checklist only — **no SSH mutations**, no `rm`, no `compose down`, no volume delete from this audit.

---

## Overall verdict: **NO-GO** (deletion forbidden)

**Default and current state: NO-GO.**

Do **not** remove, archive-destructively, or `rm -rf` anything under `/opt/sistema-registro-eventos` until **every** checkbox in this document is green **and** an operator signs the final GO line below.

Stopping Flask containers for cutover ≠ permission to delete the tree. Rollback (`scripts/runbooks/rollback.md`) requires this directory, its Compose file, images, and media to still exist.

Until then: **NO-GO. DO NOT DELETE.**

---

## Scope — what “delete old folders” means

| Allowed only after GO | Still forbidden even after GO |
|-----------------------|-------------------------------|
| Host **app/source** tree under `/opt/sistema-registro-eventos` (e.g. `backend/`, `frontend/`, `nginx/` conf copies, Dockerfile, compose YAML) once Nest/Next owns production and rollback window is closed | Docker **volumes** listed in [Never delete](#never-delete--absolute-ban) |
| Unused **Flask app image** / stopped `flask_registro_app` container after signed soak | Live Postgres data volume |
| Host media dirs **only if** migrated + checksum-verified elsewhere | Certbot / Let’s Encrypt volumes and ACME webroot |

This gate is **stricter** than “Flask is stopped.” Stopped-not-deleted is the cutover default (`06-infra-cutover.md`, `cutover-checklist.md`).

---

## NEVER DELETE — absolute ban

These are **not** “old folders.” They are production durability. Removing them is always **NO-GO**, independent of Nest cutover success.

### Docker volumes (exact names from `12-live-volume-inventory.md`)

| Exact volume name | Why forever |
|-------------------|-------------|
| `sistema-registro-eventos_postgres_data` | Live (or pre-cutover) Postgres 16 data for `bd_pruebas`. Delete = data loss / rollback impossible. |
| `sistema-registro-eventos_certbot_etc` | Let’s Encrypt certs (`/etc/letsencrypt`). Delete = HTTPS death for Nest **and** Flask rollback. |
| `sistema-registro-eventos_certbot_var` | Certbot state (`/var/lib/letsencrypt`). Required for renewals / cert continuity. |

**Also never:**

- `docker compose down -v` against project `sistema-registro-eventos` (or any stack that mounts the volumes above).
- `docker volume rm` on any `*postgres*` or `*certbot*` name on this host.
- Host bind **`/var/www/certbot`** (ACME HTTP-01 webroot) while TLS renewals depend on it.
- Off-box backups of the DB/certs until a newer verified backup supersedes them **and** policy allows — backups are not “old folders.”

### Host paths that must stay until media + rollback gates clear

Even when the Flask **code** tree is eventually removable, treat these as protected until their checkboxes are green (then migrate/copy — do not “clean up” first):

| Path under `/opt/sistema-registro-eventos` | Reason |
|--------------------------------------------|--------|
| `gafetes_guardados/` | Generated PDF badges |
| `gafetes_elisa_guardados/` | Elisa badge PDFs |
| `qrs_para_imprimir/` | Printable QR assets |
| `temp_print/` | Print staging (may hold last-good prints) |
| `backend/gafetes/` (if present on host) | Badge template / image assets |
| `docker-compose.yml` + `nginx/` | Required to `compose up` Flask for rollback |

Volumes ≠ these host dirs. Deleting the tree does **not** delete Docker volumes — but deleting the tree **does** destroy rollback and any media that lived only on disk / inside the old image.

---

## Hard gate checklist (all must be green)

Mark each box only with dated evidence (command output, ticket, or signed note). Empty box = **NO-GO**.

### 1. Media migrated

- [ ] Inventory of host media dirs completed (`gafetes_guardados/`, `gafetes_elisa_guardados/`, `qrs_para_imprimir/`, `temp_print/`, any `backend/gafetes/`).
- [ ] Required PDFs / QR files copied to Nest/Next durable storage (named volume or documented host path used by `registro_api` / badge pipeline).
- [ ] Spot-check: sample badge download / regenerate works on Nest for at least one empresa, one estudiante, one elisa (if those kinds exist in prod).
- [ ] Confirmed: no unique media remains **only** inside the `flask_registro_app` image layers (Flask had **no** bind mounts at inventory time — anything generated only in-container is already at risk; extract before image prune).

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 2. DB imported + verified

- [ ] Pre-cutover `pg_dump` of `bd_pruebas` stored **off-box** with checksum recorded.
- [ ] Prisma migrations applied on the Nest DB (`13-migrations-ok` + live migrate), including `legacy_numeric_id`.
- [ ] `prisma:import-legacy` (or verified equivalent) completed; row counts match legacy tables for empresario / alumno / elisa.
- [ ] `legacyNumericId` populated for imported rows (backfill run if any NULLs); dual uniqueness `(kind, legacyNumericId)` verified.
- [ ] Nest DB verified with read queries / admin smoke — not “import script exited 0” alone.
- [ ] Legacy Flask tables / old Postgres volume **not** dropped as part of “cleanup” (volume ban above).

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 3. QR door-test

- [ ] Physical or PDF badges printed from the **Flask** era scanned successfully on Nest (`/escanear` / scan API): plain digits and `TAG-{id}` (`EMPRESARIO-`, `ALUMNO-`, `ELISA_CARRILLO-`) as applicable.
- [ ] Entrada **and** salida (`modo=salida`) proven on at least one real legacy code.
- [ ] New UUID badges also scan (regression).
- [ ] Door-test signed off by event ops (not only staging `:8080`).

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 4. TLS volumes (reuse proven — not deleted)

- [ ] Production nginx for Nest mounts **exact** external volumes: `sistema-registro-eventos_certbot_etc`, `sistema-registro-eventos_certbot_var` (see `infra/docker/docker-compose.cutover.yml` / `12-live-volume-inventory.md`).
- [ ] Public `https://experiencebt.com.mx` serves Nest with valid cert (no empty-volume boot).
- [ ] Cert renewal path documented; **no** plan to `volume rm` certbot volumes when removing Flask folders.
- [ ] `/var/www/certbot` webroot retained if HTTP-01 renewals stay on this host.

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 5. Rollback window closed

- [ ] Nest/Next has owned public **80/443** for the agreed soak period: **minimum ___ days** (fill before cutover; default recommendation ≥ 7 days or through next live event, whichever is longer).
- [ ] `scripts/runbooks/rollback.md` rehearsed or explicitly waived in writing by owner.
- [ ] Product owner confirms Flask rollback is **no longer required**.
- [ ] Flask containers may be stopped; images retained until [§6](#6-image-inventory--checksums) checksums archived.
- [ ] `/opt/sistema-registro-eventos` still present until this entire audit flips to GO (rollback path intact).

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 6. Image inventory + checksums

Record **before** any image prune or folder delete. Store the inventory off-box (ticket / backup vault).

- [ ] `docker images` listing captured for Flask-era images (at minimum `sistema-registro-eventos-web`, `nginx:alpine`, `postgres:16-alpine` as used live).
- [ ] Image IDs / digests recorded; `docker image inspect <id> --format '{{.Id}} {{.RepoTags}} {{.Size}}'` (or equivalent) saved.
- [ ] Checksums of critical host artifacts recorded, e.g.:
  - SHA-256 of `/opt/sistema-registro-eventos/docker-compose.yml`
  - SHA-256 of nginx conf used for Flask rollback (`nginx/default.conf` or bind source)
  - SHA-256 manifest of media tree (e.g. `find … -type f | sort | xargs sha256sum` → archived checksum file)
  - SHA-256 of off-box `pg_dump`
- [ ] Checksum file location: _______________________

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

### 7. Prerequisites from other audits (must not be open blockers)

- [ ] `00-GO-NOGO.md` production cutover is **GO** (or explicit post-cutover “prod stable” sign-off).
- [ ] `06-infra-cutover.md` coexistence / switch completed successfully.
- [ ] `07-db-migration.md` / import door-test no longer a deploy blocker.
- [ ] `03-scan-parity.md` legacy QR path proven in production context.
- [ ] `12-live-volume-inventory.md` names still match live `docker volume ls` (re-verify readonly before delete day).

**Evidence:** _______________________ **Date:** ________ **Operator:** ________

---

## Decision rule

```text
IF any checkbox above is unchecked
  OR any NEVER-DELETE volume/path is in the deletion plan
  OR evidence fields are blank
THEN verdict = NO-GO
ELSE IF owner signs final GO
THEN verdict = GO (folders only; volumes still banned)
```

| Verdict | Meaning |
|---------|---------|
| **NO-GO** | Do not delete `/opt/sistema-registro-eventos` (or prune Flask images needed for rollback). |
| **GO** | App/source/media folders may be removed **only after** copy-off + checksum archive; volumes in NEVER DELETE remain untouchable. |

---

## If GO is eventually reached — safe order

1. Re-run readonly inventory (`docker volume ls`, `docker ps -a`, disk usage). Confirm volumes are **not** in the delete set.
2. Confirm media + dump + checksum archive exist off-box.
3. Prefer **tar/mv to cold storage** over immediate `rm -rf` (keep a dated tarball one more soak).
4. Only then remove host app dirs under `/opt/sistema-registro-eventos` that are confirmed redundant.
5. Optionally `docker image rm` Flask app image **after** checksum inventory is filed — never remove Postgres/certbot volumes.
6. Update `scripts/runbooks/rollback.md` status: Flask tree gone → rollback = restore from tarball/dump only.

---

## Explicit non-goals / bans for agents and operators

- No SSH mutations from this audit or from Cursor agents “to clean up.”
- No `docker compose down -v`.
- No deleting `sistema-registro-eventos_postgres_data`.
- No deleting `sistema-registro-eventos_certbot_etc` / `_certbot_var`.
- No assuming staging import (e.g. 31/31 on `:8080`) clears production door-test.

---

## Sign-off

| Role | Name | Date | Verdict |
|------|------|------|---------|
| Operator | | | NO-GO / GO |
| Product / event owner | | | NO-GO / GO |

**Final deletion verdict:** **NO-GO**

*(Change the line above to GO only when every checkbox is green and both sign-offs are present. Until then the filename and default stand: deletion is a NO-GO.)*

---

## Related docs

- `scripts/audits/00-GO-NOGO.md` — production cutover gate
- `scripts/audits/06-infra-cutover.md` — ports, volumes, Flask coexistence
- `scripts/audits/07-db-migration.md` — legacy import / `legacyNumericId`
- `scripts/audits/12-live-volume-inventory.md` — exact volume names
- `scripts/audits/03-scan-parity.md` — QR dual lookup
- `scripts/runbooks/rollback.md` — restore Flask using this tree
- `scripts/cutover-checklist.md` — stop ≠ delete; archive after soak
- `scripts/migrate-legacy-note.md` — protected assets
