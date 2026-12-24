# CentumPay: cuenta única del servidor

Decisión de Adam (18-12-2026): **una sola cuenta CentumPay para todo** (ExperienceBT, Black Ticket y cualquier otro
servicio del servidor), guardada como secreto del servidor igual que la API de Cloudflare.

## Dónde vive

| Qué | Dónde |
| --- | --- |
| Secreto (fuente única) | `/opt/secrets/centumpay.env` en el Hetzner (5.78.215.109), permisos 600, dueño root |
| Copia local de Adam | `C:\dev\secrets\experiencebt\centumpay.env` y `centumpay-llaves.txt` |
| ExperienceBT | líneas `CENTUMPAY_*` en `/opt/experiencebt/.env` (las lee `ebt-api`; el worker no las necesita) |
| Black Ticket | líneas `CENTUMPAY_*` en `/opt/blackticket/.env` (las lee `bt-api`) |

Nunca va a un repo, un commit ni un chat.

## Variables

| Variable | Qué es |
| --- | --- |
| `CENTUMPAY_API_KEY` | API KEY (portal → Pagos a distancia → Documentación) |
| `CENTUMPAY_API_SECRET` | API SECRET: firma HMAC-SHA256 de cada llamada |
| `CENTUMPAY_API_TOTP` | Semilla base32 del código de 6 dígitos / 30 s |
| `CENTUMPAY_API_HASH` | Abre la ventana de pago (CheckOut) |
| `CENTUMPAY_WEBSITE` | Opcional. Sitio con el que se dio de alta el comercio (`web_site`). Vacío = la tienda de cada cliente |
| `CENTUMPAY_WL_NAME` | Opcional. `wl_name` que asigne CentumPay. Vacío = `wl_centumpay` |
| `CENTUMPAY_TEST_MODE` | `1` = ambiente de pruebas (llaves de pruebas de soporte CentumPay) |
| `CENTUMPAY_LIVE` | `1` = cobro real abierto. **Por sistema**: va en el `.env` de cada uno (no en el secreto común) y los scripts lo conservan |

## Cómo se cargan o se cambian

Adam: doble clic en `C:\dev\secrets\experiencebt\cargar-llaves-centumpay.bat` (copia de `deploy/` de este repo). Lee
`centumpay-llaves.txt`, escribe `/opt/secrets/centumpay.env` por SSH, lo copia a los `.env` de cada sistema (con
respaldo `.env.bak-centumpay-*`) y recrea solo `ebt-api` y `bt-api` con la misma imagen. No imprime
llaves. Para rotar llaves: cambiar el archivo de texto y volver a darle doble clic.

## Cómo la usa cada sistema

- **ExperienceBT:** la cuenta del servidor es la predeterminada de toda la plataforma (id `servidor`): cualquier cliente
  o evento sin pasarela propia cobra con ella, y gana sobre cualquier CentumPay guardada por cliente. Al arrancar, la
  API registra en CentumPay la dirección de avisos `https://admin.experiencebt.com.mx/api/v1/payments/webhooks/centumpay/servidor`
  (`PAYMENTS_WEBHOOK_ORIGIN` la cambia). CentumPay guarda **una sola** dirección por comercio: solo ExperienceBT la
  registra.
- **Black Ticket:** cobra con la misma cuenta; confirma sus ventas consultando `token_status` cada 30 s (worker →
  `POST /payments/reconcile/spei`), porque los avisos llegan a ExperienceBT.

## Para un servicio nuevo del servidor

1. En su compose: `env_file: [/opt/secrets/centumpay.env]` (o copiar las líneas a su `.env`).
2. Usar `@boletera/payments` (`centumPayCredentialsFromEnv()`, `CentumPayProvider`) o hablar directo con la API:
   - Producción `https://ecommapi-centumpay.centum.mx/ecommerce`, pruebas `https://test-ecommapi-centumpay.centum.mx/ecommerce`.
   - Todo es `POST` JSON `{ group: "wmx_api", method, token, api_key, data }` con
     `token = HMAC_SHA256_hex(API_SECRET, API_KEY + TOTP)`.
   - `get_token` crea la venta (carrito en `data.tx_info.cart`, tu id en `data.order_details.my_id`) → token de venta.
   - El comprador paga en `https://api-centumpay.centum.mx/CheckOut?ApiKey=…&Token=<venta>&Hash=<API_HASH>`.
   - `token_status` → `pending` / `approved` / `declined`. Confirmar SIEMPRE así antes de entregar.
   - No pidas `set_sale_webhook` desde otro servicio: quitaría los avisos a ExperienceBT. Concilia con `token_status`.
3. Devoluciones: CentumPay no las tiene por API; se hacen en su portal.

Detalle de la API: `packages/payments/src/centumpay/contract.ts`. Guía general de pasarelas: `docs/PASARELAS.md`.

## Notas de producción (18-12-2026)

- La firma `auth` de los avisos que describe el manual (p. 17) **no coincide** con los avisos reales. Ningún
  servicio debe decidir un pago por el aviso: siempre `token_status`. ExperienceBT además concilia sola cada 30 s
  los cobros pendientes de las últimas 6 h (timer dentro del api, `CENTUMPAY_RECONCILE=0` lo apaga).
- CentumPay responde 503 a ratos: las llamadas se reintentan con pausa (0.5 s, 1.5 s, 3 s).
- `web_site` aceptado: `https://boletos.blackticketapp.com` sin configurar `CENTUMPAY_WEBSITE`.
- En `get_token`, cada concepto lleva `price` (importe de la línea) **e** `item_price` (precio por unidad). Sin
  `item_price`, la ventana mostraba «$0.00 c/u» y el pago fallaba.
- `checkout_options: { client_name: false, client_phone: false, client_address: false }` quita el paso de datos
  personales de la ventana. No está en el manual. El correo siempre lo pide CentumPay.
- `token_status` **no devuelve el monto**, solo el estado. Al aprobar, la ventana mostró «Total $0.00» en el primer pago
  real de $1 (19-12-2026 UTC). El monto cobrado se confirma en el portal (Transacciones) o en el banco, no por la API.
