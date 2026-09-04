# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-04
- **Rama:** cursor/print-lookup-fast

## 3 líneas
<<<<<<< HEAD
Integración en curso: print/gafete/access/RBAC en main. Merge agent sole — un merge a la vez.

## Hecho
- En curso merges del pedido Adam (print/gafete/access/RBAC).

## A medias
- Merge queue access/print/gafete en progreso.

## Siguiente
1. Terminar merges restantes.
2. RELEVO limpio + cerrar.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME
=======
Lookup de asistentes para imprimir (boletera + registro) acelerado: índices compuestos, select mínimo, AbortSignal/AbortController, lista rankeada con línea secundaria + icono print. Resto de merges `cursor/*` y MP tokens siguen pendientes. Sin cutover DNS.

## Hecho (este turno)
- **Boletera:** índices `Order(organizationId,status,buyerName|buyerEmail)`; `willcallLookup` rankeado + abort; taquilla `/buscar` y `/willcall` buscan al teclear con AbortController + print icon.
- **Registro:** índices nombre/empresa/etc.; `GET /api/registrations/lookup`; estadístico busca en servidor (no filtro cliente) + lista rankeada + link gafete.

## A medias
- Por mergear: `event-personalize`, `surface-brand-hydrate`, access-*, `demo-access-*`, `scanner-*`, `taquilla-willcall-actions`, `entry-email-block`, `order-resend-edit-email`, `import-skip-elisa`, **este** `print-lookup-fast`.
- Migraciones nuevas no aplicadas en Hetzner todavía.
- Access = ops interno only; promotor reports-only.
- Adam: MP tokens + webhook + smoke.

## Siguiente
1. Merge `cursor/print-lookup-fast` cuando Adam diga; aplicar migraciones Order/registrations.
2. Merges restantes access-* (internal-only).
3. DNS apex/admin/demo/panel **solo** con pedido explícito.

## No tocar
apex/admin/demo/panel DNS; EVENTO-ELISA; nexara ACME; Traefik restart global; `git reset --hard` sin pedido de Adam
>>>>>>> cursor/print-lookup-fast
