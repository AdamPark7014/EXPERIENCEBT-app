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

## CentumPay: lo que ya está y lo que falta

Hecho y probado (con un servidor falso): formulario con API KEY, API SECRET y API TOTP; creación del cobro; liga de
pago; regreso a la tienda del cliente; aviso de pago con firma y consulta del estado a la API (el cuerpo del aviso nunca
marca una orden como pagada); devolución total y parcial; código temporal según RFC 6238.

Falta **solo** confirmar el contrato contra su documentación, que no es pública: está en el portal, en
**Pagos a distancia → Documentación**. Hasta entonces `confirmed: false`, el proveedor no se registra y CentumPay no
cobra, aunque sus llaves ya se puedan guardar.

### Pasos para conectarlo (cuando Adam abra el portal)

1. Adam entra a CentumPay en su navegador y deja abierta «Pagos a distancia → Documentación». Nadie más teclea su
   contraseña.
2. Leer la documentación completa y llenar en `packages/payments/src/centumpay/contract.ts` cada punto marcado
   `CONFIRMAR`:
   - URL base de producción y de pruebas.
   - Autenticación: nombres de las cabeceras, qué se firma con API SECRET, y dígitos, periodo y algoritmo del TOTP.
   - Crear cobro o liga: ruta, campos del cuerpo y de la respuesta (id y liga de pago).
   - Consultar cobro: ruta y nombres exactos de los estados (`mapCentumPayStatus`).
   - Devolución: ruta y cuerpo, total y parcial.
   - Aviso de pago: cómo se valida (cabecera y qué se firma), dónde viene el id del cobro, reintentos.
   - Anotar aquí abajo todo servicio extra que ofrezcan (historial, conciliación, cancelar liga, cargos recurrentes,
     meses sin intereses, límites, códigos de error).
3. Poner `confirmed: true`, ajustar `src/centumpay/centumpay.test.ts` a los campos reales y correr
   `pnpm --filter @boletera/payments test`.
4. En `catalog.ts`, pasar CentumPay a `status: 'ready'`.
5. Desplegar la API. Adam captura sus tres llaves en el panel de la organización de la Feria (Ajustes → Pagos →
   CentumPay) y registra en CentumPay la «Dirección para avisos de pago» que muestra el panel.
6. Homologación en la Feria: una compra real de monto mínimo, ver que la orden pasa a pagada sola, que llega el
   boleto, y devolverla desde el panel. Después, abrir la venta.

### Servicios de la API de CentumPay

Pendiente de leer la documentación. No escribir aquí nada supuesto.

## Agregar otro proveedor

1. Clase en `packages/payments/src/providers/` que implemente `PaymentProvider` y use `ctx.account` (nunca variables
   globales).
2. Entrada en `GATEWAY_CATALOG` con sus campos.
3. Registrarla en `initDefaultProviders()` y sumar su valor al enum `PaymentGateway` (migración) y a
   `gatewayEnumFor` / `providerIdForGateway`.
4. Si cobra por liga, agregar su `type` en `apps/web/app/orders/[publicId]/page.tsx`.
