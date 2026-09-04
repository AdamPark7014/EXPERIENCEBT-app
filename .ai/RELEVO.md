# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
<<<<<<< HEAD
- **Rama:** main (merge ia-panels-hubs)

## 3 líneas
Merging cursor/* into main. ia-panels hubs + nav por superficie en curso; siguen platform-admin / manager-ui / nuevo-cliente / personalize / hydrate.

## Hecho
- Tokens B/N/plata, MP prep, buyer-ff6a13, deploy-iter, domain .com.mx.
- ia-panels-hubs (resolviendo).

## A medias
- Por mergear: platform-admin-panels, manager-ui-polish, nuevo-cliente-wizard, event-personalize, surface-brand-hydrate.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merges restantes.
2. Adam MP + recreate api.
=======
- **Rama:** cursor/platform-admin-panels

## 3 líneas
Chrome PLATFORM vs EVENT: `admin.*` → EXPERIENCEBT (wordmark, B/N/plata, nav clientes/tenants/temas/dominios + hub Operaciones); `manager.terror` → Casa del Terror. Sin cutover DNS admin./apex.

## Hecho
- `admin-surface` + `PLATFORM_NAV` / `MANAGER_NAV`; dashboard platform = `PlatformHome` hubs; manager = KPIs evento.
- Brand `data-brand=experiencebt` + LogoMark EBT; login AuthShell copy de plataforma; botones/accent plata.
- Quitados leftovers visibles TicketOS/Pumpkin en shell (comentario, glow naranja, keys `ebt.admin.*` con fallback legacy, SW cache `ebt-admin-shell-v1`).
- Paneles stub: tenants / themes / domains / billing / team; gate `tenant:manage`.
- Compose: labels admin-preview comentadas (no DNS cutover).

## A medias / falta vs pedido original
- Apex corporativo + `admin.` prod siguen DO. **No cutover.**
- Hubs subdivision organizador (`/operation` `/sales`…) viven en rama paralela `cursor/ia-panels-hubs` — no mezclar sin Adam.
- Mercado Pago / venta real; dump gafetes DO; rebuild API limpia; rotar seed.

## Siguiente
1. Smoke local Host spoof `admin-preview…` → EXPERIENCEBT + hubs; `manager.terror…` → Casa del Terror sin Clientes.
2. Merge a main cuando Adam apruebe (coordinar con ia-panels-hubs si quiere hubs organizer).
3. MP + cutover corporativo/admin solo con pedido explícito.
>>>>>>> cursor/platform-admin-panels

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
