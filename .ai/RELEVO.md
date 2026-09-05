# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main
- **HEAD:** (cerrar escribe el hash)

## 3 líneas
Adam corrigió la frontera: **FICTI = solo panel + demo en DO**. Docs ya no dicen embed Nest bajo panel. Hetzner/terror intacto. No se tocó runtime Nest salvo docs.

## Hecho (este turno)
- Docs: `MAPA-PANELES.md`, `PANEL-ACCESS-EMBED.md`, `CHECKLIST-VENTA-TERROR.md`, `IMPORT-DEMO.md`, `deploy/README.md` — frontera clara, sin proxy Nest→FICTI.
- **No** se redeployó Hetzner. Código Nest `/embed/*` puede quedar huérfano; no es el camino FICTI.

## Smoke (desde ELISA DO)
- panel login 200; `/embed/access` y `/scanner` en panel → 404 Flask
- demo `/escanear` 200
- manager.terror scanner 200

## A medias / blockers — Adam
Ninguno para esta corrección. Accesos panel es minimal (enlace a escáner demo + KPIs). Ampliar solo si Adam lo pide **dentro de Flask DO**.

## No tocar
Terror Hetzner; cutover panel/demo DNS; reintroducir nginx Nest bajo panel.
