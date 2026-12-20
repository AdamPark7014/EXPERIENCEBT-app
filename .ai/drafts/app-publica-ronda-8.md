# App pública (comprador) · ronda 8: las funciones que faltan

Adam (20-12-2026): «para mí es un 5 de 10… hay muchos detallitos de funciones que faltan… llévalo a 10».
Las rondas 6–7 resolvieron la jerarquía visual y el QR dinámico. Esta ronda trata las **funciones**. Todo lo de aquí
se comprobó leyendo el código de `apps/api` y `apps/web` en `main` (20-12); donde la API no lo permite, se dice.

Fecha que manda: **la venta abre el 15-01-2027** (26 días). La feria es del 22-04 al 09-05-2027.

---

## 1. Qué hace la app hoy (Android = iOS)

| Área | Hoy | Archivo |
|---|---|---|
| Evento | `GET /discovery/events/feria-puebla-2027` (título, fechas, `offers`, `sale`, `queueEnabled`) + copy fijo del catálogo | `data/Api.kt`, `data/Catalogo.kt` |
| Pago | `GET /payments/config` → `onlineSales` | `Api.configPago` |
| Compra | `POST /inventory/holds` → `POST /orders` (`paymentMethod: CARD`, `Idempotency-Key`) → Custom Tab / SFSafari con `paymentAction.redirectUrl` → `GET /orders/:id/status` 6 veces | `AppModelo.comprar/revisar` |
| Cartera | Órdenes en `SharedPreferences` (Android) / archivo en Application Support (iOS), **sin cifrar**: `publicId`, `token`, `estado`, `pases` (llaves HMAC) | `data/Cartera.kt`, `Data/Cartera.swift` |
| Boleto | QR dinámico desde `/orders/:id/passes`, sin señal, brillo al máximo, pantalla encendida, «Usado», paginador | `PantallaCartera.kt`, `MisBoletos.swift` |
| Enlaces | `https://feriapuebla…/orders/<id>?token=` y `experiencebt://orden/<id>?token=` agregan a la cartera; pegar enlace a mano | `MainActivity.kt`, `Cartera.leerEnlace` |
| Avisarme | Solo abre el calendario del sistema con la hora de apertura | `ui/util/Acciones.kt` |
| Info | Cómo llegar (Mapas), fechas, FAQ fija, apariencia, compartir, enlaces web a ayuda/términos/privacidad | `PantallaInfo.kt`, `Info.swift` |

**No tiene:** cuenta, recuperar boletos sin el correo, detalle/recibo de la compra, fila virtual (lee `queueEnabled`
pero no manda `x-queue-pass`), notificaciones, total real con cargos, contacto de soporte, estados de orden
fallida/reembolsada.

## 2. Qué ofrecen la web y la API (y qué aplica a la Feria)

| Función | Web | API | ¿Aplica a la Feria? |
|---|---|---|---|
| Entrar / crear cuenta / olvidé contraseña | `/login`, `/login/forgot`, `/login/reset` | `POST /auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/refresh`, `GET /auth/me` | Sí (encendido en el header y pie de la tienda) |
| Google / Microsoft | Botones en `/login` | `oauth/*/start` + `callback` con cookie de `state` | **No para nativo** (ver §6) |
| Mi cuenta: compras | `/cuenta` | `GET /orders/mine` | Sí, con la regla de dueño (§3) |
| Detalle de orden | `/orders/[publicId]` | `GET /orders/:publicId?token=` | Sí |
| Reintentar pago | `/orders/[id]/pago` | (relee la orden; no hay endpoint de «nuevo link») | Sí, limitado |
| Transferir / aceptar | `/cuenta` pestaña Transferencias | `POST /tickets/transfer`, `/accept`, `GET /mine`, `POST /:id/cancel` | **No**: `transferAllowed: false` en la Feria |
| CFDI | `/cuenta` | `POST /orders/:publicId/cfdi` | **No**: 503 en producción (sin PAC) |
| PDF | quitado para en línea | `GET /orders/:id/tickets.pdf` → 400 en compras en línea | **No** (decisión 19-12) |
| Reventa | quitada | `/resale/*` → 410 | **No** (Adam: «reventa es ilegal») |
| Fila virtual | `QueueGate` | `POST /queue/:eventId/join`, `GET /queue/:eventId/status?ticket=` + header `x-queue-pass` en holds | Sí, si el admin la enciende (`metadata.queue.enabled`) |
| Lista de espera | `WaitlistSignup` (solo en `/events/[slug]` agotado) | `POST /waitlist/join` (público) | Solo si se agota (poco probable) |
| Código promocional | `/checkout` | `POST /campaigns/validate-code`, `promotionCode` en `/orders` y `/pricing/calculate-cart` | Sí (códigos de preventa desplegados 18-12) |
| Total con cargos | `lib/final-prices.ts` | `POST /pricing/calculate-cart` | **Sí: la app hoy no lo usa** |
| Push | — | No existe (sin FCM/APNs ni tokens de dispositivo) | Solo notificaciones **locales** |

## 3. Reglas y decisiones que limitan (no negociables en esta ronda)

- **Dueño de una compra** (`orders/order-ownership.ts`): una cuenta con correo/contraseña **nunca queda verificada**
  (no hay verificación de correo). Solo ve en `/orders/mine` lo que compró **con la sesión abierta**
  (`posOps.placedBy`). Las compras como invitado con su correo **no aparecen**. Google sí verifica, pero no sirve en
  nativo (§6). Consecuencia: la cuenta no sirve para «recuperar» compras viejas.
- **Llave de la orden** (`capabilityToken`, `auth/order-capability.ts`): la de `POST /orders` dura **45 días**. Quien
  compre el 15-01 la tiene vencida el ~01-03, antes de la feria. La del correo dura hasta el fin del evento + 1 día.
  `GET /orders/:publicId?token=` y `/orders/mine` devuelven una `capabilityToken` **nueva** de 45 días.
- Reventa apagada, transferencias apagadas en la Feria, sin PDF en línea, CFDI 503, sin reembolsos (`refundable:
  false`), sin reingreso.
- Contacto oficial (WhatsApp, correo): **pendiente (c) de Adam**, sin dato aún. Cartelera: pendiente (a), 18 «Por
  anunciar».

---

## 4. P0 — sin esto no es 10/10

Orden sugerido de trabajo: 4.1 → 4.2 → 4.3 → 4.4 → 4.5 → 4.6 → 4.7 → 4.8 → 4.9 → 4.10.

### 4.1 El total real antes de pagar (bug)

**Por qué:** «Pagar $N» se calcula en el teléfono (`precio × cantidad`). La API suma cargo por servicio e IVA
(`pricing.service.ts`: `total = subtotal + fees + taxes`). Si Adam pone cargo por servicio (pendiente), la app
cobra un monto distinto al que enseña. Ticketmaster/DICE muestran el total final desde el primer precio.

**API:** `POST /pricing/calculate-cart`
`{ "eventId", "items": [{ "offerId", "quantity" }], "promotionCode"? }` →
`{ subtotal, fees, taxes, total, discount, lines: [{ offerId, quantity, fees, taxes, total, … }] }` (cadenas).

**Pantallas:** Comprar → al cambiar la cantidad, pedir el total (debounce 300 ms, cancelar el anterior). Barra fija:
total en mono = `total`. Debajo de la tarjeta del boleto, lista agrupada «Resumen» (solo si `fees`/`taxes` > 0):
«Boletos (2)» `subtotal` · «Cargo por servicio» `fees` · «IVA» `taxes` · «Descuento» `−discount` · **«Total»**.
Mientras carga: raya en el total y el primario sigue activo con el último total válido.
**Bordes:** sin red → usar el último total válido; si nunca hubo, «Pagar» sin monto. Tras `POST /orders`, si
`totalAmount` ≠ total mostrado (±0.01), hoja «El total cambió a $X» con «Pagar $X» / «Cancelar» (libera apartados)
antes de abrir el cobro.

### 4.2 Fila virtual el día de la apertura

**Por qué:** el 15-01 es el pico de demanda. Si el admin enciende la fila, `POST /inventory/holds` responde 403
`QUEUE_REQUIRED` y la app hoy solo muestra un error: nadie puede comprar desde la app.

**API:** `POST /queue/{eventId}/join` (10/min) → uno de:
`{state:"open"}` · `{state:"waiting", ticket, turn, ahead, etaSeconds, admitPerMinute}` ·
`{state:"admitted", ticket, turn, pass, passExpiresAt}` · `{state:"expired", turn}`.
`GET /queue/{eventId}/status?ticket=` (60/min) → mismos estados. Al apartar: header `x-queue-pass: <pass>`.
Errores de holds: 403 `{code: "QUEUE_REQUIRED" | "QUEUE_PASS_EXPIRED" | "QUEUE_PASS_USED", message}`. Un pase vale
para 8 apartados.

**Flujo:** si `queueEnabled && ventaAbierta`, al tocar «Pagar» (o al entrar a Comprar en los primeros minutos)
→ `join`. Pantalla completa «Fila virtual» (modal, sin barra inferior):
- Esperando: título «Estás en la fila», número grande en mono «**1,284** personas delante de ti», «Tiempo estimado:
  ~4 min» (`etaSeconds`, redondear a minutos; < 60 s → «menos de un minuto»), barra de progreso
  `turn` vs `turn − ahead`, texto «No cierres la app: te pasamos solo cuando sea tu turno. No hace falta recargar.»
  Sondeo cada 5 s con ±1 s de azar; con 429 esperar 15 s.
- Admitido: háptico de éxito, «Es tu turno» + «Tienes 9:41 para apartar» (cuenta regresiva de `passExpiresAt`), regresa
  a Comprar con la hoja de datos abierta. Guardar `ticket`, `pass`, `passExpiresAt` en preferencias (por `eventId`)
  para sobrevivir a cerrar la app.
- Vencido / `QUEUE_PASS_EXPIRED` / `QUEUE_PASS_USED`: «Tu turno venció» + primario «Volver a formarme».
- `QUEUE_REQUIRED` aunque `queueEnabled` venga falso (caché): entrar a la fila sin mostrar error.
- Pantalla encendida mientras espera; en segundo plano no hay sondeo garantizado → al volver a primer plano,
  `status` de inmediato. iOS: no prometer aviso en segundo plano.

### 4.3 Estados de la orden completos (bug)

**Por qué:** una orden `FAILED`/`CANCELLED` que no se revisó en el momento se queda para siempre como «Confirmando
pago». `EstadoOrden.cancelada` busca `EXPIRED` (no existe en `OrderStatus`) y no conoce `REFUNDED`.

**Estados (`OrderStatus`):** `PENDING`, `COMPLETED`, `FAILED`, `CANCELLED`, `REFUNDED`, `PARTIALLY_REFUNDED`.

| Estado | Pastilla en la tarjeta | Pantalla del boleto |
|---|---|---|
| `PENDING` (< 30 min) | «Confirmando pago» (aviso) | «Confirmando tu pago» + «Continuar pago» si aún hay `urlPago` (ver abajo) + «Actualizar» |
| `PENDING` (> 30 min) | «Pago pendiente» | «Tu pago no se confirmó. Si se hizo un cargo, se refleja en minutos.» + «Actualizar» + «Quitar» |
| `FAILED` / `CANCELLED` | «Pago no completado» (neutro) | «No se completó el pago. No se hizo ningún cargo.» + «Comprar de nuevo» + «Quitar de este teléfono» |
| `FAILED` con `posOps.paidUnfulfilled` (de `GET /orders/:id`) | «Requiere atención» (error) | «Tu pago llegó cuando ya no había lugar. Te contactaremos para devolverlo.» + Contacto (4.8) |
| `REFUNDED` | «Reembolsada» | «Esta compra fue reembolsada; sus accesos ya no entran.» + «Quitar» |
| `PARTIALLY_REFUNDED` | «Reembolso parcial» | Los pases que siguen vigentes (los reembolsados ya no salen en `/passes`) |

Guardar `urlPago` y `creadaEn` en `OrdenGuardada` mientras esté `PENDING` (el apartado dura 30 min con CentumPay):
«Continuar pago» la reabre; pasado el tiempo, se oculta. Al reconciliar con `/passes`, si un pase guardado ya no
viene (transferido o reembolsado), quitarlo de la copia local.

### 4.4 Llave de la orden que no caduca antes de la feria (bug)

**Por qué:** ver §3. Con la llave vencida la app no puede refrescar pases ni estado (401) y, si se reinstala, el
comprador depende del correo. El QR guardado sigue sirviendo, pero «Usado» y cambios no llegan.

**App (sin tocar API):** cada vez que haya red al abrir la app o un boleto, llamar
`GET /orders/{publicId}?token={token}` y guardar el `capabilityToken` que regresa (dura 45 días desde hoy). Hacerlo
también en una tarea periódica semanal (WorkManager / `BGAppRefreshTask`). Si responde 401: conservar pases, pastilla
«Enlace vencido» y en el boleto «Vuelve a abrir el enlace “Ver mis boletos” de tu correo para actualizar este
boleto.» + «Recuperar mis boletos» (4.6).
**API (recomendado, cambio de una línea, requiere desplegar):** que `POST /orders` emita la llave con la misma
caducidad que el correo (`max(45 d, fin del evento + 1 d)`, como `orderPassesUrl`).

### 4.5 Detalle de la compra (recibo)

**Por qué:** hoy no hay dónde ver qué se pagó, cuánto, a nombre de quién ni el folio. Es lo primero que pide un
comprador en soporte; todas las apps de boletos lo tienen.

**API:** `GET /orders/{publicId}?token={token}` → campos usados: `publicId`, `status`, `createdAt`, `completedAt`,
`buyerName`, `buyerEmail`, `subtotal`, `fees`, `discountAmount`, `taxAmount`, `totalAmount`, `currency`,
`paymentMethod`, `channel`, `items[] { quantity, unitPrice, unitFees, subtotal, offer { name, zone } }`,
`event { title, startsAt, endsAt, venue { name, city, address } }`, `payment { status, method, gateway, processedAt }`,
`posOps.paidUnfulfilled`, `capabilityToken`. **Nunca mostrar `items[].tickets[].code`** (código fijo) en ventas `WEB`.

**Pantalla «Detalle de la compra»** (desde el boleto abierto: botón «Detalles» en la barra superior; en la tarjeta de
la cartera, menú «…»). Lista agrupada:
- Encabezado: título del evento, estado (pastilla), «Comprada el 15 ene 2027, 10:03» (mono).
- «Compra»: Folio `publicId` (mono, toque largo copia: «Folio copiado»), A nombre de, Correo, Método de pago
  («Tarjeta» / «SPEI» / «OXXO»).
- «Accesos»: «Entrada General × 2» `unitPrice`, Cargo por servicio, IVA, Descuento, **Total** (mono, negrita).
- «Ayuda con esta compra»: Contacto (4.8), «Copiar folio».
Guardar la última respuesta en la cartera para verla sin señal («Actualizado hace 3 h»). Errores: 404 → «No
encontramos esta compra»; 401 → caso de 4.4.

### 4.6 Recuperar mis boletos

**Por qué:** si el comprador cambia de teléfono, borra la app o compró en la web, hoy solo puede «pegar el enlace del
correo». La gente no encuentra el correo (spam, otra cuenta). Ticketmaster/Eventbrite recuperan con el correo.

**App, ya (sin API):** en «Agregar» y en la cartera vacía, la hoja ofrece:
1. «Pegar enlace del correo» (como hoy; en iOS usar `PasteButton` para no disparar el aviso de portapapeles; en
   Android leer el portapapeles solo al tocar).
2. «¿No encuentras el correo?» → texto: «Búscalo como “Ver mis boletos” de ExperienceBT, también en Spam y
   Promociones. Llegó al correo que escribiste al comprar.» + «Contactar soporte» (4.8).
3. Enlace de la web abierto en el teléfono (App Links) ya agrega solo: dejarlo dicho en la hoja.

**API nueva (P0 para 10/10, pequeña, requiere desplegar):** `POST /orders/recover` `{ email }`, público, `@Throttle`
3 por 15 min por IP, responde siempre `{ ok: true }` (sin revelar si existe). Encola por cada orden `COMPLETED` del
correo (tenant del host) el mismo correo de compra con `orderPassesUrl`. Reusa `resendOrderEmail` de admin/taquilla.
**Pantalla:** «Recuperar mis boletos» → campo «Correo con el que compraste» → «Enviar enlaces» →
«Si hay compras con ese correo, te enviamos sus enlaces. Ábrelos en este teléfono y tus boletos aparecerán aquí.»
Botón «Abrir mi correo» (intent de app de correo / `message://`). 429 → «Ya enviamos los enlaces. Espera unos
minutos para pedirlos otra vez.»

### 4.7 «Avisarme cuando abra» con notificación local

**Por qué:** hoy «Avisarme» solo abre el calendario. Lo nativo es una notificación (DICE, AXS: «Te avisamos»). No hay
push en la API, pero la hora es fija y conocida: basta una notificación local.

**Fuente:** `salesStartAt` del evento (o `sale.nextChangeAt`) de `/discovery/events/:slug`. Reprogramar en cada carga
si cambia; cancelar todo si `sale.canPurchase` ya es verdadero.

**Avisos:** T−24 h «Mañana abre la venta» / «La Feria de Puebla 2027 sale a la venta mañana a las 10:00.»; T−10 min
«La venta abre en 10 minutos» / «Ten listo tu método de pago.»; T «¡Ya está a la venta!» / «Compra tus boletos de la
Feria de Puebla 2027.» Tocar → abre la pestaña Comprar (deep link interno).

**Estados del botón (Inicio y Comprar):** sin activar → primario «Avisarme cuando abra»; tras activar → tonal
«Te avisaremos · 15 ene, 10:00» con ícono campana llena; tocar de nuevo → hoja «¿Dejar de avisarte?». Debajo, botón de
texto «Agregar al calendario» (lo de hoy).
**Permisos:** Android 13+ `POST_NOTIFICATIONS` (pedir solo al tocar, con explicación previa); programar con
`AlarmManager.setWindow` (ventana de 1 min; no pedir `SCHEDULE_EXACT_ALARM`) y reprogramar en `BOOT_COMPLETED`. iOS
`UNCalendarNotificationTrigger`. Si niega: toast «Activa las notificaciones en Ajustes para avisarte» + abrir el
calendario como respaldo.

### 4.8 Contacto y ayuda

**Por qué:** un comprador con un problema en la puerta no tiene a quién escribir desde la app.

**Pantalla:** Info → grupo «Ayuda»: «Escríbenos por WhatsApp» (abre `https://wa.me/<número>?text=` con «Hola, tengo
una duda con mi compra <folio>» si hay una orden), «Correo de soporte» (`mailto:` con asunto «Ayuda · <folio>» y en el
cuerpo versión de la app, sistema y folio; **nunca** el token), «Centro de ayuda» (web `/ayuda`), horario de atención.
El mismo bloque en Detalle de la compra y en los estados de error de 4.3.
**Bloqueado por dato:** número y correo oficiales (pendiente (c) de Adam). Hasta tenerlos: solo «Centro de ayuda» y
dejar los datos en `Catalogo` como `null` para que las filas no salgan. No inventar un número.

### 4.9 Términos a la vista al pagar y FAQ fiel

- Bajo el primario de la hoja de datos: «Al pagar aceptas los **Términos** y el **Aviso de privacidad**.» (enlaces).
  Lo piden las tiendas y la ley (PROFECO) en compras.
- FAQ: «¿Puedo pagar en efectivo?» dice «tarjeta, SPEI u OXXO» pero la app solo manda `CARD`; o se ofrece elegir
  método (P1) o el texto dice «En la app pagas con tarjeta».
- Agregar preguntas que hoy faltan y la API respalda: «¿Puedo pasar mi boleto a otra persona?» → «No. En la Feria
  los boletos no se transfieren ni se revenden: cómpralos solo aquí o en taquillas.» · «¿Puedo salir y volver a
  entrar?» → «No. Cada acceso entra una sola vez.» · «¿Hay reembolsos?» → «No, salvo cancelación del evento.»
  (`refundable: false`) · «¿Necesito imprimir?» → «No. Muestra el QR desde la app; cambia cada 15 s y funciona sin
  señal.» · «¿Factura?» → «Por ahora pide tu factura al organizador con tu folio.» (CFDI 503).

### 4.10 Accesibilidad y acabado nativo de las funciones nuevas

- Lector de pantalla: el QR se anuncia una vez («Código QR dinámico del acceso 1 de 2, válido»), **no** cada 15 s; la
  cuenta regresiva y «Cambia en N s» fuera de la región viva. Fila virtual: anunciar el cambio de posición como
  mucho cada 30 s y el «Es tu turno» de inmediato.
- Letra hasta 2.0 en las pantallas nuevas (fila, detalle, recuperar); objetivos ≥ 48; movimiento reducido.
- Hápticos: éxito al confirmar la compra y al ser admitido en la fila; selección en la cantidad (ya en iOS; igualar
  en Android, que hoy usa `TextHandleMove`).
- Capturas nuevas para el capataz (las dos plataformas, claro/oscuro, SE/chico, letra 2.0): `fila-espera`,
  `fila-turno`, `detalle-compra`, `recuperar`, `aviso-activo`, `orden-fallida`, `orden-reembolsada`,
  `comprar-desglose`. Agregar a la variante DEMO extras `-e pantalla <nombre>` / argumento `-pantalla`.

---

## 5. P1 — suma, pero no bloquea el 10 de la apertura

**5.1 Cuenta (entrar, crear, olvidé contraseña) con sesión segura.** Útil para que lo que compre con sesión abierta
salga en otros teléfonos y en la web. Valor limitado por §3 (no recupera compras como invitado).
- Contrato (cabecera `X-Client-Platform: android|ios`, ya la manda la app):
  `POST /auth/login {email, password}` y `POST /auth/register {email, password, firstName, lastName}` →
  `{ accessToken, user: { id, email, firstName, lastName, role, organizationId, permissions }, refreshToken, expiresIn: 900 }`.
  `POST /auth/refresh {refreshToken}` → mismo cuerpo, **rota** el refresh (30 días). Gracia de 30 s; reusar uno viejo
  fuera de la gracia **cierra todas las sesiones** → un solo refresh a la vez (mutex) y guardar el nuevo antes de
  cualquier otra llamada. `GET /auth/me` (Bearer). `POST /auth/forgot-password {email}` (3 por 15 min) → siempre
  `{ok, message}`; el enlace abre la **web** `/login/reset`. Errores: 401 `Invalid credentials`, 409 `Email already
  registered`, 429 `{message, retryAfterSeconds}` (bloqueo tras 5 fallos por correo+IP), 400 con `message[]` en inglés
  de class-validator → traducir (contraseña 8–128).
- `POST /auth/logout` **no revoca** el refresh de nativo (solo lee la cookie): borrar local. Cambio de API sugerido:
  aceptar `refreshToken` en el cuerpo.
- Guardar `refreshToken` en Keystore (Android: AES-GCM con llave de Android Keystore sobre DataStore; no
  `EncryptedSharedPreferences`, deprecado) / Keychain (iOS, `AfterFirstUnlockThisDeviceOnly`). `accessToken` solo en
  memoria. Excluir de la copia de seguridad.
- Con sesión: mandar `Authorization: Bearer` en `POST /orders` (queda `placedBy` → sale en `/orders/mine`). Al entrar,
  `GET /orders/mine?limit=100` → cada fila trae `publicId`, `status`, `totalAmount`, `event { title, startsAt, venue }`,
  `items[].tickets[]` y `capabilityToken` → fusionar en la cartera y bajar `/passes` de las `COMPLETED`.
- Pantallas: Info → fila «Tu cuenta» (sin sesión: «Entrar o crear cuenta» con texto «Para ver en cualquier teléfono
  lo que compres con sesión abierta. No es obligatorio para comprar.»). Hoja con pestañas «Entrar» / «Crear cuenta»,
  autocompletar de contraseñas del sistema, «Olvidé mi contraseña». Con sesión: nombre, correo, «Cerrar sesión»,
  «Eliminar mi cuenta».
- **Requisito de App Store 5.1.1(v):** si se crea cuenta en la app, debe poder eliminarse desde la app. **No hay
  endpoint** de borrado: hace falta API (`DELETE /auth/me`) o, como mínimo, un flujo web de solicitud. Sin eso, no
  meter registro en iOS.
- Recomendación: hacerla después de la apertura, junto con verificación de correo en la API (marcar `emailVerified`
  al completar `reset-password` o con un enlace de verificación), que es lo que de verdad la vuelve útil.

**5.2 Código promocional.** Campo plegable «¿Tienes un código?» en la hoja de datos. `POST /campaigns/validate-code
{code, eventId, userId: correo || "guest"}` → `{valid, discount, discountType, reason?}`; luego recalcular con
`calculate-cart` + `promotionCode` y mandar `promotionCode` en `POST /orders`. Copy: «Código aplicado: −$50» /
`reason` o «El código no es válido o ya expiró.»

**5.3 Elegir método de pago (SPEI/OXXO).** `payments/config.methods` trae `["CARD","SPEI","OXXO"]` con CentumPay
listo. Requiere mostrar instrucciones con `pendingPayment.reference`/`metadata` de `GET /orders/:id` y aceptar que la
orden queda `PENDING` horas. Probar primero con CentumPay que SPEI/OXXO existen de verdad en su cuenta.

**5.4 Recordatorios del día de visita.** Al tener un boleto `COMPLETED`: «Elige el día que vas» (fecha entre
`startsAt` y `endsAt`) → notificación local ese día a las 9:00 «Hoy es tu día de feria · Abre tu QR en la entrada»
que abre el boleto; más «Agregar al calendario». Si no elige día: una sola el día de inauguración.

**5.5 Compartir.** Botón compartir en el héroe de Inicio (hoy solo en Info) con el enlace a `/boletos`. Nunca
compartir el enlace del boleto (lleva el token): en el boleto, la acción es «Copiar folio».

**5.6 Cartera cifrada.** Las llaves HMAC y tokens van en claro. Android: cifrar el JSON con llave de Keystore;
iOS: `FileProtectionType.complete` o Keychain. Mantener la copia de seguridad del sistema solo si el cifrado lo
permite (si no, excluir y confiar en 4.6 para restaurar).

**5.7 Actualizar al jalar** en Mis boletos (estado + pases + llave), con «Actualizado hace N min».

## 6. Saltar o P2 (con razón)

| Función | Decisión | Razón |
|---|---|---|
| Transferir / aceptar boletos | **Saltar** | Feria con `transferAllowed: false` (API 400 «Este evento no permite transferencias»). Además, **hueco de API**: quien recibe no puede obtener su QR dinámico (`/passes` es por orden y excluye boletos transferidos; no hay pase por boleto). Si otro evento lo usa, primero `GET /tickets/:id/pass`. |
| CFDI / factura | **Saltar** (solo copy de 4.9) | 503 en producción, sin PAC. Además exige cuenta verificada. |
| Reventa | **Saltar** | Decisión de Adam 19-12 (410 en la API). |
| PDF de boletos | **Saltar** | Las compras en línea solo entran con QR dinámico (400 en la API). |
| Google / Microsoft en la app | **Saltar** | El `state` vive en cookie y `redirect_uri` va contra lista de la web; un Custom Tab no puede devolverlo a la app. Necesita PKCE nativo en la API. Si se agrega Google, Apple exige también «Iniciar sesión con Apple». |
| Lista de espera | **P2** | Solo tiene sentido agotado (cupo grande). Si se agota: hoja con correo y cantidad → `POST /waitlist/join {eventId, email, quantity?, offerId?}` + `Idempotency-Key`; 409 «Ya estás en la lista de espera». No usarla como «aviso de apertura»: el correo que manda dice «hay disponibilidad». |
| Push remoto | **P2** | No hay FCM/APNs ni registro de dispositivos en la API. Lo local cubre apertura y día de visita. |
| Cartelera / lineup | **P2** | No hay API de cartelera y Adam no ha decidido (pendiente (a)). Hoy: una fila «Cartelera 2027 · Próximamente» sin tarjetas vacías. |
| Mapa del recinto | **P2** | La Feria es admisión general sin mapa en la API. Si Adam da un croquis (accesos, Teatro del Pueblo, palenque, estacionamiento), imagen con zoom en Info. |
| Google Wallet / Apple Wallet | **Saltar** | Apple Wallet no rota códigos; Google Wallet rota con TOTP propio, no con el HMAC `qr-v2` que valida el torniquete. Un pase fijo no entra. |
| Widget / Live Activity | **P2** | Bonito el día de la visita, pero el QR no puede vivir en la pantalla de bloqueo sin las llaves fuera de la app. |
| Recorrido de bienvenida (onboarding) | **Saltar** | La app se entiende sola; Material y HIG desaconsejan pantallas de tutorial. Basta pedir notificaciones en contexto (4.7). |

## 7. Cambios de API que pide esta ronda (todos requieren desplegar con el sí de Adam)

1. **P0** `POST /orders/recover {email}` (4.6). ~40 líneas + prueba; reusa el correo de compra.
2. **P0** Llave de `POST /orders` con caducidad hasta el fin del evento (4.4). Una línea en `createOrder`.
3. P1 `POST /auth/logout` acepta `refreshToken` en el cuerpo (5.1).
4. P1 `DELETE /auth/me` o flujo de baja (5.1, App Store).
5. P1 marcar `emailVerified` al completar `reset-password` (5.1).
Sin 1 y 2 la app igual mejora (fallbacks descritos), pero no llega a 10.

## 8. Cómo se mide el 10

- Matriz de pruebas manuales: comprar sin cargos y con cargos (total = `totalAmount`); fila encendida en local con
  `metadata.queue = { enabled: true, admitPerMinute: 1 }` (esperar, turno, vencer, `QUEUE_PASS_USED`); orden
  `FAILED`, `CANCELLED`, `REFUNDED` en la cartera; llave vencida (token con `exp` pasado) → 401 → copia y aviso;
  recuperar por correo en local (Brevo de prueba o `devResetUrl`-style log); aviso de apertura con la hora del
  sistema adelantada; lector de pantalla en fila y boleto.
- Pruebas unitarias: parseo de los 4 estados de la fila; mapeo de `OrderStatus` → pastilla; fusión de
  `capabilityToken` nuevo sin perder pases; cálculo de horas de aviso (T−24 h, T−10 min, T) con zona
  `America/Mexico_City`.
- Capataz visual con las capturas nuevas de 4.10.
