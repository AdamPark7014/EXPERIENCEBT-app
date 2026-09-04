# Checklist — vender en terror.experiencebt.com.mx

Ops corto antes de abrir venta real. DNS terror / taquilla.terror / manager.terror → Hetzner **ya está** (raíz viva `.com.mx`; `.com` es NXDOMAIN).

## Antes de la 1ª venta

- [ ] `.env` en `/opt/experiencebt` desde `deploy/experiencebt.env.example` (secretos reales, no placeholders).
- [ ] **Cargo por servicio:** Separado vs Incluido decidido; `PRICING_*` fijados (no cambiar después).
- [ ] Traefik: primer ACME con **`letsencrypt-staging`** (EBT-only); smoke OK → labels → **`letsencrypt`** prod. Ver `docs/TRAEFIK-STAGING-EBT.md`.
- [ ] `migrate deploy` + seed terror en Postgres del stack.
- [ ] **Cambiar contraseñas del seed** (`admin@terror…` / default local `Terror.2026` — no dejar en prod).
- [ ] Mercado Pago: `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET` en `.env`.
- [ ] Webhook MP (panel) →  
  `https://terror.experiencebt.com.mx/api/v1/payments/webhooks/mercadopago`
- [ ] Smoke: storefront, checkout test, webhook recibe, QR en mail/manager, scan taquilla.

## No hacer aún

- Cutover apex / `admin.experiencebt.com.mx` (fase 9).
- Apuntar `demo.` / `panel.` a este stack.
