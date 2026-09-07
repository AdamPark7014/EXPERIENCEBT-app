# Checklist — vender en terror.experiencebt.com.mx

Ops corto antes de abrir venta real. DNS terror / taquilla.terror / manager.terror /
admin.terror / acceso.terror → Hetzner **ya está** (raíz viva `.com.mx`; `.com` es NXDOMAIN).

## Dónde está cada “admin” (hoy)

Mapa completo feature→URL: [`MAPA-PANELES.md`](./MAPA-PANELES.md).

| Superficie | URL | Qué ves |
|------------|-----|---------|
| Landing boletera | `https://experiencebt.com.mx` (+ `www`) | Corporativo ExperienceBT (`ebt-corporate`) |
| **Admin plataforma** (SUPER_ADMIN, todos los clientes) | `https://admin.experiencebt.com.mx` | `apps/admin` en modo `platform_admin` — clientes, tenants, temas, dominios |
| Storefront terror | `https://terror.experiencebt.com.mx` | Catálogo de turnos + compra |
| Taquilla terror | `https://taquilla.terror.experiencebt.com.mx` | POS + reimpresión 5×8 + resend/edit email |
| Organizador terror (cliente) | `https://manager.terror.experiencebt.com.mx` | `event_manager` — órdenes, informes |
| **Ops boletera del evento** (nosotros) | `https://admin.terror.experiencebt.com.mx` | `event_admin` — mismo contenedor, chrome propio |
| **Control de accesos** | `https://acceso.terror.experiencebt.com.mx` | `event_access` — escáner, zonas, dispositivos |
| Ops FICTI (panel DO) | `https://panel.experiencebt.com.mx` | registros/Excel + Accesos React `/accesos` |
| Registro FICTI | `https://demo.experiencebt.com.mx` | Formulario público + escáner `/escanear` |

Cutover de fase 9 **hecho el 2026-09-06**: apex, `www`, `admin`, `admin.terror` y
`acceso.terror` sirven desde Hetzner. `demo.` y `panel.` siguen en DigitalOcean.

**Confusión frecuente:** el badge “Interno admin” de `panel.` es modo de sesión del Flask FICTI. **No** mezclar con Nest/Hetzner (terror). Frontera: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md) / [`MAPA-PANELES.md`](./MAPA-PANELES.md).

**DNS:** FICTI no usa `manager.demo`.

## Paso 0 — pregúntale al sistema qué le falta

Antes de recorrer la lista a mano:

```bash
docker exec ebt-api node /app/scripts/launch-readiness.cjs
docker exec ebt-api node /app/scripts/launch-readiness.cjs --org terror
```

Recorre configuración de plataforma e inventario por cliente y separa lo que
**bloquea** la venta de lo que solo se ve mal. Sale con código 1 si hay
bloqueantes, así que sirve en CI o en un cron. Solo lee; no escribe nada.

## Antes de la 1ª venta

- [ ] `.env` en `/opt/experiencebt` desde `deploy/experiencebt.env.example` (secretos reales, no placeholders).
- [ ] **Cargo por servicio:** Separado vs Incluido decidido; `PRICING_*` fijados (no cambiar después).
- [ ] Traefik: ACME **`letsencrypt`** prod (YR1/YR2 ya OK si el turno anterior cerró certs).
- [ ] `migrate deploy` + seed terror en Postgres del stack.
- [ ] **Crear el operador de plataforma** — sin esto nadie entra a `admin.experiencebt.com.mx`:
      ```bash
      docker exec -e PLATFORM_ADMIN_EMAIL='tu@correo'                   -e PLATFORM_ADMIN_PASSWORD='...'                   ebt-api node /app/scripts/create-platform-admin.cjs
      ```
- [ ] **Cambiar contraseñas del seed.** `packages/database/scripts/seed-terror.ts`
      trae `'Terror.2026'` como default en el código; si el seed corrió sin
      `SEED_PASSWORD`, ese es el password vivo de `admin@terror.experiencebt.com.mx`
      — una credencial publicada en el repo. Login en `manager.terror…`.
- [ ] Mercado Pago — ver sección siguiente.
- [ ] Smoke: storefront, checkout test/sandbox, webhook recibe, QR en mail/manager, scan taquilla.

## Mercado Pago (Adam debe configurar — no hay secretos en el repo)

Código y compose ya fijan `PAYMENTS_GATEWAY=mercadopago`. Sin token, `/boletos` bloquea venta online y taquilla (efectivo/tarjeta) sigue viva.

### Variables en `/opt/experiencebt/.env`

| Variable | Qué poner | Notas |
|----------|-----------|--------|
| `PAYMENTS_GATEWAY` | `mercadopago` | Ya en `experiencebt-platform.yml` |
| `MP_ACCESS_TOKEN` | `TEST-…` (sandbox) o `APP_USR-…` (prod) | Obligatorio para abrir venta online |
| `MP_WEBHOOK_SECRET` | secreto del panel MP | Obligatorio en producción |
| `MP_STATEMENT` | `EXPERIENCEBT TERROR` | Máx. 16 chars en extracto |
| `MP_PENDING_TTL_HOURS` | `24` | Hold / OXXO alineados |
| `WEB_PUBLIC_URL` | `https://terror.experiencebt.com.mx` | back_urls del checkout |
| `API_PUBLIC_URL` | `https://terror.experiencebt.com.mx` | `notification_url` del webhook |

No uses `BANORTE_*` en este stack. Health debe reportar `payments: "MERCADOPAGO"` (no Banorte).

### Dashboard Mercado Pago

1. Crear/usar aplicación en [Mercado Pago Developers](https://www.mercadopago.com.mx/developers).
2. **Sandbox:** copiar Access Token de prueba (`TEST-…`) → `MP_ACCESS_TOKEN`.
3. **Producción:** Access Token de producción (`APP_USR-…`) cuando vayas a cobrar de verdad.
4. **Webhooks** → Tu negocio / Webhooks:
   - URL: `https://terror.experiencebt.com.mx/api/v1/payments/webhooks/mercadopago`
   - Eventos: pagos (payment / merchant_order según UI actual).
   - Copiar **secreto de firma** → `MP_WEBHOOK_SECRET`.
5. En el VPS: editar `.env`, luego `docker compose … up -d --force-recreate api` (y worker si lee las mismas vars).
6. Verificar:
   - `GET https://terror.experiencebt.com.mx/api/v1/health` → `payments: "MERCADOPAGO"`, `paymentsConfigured: true`
   - `GET …/api/v1/payments/config` → `gateway: "MERCADOPAGO"`, `validation.missing` sin `MP_ACCESS_TOKEN`
7. Smoke sandbox: comprar en `/boletos` con [tarjetas de prueba MP](https://www.mercadopago.com.mx/developers/es/docs/checkout-pro/additional-content/test-cards); confirmar webhook y QR.

### Taquilla (sin MP)

Canal `TAQUILLA` usa provider `cash` (efectivo / terminal ya cobrada). No requiere `MP_ACCESS_TOKEN`.

## No hacer aún

- Apuntar `demo.` / `panel.` a este stack: son producción de FICTI con registros
  diarios y viven en DigitalOcean.
