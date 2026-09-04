# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/nuevo-cliente-wizard

## 3 líneas
Wizard **Nuevo cliente** end-to-end: POST `/admin/platform/clients` crea org + TenantTheme personalizado (B/N/plata + wordmark/logo/support) + invite/cajero stubs + Venue/EventSeries shell (+ slots DRAFT opcionales); UI en `/clients/nuevo` con kit DNS/Traefik descargable. No toca GoDaddy ni Traefik ACME.

## Hecho
- Schema `TenantTheme`: accent/wordmark/supportEmail + displayName/dataBrand/themeColor/… + migration `20260904120000_tenant_theme_personalization`.
- Shared: `buildClientOpsKit` + `surfaceBrandFromTheme` + defaults B/N/plata (`experiencebt.com.mx`).
- API: `createPlatformClient` — invite stubs (temp password + reset), cajeros, venue/series DRAFT, slot stubs opcionales, POS terminals, provisioning report.
- Admin: lista `/clients` + wizard `/clients/nuevo` (identidad → marca → hosts → equipo/slots → resultado copy/download ops kit).
- seed-terror documentado como plantilla de parámetros (no reusar en otros slugs).

## A medias / falta vs pedido original
- Demo local no corrido aquí (worktree sin `pnpm install` completo / DB migrate).
- Apex / `admin.` cutover sigue pendiente (DO).
- MP / rotar seed terror / dump gafetes DO.

## Siguiente
1. Adam: `pnpm install` + migrate en worktree; demo wizard con SUPER_ADMIN.
2. DNS A de hosts nuevos → Hetzner + labels Traefik (staging) a mano.
3. MP + cutover corporativo solo cuando Adam lo pida.

## Demo local
1. Worktree: `C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app-nuevo-cliente` · rama `cursor/nuevo-cliente-wizard`.
2. Env: `DATABASE_URL`, Redis, `PLATFORM_EVENT_ROOT=experiencebt.com.mx` (default), opcional `HETZNER_TRAEFIK_IP=5.78.215.109`.
3. `pnpm install` → `pnpm db:generate` → `pnpm --filter @boletera/database prisma:migrate:deploy`.
4. `pnpm dev:api` + `pnpm dev:admin`. Login ADMIN/SUPER_ADMIN con `tenant:manage`.
5. Abrir `/clients/nuevo` → wizard → copiar/descargar ops kit. No reinicia Traefik.

## Requiere Adam
- GoDaddy A records de los 3 hosts → Hetzner.
- Pegar labels Traefik + certresolver staging→prod; **no** restart Traefik global / no apex-admin.
- Secrets MP y rotación de passwords seed.
- Cutover `admin.` / apex cuando lo pida.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart prod
