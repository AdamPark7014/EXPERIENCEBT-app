# Checklist — vender en terror.experiencebt.com.mx

Ops corto antes de abrir venta real. DNS terror / taquilla.terror / manager.terror → Hetzner **ya está** (raíz viva `.com.mx`; `.com` es NXDOMAIN).

## Dónde está cada “admin” (hoy)

Mapa completo feature→URL: [`MAPA-PANELES.md`](./MAPA-PANELES.md).

| Superficie | URL que funciona hoy | Qué ves |
|------------|----------------------|---------|
| Organizador terror | `https://manager.terror.experiencebt.com.mx` | Panel Casa del Terror (`apps/admin` / contenedor `manager`) — escáner, zonas, órdenes, informes |
| Taquilla terror | `https://taquilla.terror.experiencebt.com.mx` | POS + reimpresión 5×8 + resend/edit email |
| Admin plataforma (SUPER_ADMIN / multi-tenant) | **Ninguna URL pública** | Código listo en `apps/admin` para `admin.` / `admin-preview.`; Traefik preview **comentado**; `admin-preview…` = NXDOMAIN |
| `https://admin.experiencebt.com.mx` | DO `147.182.128.128` (Flask gafetes) | “Formulario de registro” — **no** es el admin interno. Cert solo cubre apex/`www` → Chrome “No es seguro” |
| Ops FICTI (legacy Flask) | `https://panel.experiencebt.com.mx` | Flask “PANEL DE CONTROL” + badge **“Interno admin”** = stats registros + Excel. Nav **Accesos** embebe Nest demo |
| **Motor Nest FICTI** | `https://manager.demo.experiencebt.com.mx` | Nest organizer (slug `demo`) — iframe desde panel. Requiere A → Hetzner. **No** cutover de panel. |
| `admin.terror…` | NXDOMAIN | A propósito — no existe |

**Confusión frecuente:** el badge “Interno admin” de `panel.` es modo de sesión del Flask FICTI. Accesos Nest = sidebar **Accesos** (embed) o `manager.demo…` directo. Contrato: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md).

Cutover de `admin.` → Hetzner = fase 9; **no** sin que Adam lo nombre. Alternativa sin tocar `admin.`: A de `admin-preview.experiencebt.com.mx` → `5.78.215.109` + descomentar labels Traefik en `deploy/experiencebt-platform.yml`.

**GoDaddy (host nuevo, no cutover panel.):** A `manager.demo.experiencebt.com.mx` → `5.78.215.109`.
## Antes de la 1ª venta

- [ ] `.env` en `/opt/experiencebt` desde `deploy/experiencebt.env.example` (secretos reales, no placeholders).
- [ ] **Cargo por servicio:** Separado vs Incluido decidido; `PRICING_*` fijados (no cambiar después).
- [ ] Traefik: ACME **`letsencrypt`** prod (YR1/YR2 ya OK si el turno anterior cerró certs).
- [ ] `migrate deploy` + seed terror en Postgres del stack.
- [ ] **Cambiar contraseñas del seed** (`admin@terror.experiencebt.com.mx` / default `Terror.2026` — no dejar en prod). Login en **manager.terror…** (no existe `admin.terror…`; `admin.experiencebt…` es plataforma y sigue en DO).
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

- Cutover apex / `admin.experiencebt.com.mx` (fase 9).
- Apuntar `demo.` / `panel.` a este stack.
