# Staging rehearsal log — 2026-07-31

## Result: staging UP beside Flask (NO production cutover)

| Check | Status |
|---|---|
| Flask still on 80/443 | PASS (`nginx_registro_proxy`, live HTTPS 200) |
| Staging only on 8080 | PASS (`registro_staging_nginx` `0.0.0.0:8080->80`) |
| Live Postgres volume untouched | PASS (`sistema-registro-eventos_postgres_data` still present) |
| Staging volume isolated | PASS (`registro_staging_pg`) |
| API health via `:8080/health` | PASS `{"ok":true,"db":true,"redis":true}` |
| Home / escanear HTML | PASS HTTP 200 |
| Register → confirm → scan entrada | PASS |
| Scan salida | PASS (after controller `modo` wiring fix) |
| Legacy import | PASS 31/31 rows with `legacyNumericId` |
| Legacy QR `EMPRESARIO-3` | PASS entrada after confirmado=true |
| Off-box style backup | PASS dump under `/root/backups/registro/` on droplet |

Staging URL: `http://147.182.128.128:8080`  
Code path on droplet: `/opt/registro-eventos-app`  
Compose: `docker-compose.staging.yml` project `registro-staging`

## Still open before production cutover (80/443)

1. **B3** — production `.env` with strong unique secrets on host (not diego); Brevo key verified with a real mail.
2. **Image bake** — rebuild `registro-staging-api` so `modo` fix is in the image (currently hot-patched into running container).
3. **Prod nginx** — ensure `default.conf` `limit_except` is alpine-safe (headers outside block) before cutover.
4. **Soak** — leave staging up; operator go-ahead for cutover runbook.
5. **Cutover** — stop Flask nginx only after soak; mount live certbot volumes; never `down -v`.

## Do not

- Do not switch experiencebt.com.mx 80/443 yet.
- Do not `docker compose down -v` on either stack.
