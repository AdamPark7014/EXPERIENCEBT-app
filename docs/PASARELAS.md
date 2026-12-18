# Pasarelas de pago: una por cliente y por evento

Decisión de Adam (13-12-2026): cada cliente y cada evento cobra con **su** pasarela, llenada desde el panel. Nada
compartido: sin pasarela propia la venta en línea queda cerrada. La Feria de Puebla usa **CentumPay**
(https://centumpay.centum.mx/); Mercado Pago queda como proveedor disponible, no como predeterminado.

## Cómo se decide con qué cuenta se cobra

1. La pasarela **del evento** (Ajustes del evento → Pasarela).
2. Si no hay, la **de la organización** (Ajustes → Pagos → Pasarela de pagos).
3. La **predeterminada de la plataforma**, solo si la organización eligió «Predeterminada».
4. Si nada aplica: venta en línea cerrada (`/payments/config` responde `onlineSales: false`).

Taquilla y efectivo no pasan por la pasarela.

## Dónde vive cada cosa

| Qué | Dónde |
| --- | --- |
| Tabla de cuentas (`PaymentGatewayAccount`) | `packages/database/prisma/schema.prisma`, migración `20261213230000_payment_gateway_accounts` |
| Catálogo de proveedores y sus campos | `packages/payments/src/gateway/catalog.ts` |
| Cifrado de llaves (AES-256-GCM) | `packages/payments/src/security/vault.ts` |
| Resolución, guardado y vistas | `apps/api/src/modules/payment/payment-gateway.service.ts` |
| Rutas del panel (`/payments/gateway`) | `apps/api/src/modules/payment/payment-gateway.controller.ts` |
| Aviso de pago por cuenta | `POST /api/v1/payments/webhooks/:proveedor/:cuenta` (`payment.controller.ts`) |
| Formulario del panel | `apps/admin/components/payments/GatewayPanel.tsx` |
| Proveedor CentumPay | `packages/payments/src/providers/centumpay.provider.ts` |
| **Contrato de la API de CentumPay** | `packages/payments/src/centumpay/contract.ts` |
| Código temporal (TOTP) | `packages/payments/src/centumpay/totp.ts` |

## Llaves: reglas

- Cada cuenta tiene «Modo de la cuenta» en el panel: **Pruebas (sandbox)** usa la URL de pruebas de `contract.ts` y las
  llaves de pruebas del proveedor; **Cobro real**, la de producción.
- Se escriben en el panel y se guardan cifradas. El panel solo vuelve a mostrar los últimos 4 caracteres.
- La llave maestra es `PAYMENT_CREDENTIALS_KEY` en `/opt/experiencebt/.env` (generada en el servidor con
  `openssl rand -hex 32`). No va al repo ni a ningún chat. Si se pierde o cambia, las llaves guardadas ya no abren y
  hay que capturarlas otra vez.
- `PAYMENTS_LEGACY_ENV_GATEWAY=0` en producción: la pasarela global por variables (`MP_ACCESS_TOKEN`) queda apagada.
- El regreso del comprador y el aviso de pago usan el dominio de la tienda del propio cliente.
- Un aviso de pago de la cuenta de una organización solo puede tocar órdenes de esa organización, y la devolución sale
  de la misma cuenta que cobró (`gatewayAccountId` en el `PaymentIntent`).

## CentumPay: estado (18-12-2026)

Contrato confirmado contra su **Manual de Integración v1.00** (portal → Pagos a distancia → Documentación →
Descargar). Resumen de su API en `packages/payments/src/centumpay/contract.ts`.

- **Llaves:** API KEY, API SECRET, API TOTP y API HASH. Opcionales en el panel: «Sitio registrado en CentumPay»
  (`web_site`; si va vacío se usa la tienda del cliente) e «Identificador wl_name» (si va vacío, `wl_centumpay`).
- **Pruebas:** ambiente testnet con **llaves distintas que se piden a soporte de CentumPay**. En el panel se pone la
  cuenta en «Pruebas (sandbox)» y se usan `test-ecommapi-centumpay.centum.mx` y `test-api-centumpay.centum.mx`.
- **Cobro real cerrado** hasta terminar la homologación: `liveApproved: false` en `contract.ts`. Con eso, una cuenta en
  «Cobro real» deja la venta en línea cerrada y solo cobran cuentas en modo pruebas. Ojo: una cuenta en modo pruebas
  abre la venta de esa tienda con pagos de mentira; probar en un cliente o evento de prueba, no en la Feria.
- **Aviso de pago:** se registra solo al guardar la cuenta (`set_sale_webhook` + `test_sale_webhook`). Se valida el
  campo `auth` (HMAC-SHA256 con API SECRET) y luego se consulta `token_status`; la orden se ubica por el token de la
  venta.
- **No hay en la API:** devoluciones (se hacen en el portal de CentumPay), cancelar ligas, URL de regreso a la tienda,
  terminales físicas.

### Pasos para abrir el cobro real

1. Llaves testnet en un cliente de prueba (modo pruebas); compra de prueba aprobada y rechazada; revisar que la
   orden pasa a pagada sola por el aviso.
2. Poner `liveApproved: true`, desplegar la API.
3. Llaves reales en Ajustes → Pagos de la Feria, «Cobro real». Compra mínima real y devolución en el portal.

## Agregar otro proveedor

1. Clase en `packages/payments/src/providers/` que implemente `PaymentProvider` y use `ctx.account` (nunca variables
   globales).
2. Entrada en `GATEWAY_CATALOG` con sus campos.
3. Registrarla en `initDefaultProviders()` y sumar su valor al enum `PaymentGateway` (migración) y a
   `gatewayEnumFor` / `providerIdForGateway`.
4. Si cobra por liga, agregar su `type` en `apps/web/app/orders/[publicId]/page.tsx`.
