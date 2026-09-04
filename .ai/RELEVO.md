# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** main

## 3 líneas
Terror live theming + PLATFORM/EVENT chrome + hubs en main; `manager-ui-polish` y `nuevo-cliente-wizard` mergeados. **PARAR:** WIP rescates concurrentes dejaron marcadores `<<<<<<<` en código (admin/shared/prisma generated). Access = ops interno only; promotor reports-only. MP necesita tokens. Sin cutover DNS apex/admin/demo/panel.

## Hecho
- Tokens B/N/plata + theming terror; kill #ff6a13 buyer; hubs/nav; platform-admin chrome.
- Merges: `manager-ui-polish`, `nuevo-cliente-wizard` (alta operable + TenantTheme bridge).
- `.ai/RELEVO.md` conflict markers (main vs platform-admin / manager-ui) resueltos a este estado.

## A medias / BLOQUEO
- **Adam:** el árbol tiene conflict markers commiteados vía WIP rescue (p.ej. `admin.service.ts`, `surface-brand.ts`, `admin.dto.ts`, `clients/*`, `events/page.tsx`, `platform-clients.ts`, `tenant.*`, `packages/shared/src/index.ts`, `packages/database/generated/client/index.d.ts`). No hay MERGE abierto. Un agente a la vez — no seguir mergeando `event-personalize` / hydrate / access-* hasta limpiar.
- Por mergear (cuando Adam diga cómo limpiar): `event-personalize`, `surface-brand-hydrate`, access-*, `demo-access-*`, `scanner-*`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`.
- **Access control policy:** solo ops internos; promotor = reports-only.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Adam decide limpieza de marcadores (¿restaurar limpio desde `fede2fa` + re-merge event-personalize, o resolver a mano?).
2. Un solo agente; merges restantes después.
3. DNS apex/admin/demo/panel **solo** con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global; `git reset --hard` sin pedido de Adam
