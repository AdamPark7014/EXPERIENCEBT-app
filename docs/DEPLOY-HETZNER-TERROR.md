# Deploy Hetzner — Terror (fase 8 REAL prep)

Guía para Adam. **Sin cutover DNS.** No tocar GoDaddy. No tocar apex / `admin.` / `demo.` / `panel.` en Traefik.

Fecha de prep: 2026-09-03. VPS: `5.78.215.109` (SSH puerto `2222`).

```text
ssh -i C:\Users\adpoz\.ssh\id_ed25519_nexara_hetzner -p 2222 root@5.78.215.109
```

## Qué hay hoy en el servidor (inspección)

| Item | Estado |
|------|--------|
| `/opt/experiencebt` | Creado por prep (compose + `.env.example` + `scripts/remote-up.sh`) |
| Contenedores EBT | **Ninguno** |
| Imágenes `pumpkin-*` / `experiencebt-*` / `boletera-*` | **Ninguna** |
| Traefik | `traefik-main` up; red externa `proxy`; ACME **producción** (sin `caServer` staging) |
| File provider | `/opt/traefik/config` → nexara/arta/… — **sin** routers experiencebt |
| Disco | ~75G, **~29G libres** (~61% usado); Docker images ~26G; build cache ~10G reclaimable |
| Otros stacks | Nexara, Agora, ARTA, Acrobat, etc. — no tocar |

**Conclusión imágenes:** hay que **construir** (laptop preferible) o `docker load` antes de `compose up`. No gastar horas de build en el VPS con solo ~29G libres salvo que limpies cache primero (`docker builder prune`) y aceptes el riesgo.

Si en el futuro aparecen `pumpkin-*:latest` de un evento pasado, reutilízalas con `EBT_*_IMAGE` en `.env` (ver compose).

## Hosts de esta fase (sí)

| Host | Servicio |
|------|----------|
| `terror.experiencebt.com` | web + `/api` |
| `taquilla.terror.experiencebt.com` | taquilla + `/api` |
| `manager.terror.experiencebt.com` | manager (admin) + `/api` |
| `admin-preview.experiencebt.com` | mismo manager + `/api` (preview) |
| `corporate.experiencebt.com` | corporate (`--profile preview`) |

## Hosts prohibidos aquí (fase 9)

- Apex `experiencebt.com` / `www`
- `admin.experiencebt.com`
- `demo.` / `panel.`

## Archivos locales (repo)

| Path | Rol |
|------|-----|
| `deploy/experiencebt-platform.yml` | Compose Hetzner |
| `deploy/.env.example` | Secretos plantilla (sin MP reales) |
| `deploy/scripts/push-to-hetzner.ps1` | scp compose + example al VPS |
| `deploy/scripts/remote-up.sh` | chequea imágenes → `compose up` |
| `docker/*.Dockerfile` + `docker/build.ps1` | build en laptop |

## Paso a paso (Adam)

### 0) Empujar plantillas al VPS (laptop)

Desde la raíz del repo:

```powershell
pwsh -File deploy/scripts/push-to-hetzner.ps1
```

No sube `.env` con secretos; solo `.env.example`.

### 1) Construir imágenes (laptop — recomendado)

Desde la raíz del monorepo (usa `docker/build.ps1` por el `.dockerignore`):

```powershell
./docker/build.ps1 -Dockerfile docker/api.Dockerfile -Tag pumpkin-api:latest
./docker/build.ps1 -Dockerfile docker/worker.Dockerfile -Tag pumpkin-worker:latest
./docker/build.ps1 -Dockerfile docker/web.Dockerfile -Tag pumpkin-web:latest -BuildArgs @{
  NEXT_PUBLIC_API_URL = "https://terror.experiencebt.com/api/v1"
  NEXT_PUBLIC_WEB_URL = "https://terror.experiencebt.com"
}
./docker/build.ps1 -Dockerfile docker/admin.Dockerfile -Tag pumpkin-admin:latest -BuildArgs @{
  NEXT_PUBLIC_ADMIN_API_URL = "https://terror.experiencebt.com/api/v1"
}
./docker/build.ps1 -Dockerfile docker/taquilla.Dockerfile -Tag pumpkin-taquilla:latest -BuildArgs @{
  NEXT_PUBLIC_API_URL = "https://terror.experiencebt.com/api/v1"
}
# Opcional preview:
./docker/build.ps1 -Dockerfile docker/corporate.Dockerfile -Tag experiencebt-corporate:latest
```

Si etiquetas como `boletera-*`, o bien `docker tag … pumpkin-…:latest`, o bien define `EBT_*_IMAGE` en el `.env` del VPS.

### 2) Transferir imágenes al VPS

```powershell
docker save pumpkin-api:latest pumpkin-worker:latest pumpkin-web:latest pumpkin-admin:latest pumpkin-taquilla:latest |
  gzip > $env:TEMP\ebt-images.tgz
scp -i $env:USERPROFILE\.ssh\id_ed25519_nexara_hetzner -P 2222 `
  $env:TEMP\ebt-images.tgz root@5.78.215.109:/tmp/ebt-images.tgz
```

En el VPS:

```bash
gunzip -c /tmp/ebt-images.tgz | docker load
rm /tmp/ebt-images.tgz
docker images | grep -E 'pumpkin|experiencebt'
```

### 3) `.env` en el VPS (sin MP obligatorios para smoke)

```bash
cd /opt/experiencebt
cp -n .env.example .env
nano .env   # POSTGRES_PASSWORD, JWT_SECRET, TICKET_QR_SECRET, INTERNAL_API_SECRET
# MP_ACCESS_TOKEN / MP_WEBHOOK_SECRET pueden quedar vacíos al inicio
```

### 4) ACME staging **antes** del primer `up` que pida certs

Traefik hoy usa LE **producción**. Para el primer HTTP-01 de hosts nuevos, añade temporalmente en `traefik-main` (compose `/opt/traefik/docker-compose.yml`):

```text
--certificatesresolvers.letsencrypt.acme.caServer=https://acme-staging-v02.api.letsencrypt.org/directory
```

Reinicia Traefik, verifica routers, **luego** quita `caServer` para certs reales.  
**No** editar ACME “a ciegas” a prod en el primer intento. Los browsers avisarán con certs staging — esperado.

`remote-up.sh` **no** toca Traefik.

### 5) Subir el stack (solo si hay imágenes)

```bash
cd /opt/experiencebt
bash scripts/remote-up.sh --dry-run   # debe listar OK image: …
bash scripts/remote-up.sh             # terror + manager + taquilla + api/worker/db/redis
# opcional:
bash scripts/remote-up.sh --preview   # + corporate
```

Si faltan imágenes, el script **aborta** (correcto).

### 6) Post-up (sin DNS cutover)

- `docker compose -f experiencebt-platform.yml ps`
- Migraciones / seed terror cuando las imágenes y el API estén arriba (sesión aparte).
- Confirmar que Traefik **no** tiene routers nuevos para apex/admin/demo/panel.
- Cutover apex = **fase 9**, sesión propia.

## Qué no hacer

- `docker compose up` sin imágenes presentes
- Build completo en el VPS “porque sí” con disco justo
- Cambiar A records en GoDaddy
- Apuntar labels a `admin.experiencebt.com` o apex
- Subir `.env` con tokens MP reales al git

## Scripts de referencia

```powershell
# laptop → VPS (plantillas)
pwsh -File deploy/scripts/push-to-hetzner.ps1
```

```bash
# VPS — up con guards
bash /opt/experiencebt/scripts/remote-up.sh --dry-run
```
