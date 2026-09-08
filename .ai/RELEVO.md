# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(print): portable QL-800 bridge auto-detect + start script

## 3 líneas
Puente QL-800 portable: auto-detect Brother/QL-800, `GET /printers`, dropdown en
taquilla/admin (localStorage), `start.cmd`/`start.ps1` + `pnpm print-bridge`.
Docs multi-laptop; sin hostname fijo ni Hetzner→USB.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `31c1afd` — agente local QL-800 + Imprimir prueba.
- Shell GLOBAL↔EVENT, landings, workspace EN, density tokens.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno

- `tools/print-bridge/server.mjs`: resolve override → env listado → `/Brother\s*QL-?800/i` → `QL-800`; `GET /printers`; `PRINT_BRIDGE_TOKEN` opcional.
- `start.ps1` + `start.cmd`; `.env.example` con `PRINTER_NAME` vacío; root `pnpm print-bridge`.
- UI: dropdown impresoras (taquilla Ajustes + admin Dispositivos); URL default `127.0.0.1:9631`.
- `docs/IMPRESORA-QL800.md` reescrito para cualquier laptop.
- Smoke: `GET /health` + `/printers` en :9632 → `Brother QL-800` fuente `auto`.

## A medias / siguiente

- Filtrado órdenes por `eventId` en API (list select aún sin `event.id`).
- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
- Migración RBAC prod pendiente de Adam.
- Alta/edición team por evento en web.
- QL: QR en etiqueta aún no; ajustar `LABEL_*` al DK real si hace falta.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.
