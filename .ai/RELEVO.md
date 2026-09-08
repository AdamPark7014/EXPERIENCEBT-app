# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(print): agente local QL-800 + Imprimir prueba

## 3 líneas
Agente local `tools/print-bridge` (127.0.0.1:9631) imprime etiquetas vía spooler
Windows `Brother QL-800`. Botón «Imprimir prueba» en taquilla Ajustes y admin
Dispositivos. Docs: `docs/IMPRESORA-QL800.md`. No toca Hetzner.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `c9f9e2b` — deepen event workspace modules (Agent 5).
- Shell GLOBAL↔EVENT, landings, workspace EN, density tokens.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno

- Disco: Windows tiene **Brother QL-800** (USB002), no Epson LabelWorks.
- Stack previo: taquilla ESC/POS + Web Serial + puente referenciado pero **sin** `tools/print-bridge`; face 5×8 Chrome; gafetes PDF.
- Nuevo: `tools/print-bridge` (server.mjs + print-label.ps1 + .env.example).
- `thermal.ts`: `printTestLabelViaBridge` + health enriquecido.
- UI: taquilla `/ajustes` «Imprimir prueba»; admin `/access/devices`.
- Smoke local: `POST /test` → paper `62mm x 29mm` OK.

## A medias / siguiente

- Filtrado órdenes por `eventId` en API (list select aún sin `event.id`).
- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
- Migración RBAC prod pendiente de Adam.
- Alta/edición team por evento en web.
- QL: ajustar `LABEL_*` al rollo DK real si 62×29 no es el cargado; QR en etiqueta aún no.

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
