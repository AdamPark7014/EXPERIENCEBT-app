# Fila virtual (preventas masivas)

Sala de espera para cuando una preventa recibe más compradores de los que el sistema o el inventario aguantan
(caso: feria de Puebla, apertura de venta). Inspirada en lo que hacen las boleteras grandes (ver
`docs/BENCHMARK-BOLETERAS.md`), pero sin servicio externo: vive en la API con Redis.

## Cómo se activa

Por evento, en `Event.metadata.queue`:

```json
{ "queue": { "enabled": true, "admitPerMinute": 300, "passMinutes": 10 } }
```

- `enabled`: solo `true` la enciende. Sin esto el evento vende normal (es lo predeterminado).
- `admitPerMinute`: cuántas personas pasan a comprar por minuto (1 a 100000).
- `passMinutes`: cuánto dura el pase para apartar boletos (2 a 60).

La configuración se lee cada 15 s, así que se puede subir o bajar el ritmo en plena preventa sin redeploy.

## Cómo funciona

1. La página del evento (`/events/[slug]`) y `/boletos` envuelven la compra con `QueueGate`
   (`apps/web/components/QueueGate.tsx`). Si el evento tiene fila, el comprador hace `POST /api/v1/queue/:eventId/join`
   y recibe un turno firmado.
2. Cada 5 s consulta `GET /api/v1/queue/:eventId/status?ticket=…`: ve cuántas personas tiene antes y el tiempo
   estimado. Redis libera turnos a ritmo fijo con un script Lua atómico (`virtual-queue.service.ts`); el tiempo sin
   gente en la fila no acumula turnos.
3. Cuando le toca recibe un pase firmado con vencimiento. La tienda lo manda en el encabezado `X-Queue-Pass` al apartar.
4. `POST /inventory/holds` y `/inventory/holds/best-available` rechazan con 403 `QUEUE_REQUIRED` o `QUEUE_PASS_EXPIRED`
   si la fila está activa y no hay pase válido. Taquilla, promotor, venue y admin con sesión no pasan por la fila.

Antes de que abra la venta no se dan turnos: quien se forma temprano espera con turno 0 y toma su número al abrir, así
que adelantarse no sirve para saltarse la fila. Una preventa con código cuenta como venta abierta.

## Seguridad y fallas

- Turnos y pases van firmados con HMAC-SHA256 (`QUEUE_SECRET`, o `JWT_SECRET` si no existe). No se pueden adelantar
  ni copiar a otro evento.
- Si Redis no responde, la fila se abre (se prefiere vender a tirar la preventa) y queda en el log de la API.
- Límites: 10 entradas a la fila por minuto y 60 consultas por minuto por IP.

## Pruebas

`pnpm --filter @boletera/api exec jest -c src/modules/virtual-queue/jest.config.cjs`
(con `REDIS_URL_TEST=redis://…` corre además la prueba de ritmo contra un Redis real).
