# Bitácora ExperienceBT

Registro continuo para pasar entre sesiones (Claude Code, proyecto Experience-bt en claude.ai, Cursor) sin perder
contexto. Aquí va lo vigente: las últimas entradas, «Contexto fijo» y «Pendientes vivos». **La historia completa está en
`.ai/bitacora/`: no la leas entera, búscala.**

- **Al empezar:** lee este archivo. Antes de rehacer o cambiar algo, busca qué se decidió:
  `node scripts/bitacora.mjs buscar <palabras>` (títulos) o `buscar --completo <palabras>` (texto).
- **Al terminar:** entrada fechada de unas 10 líneas (qué se hizo, decisiones de Adam, archivos/PR/despliegues,
  pendientes) con `node scripts/bitacora.mjs agregar < entrada.md`, que también archiva las viejas. Actualiza
  «Pendientes vivos» (lo terminado se quita de ahí) y haz commit a `main`.
- **Nunca escribas secretos:** solo rutas a archivos, jamás contraseñas, tokens ni PINs.

Reglas de trabajo: `AGENTS.md`. `docs/DEPLOY-ITERATE.md`, solo al desplegar. Solo rama `main`.

---

## 02-01-2027 00:28–00:40 UTC (claude, nube + PC de Adam) · 82340caa en producción (API, panel y tienda)
- Adam aprobó con dos tarjetas (00:28 y 00:31 UTC; la PC solo acepta la que llega con su sesión ya abierta: abrirla antes de pedir el permiso).
- En vivo desde las 00:33 UTC: API `04009d719fa8`, panel `2444bd53571c`, tienda `9ab0083cdfc2`. Sin migración; taquilla y worker sin tocar. Regreso: `antes-82340caa` (= ebdf5a25).
- Comprobado: la foto de entrada, los íconos, el plano 3D y `sw.js` del panel ya responden como archivo; API sana; Feria inicio, `/boletos`, `/abonos` y entrada de taquilla 200; registros sin errores.
- Sin comprobar en vivo: pantallas internas con sesión y una compra de abono.
- Quedan 12 GB libres. No se borró nada: API, panel y tienda tienen tres copias (ebdf5a25, 7db20f67 y 7e020b0d); la regla es una.

## 01-01-2027 17:45–18:50 UTC (claude, nube) · Capataz de las pantallas nuevas; en main, sin desplegar
- Ronda final en los 11 anchos, claro y oscuro: tienda (abonos), panel del cliente (zonas, abonos, reportes) y consola (abonos y reportes, Accesos del evento) con 10 automático; revisadas también a ojo. El único fallo de la ronda completa del panel (un 502 a 360 px) fue del ensayo: repetido, 10.
- **Falla real en producción encontrada:** la imagen del panel deja sus archivos públicos en `public/public` (Next ya crea `public` por `lib/brand-file.ts` y `cp -a` anida). En vivo, la foto de entrada, íconos de módulos, `recinto3d.html` y `sw.js` del panel contestan una página. Corregido en los tres Dockerfile y `imagenes-servidor.yml` ahora lo prueba. Taquilla y tienda en vivo están bien.
- Abonos y reportes de un cliente dejan de ser pestaña de la ficha: página `/clients/:id/ventas`, con enlace junto a «Nuevo evento».
- Accesos del evento: la columna «Estación» enseñaba el id de la cuenta; ahora «Quién escaneó» con nombre (API `scannedByName`, sin migración). En tableta cabe sin desplazarse.
- La barra inferior del teléfono lleva cinco destinos como máximo (en los grandes eran seis); menú de tableta con botones de 44 px.
- Pruebas: API 823, panel, tienda y tipos en verde. Código: a293dd7, 5ee441b, 27413595.
- **Pendiente:** permiso de Adam para subir API, panel y tienda.

## 01-01-2027 13:01–17:45 UTC (claude, nube + PC de Adam) · ebdf5a25 en producción (API, panel y tienda)

- **Adam:** «Sí, súbelo» (13:01 UTC) y «Sí, súbelo a producción» (17:38 UTC): respaldo, migración y subida, sin borrar copias de regreso.
- **Respaldo:** `C:\dev\datos\respaldos-experiencebt\20270101-ebdf5a25.dump` (7 MB, legible).
- **Cambios (UTC):** migración `20270101120000_zone_tickets_online_passes_report_schedules` 17:41:06; API `8132eb35d71d` 17:41:23; panel `3be6d9fa5ca6` 17:41:31; tienda `ee0f2bc091d0` 17:41:38. Código igual a 915c107 más el cliente de Prisma generado. Taquilla y worker sin cambios.
- **Regreso:** `antes-ebdf5a25` (7db20f67) en las tres; siguen también las 7e020b0d. Si regresa la API, regresa también el panel; la migración se queda.
- **Revisado en vivo:** Feria (inicio, /boletos, /abonos), panel y taquilla responden 200; CentumPay registró sus avisos; Nexara sana; 14.1 GB libres.
- **Avisos falsos del ensayo (11:49:59 y 11:50:04 UTC):** solo dejaron una advertencia cada uno en el registro; no se revisó la base.
- **Sin probar en vivo:** compra de un abono, zona restringida en la puerta y envío de un reporte. Falta el capataz de diseño en las tres pantallas nuevas.
- **Quedó en el servidor:** `/opt/experiencebt/migra-20270101` y la imagen `node:22-alpine`, de la migración.

## 01-01-2027 11:31–12:15 UTC (claude, nube) · Zonas por boleto, abonos en línea y reportes por correo (SIN desplegar)

- **Adam (tarjeta, 11:31 UTC):** «Sí, las tres»: zonas de acceso, abonos en línea y reportes por correo, en ese orden. Solo construir; subir a producción no se ha preguntado.
- **Zonas:** cada zona acepta cualquier boleto o solo los tipos elegidos (`AccessZone.restricted` + `offers`; ver `docs/ACCESS-ZONES.md`). Se revisa al entrar; la salida es libre. Se edita en Zonas y en Evento → Accesos (también ExperienceBT). Las zonas existentes siguen aceptando todo hasta marcarlas.
- **Abonos:** `/abonos` en la tienda y «Abonos» en el panel. Una orden por fecha y un solo cobro; se entregan todas las fechas o ninguna (queda «pagado sin boletos» para devolver). Cada fecha se reembolsa por separado, a mano en el portal de CentumPay. Código: `season-online.service.ts`, `payment.service.ts`.
- **Reportes:** diario o semanal, hasta 10 correos, hora de México, «Enviar ahora». Salen del reloj de la API (`REPORT_SCHEDULES=0` lo apaga) y si fallan reintentan a los 15 min. El promotor los ve y los recibe, no los programa (regla de solo lectura del 13-12-2026).
- **También corregido:** error 500 cuando un comprador nuevo tocaba dos veces «Pagar»; motivos de rechazo en inglés en Evento → Accesos.
- **Ensayo local** con pagos y correos simulados: compra de 3 fechas, doble toque, último abono disputado, pago tardío, rechazo por zona, reembolso de una fecha, envío automático una sola vez. **Pruebas:** API, tienda, panel y taquilla pasan (las dos que fallaron se actualizaron y repitieron solas). `pnpm lint` de la API no corre: le falta configuración.
- **Incidente:** en el primer ensayo el simulador mandó 2 avisos de pago falsos (claves `SIM…`, sin datos personales) a `admin.experiencebt.com.mx`. Según el código no cambian nada, solo dejan una advertencia en el registro; no se revisó en el servidor. El simulador ya bloquea toda salida.
- **Pendiente:** sí de Adam para aplicar la migración `20270101120000_zone_tickets_online_passes_report_schedules` (solo agrega) y subir API, panel y tienda. Las apps traen el aviso nuevo de rechazo en la siguiente versión.

## 01-01-2027 11:29–11:45 UTC (claude, nube) · Revisión de qué le falta al sistema (sin cambios de código)

- **Adam (11:29 UTC):** «Lo de la feria no me preguntes ahorita nada, solo dime qué falta del sistema.»
- Se leyeron pendientes, hilos y código. La tienda, el panel y la taquilla respondieron 200; el vigía está en verde.
- **Funciones que faltan, comprobado en el código:** los boletos no se ligan a zonas de acceso (`AccessZone` no tiene relación con tipos de boleto); factura CFDI sin PAC (`billing.service.ts` la rechaza a propósito); CentumPay no devuelve por API (`centumpay.provider.ts`); abonos sin cobro en línea (`season.controller.ts`); no hay reportes programados por correo ni Apple/Google Wallet.
- **Sin publicar:** apps solo en TestFlight y Play interna; instaladores de Windows en el borrador `escritorio-borrador`.
- **Sin probar en real:** cobro de CentumPay, impresora, terminal bancaria y apps en teléfonos.
- **Ya hecho aunque «Pendientes vivos» lo liste abierto:** verificación en dos pasos, llaves de avisos push y preguntas sin respuesta del asistente en el panel.
- **Siguiente propuesto:** ligar boletos a zonas.

## 30-12-2026 17:28–17:45 UTC (claude, nube + PC de Adam) · 7db20f67 en producción (API, panel y tienda)

- **Adam (17:28:38 UTC):** «Sí, sube API, panel y tienda, versión 7db20f67, y quita sus copias de regreso anteriores.»
- **Cambios:** API 17:31:28, panel 17:31:50, tienda 17:32:07 UTC. Lleva las correcciones del ensayo de apertura (afa4d523). La taquilla sigue en 7e020b0d y conserva su copia 8dd40552.
- **Sin respaldo**, como pidió Adam; no hay migraciones.
- **Revisado en vivo:** Feria, panel y taquilla abren sin errores; la fila de la Feria responde «waiting» con turno 0; CentumPay registró sus avisos al primer intento.
- **Avisos ajenos de CentumPay, revisado:** los 4 llegaron en los 50 s siguientes a nuestro propio registro; son sus pruebas, no ventas. Black Ticket usa otra dirección de comercio y confirma sus pagos consultando, así que no le afecta.

## 30-12-2026 07:40–08:25 UTC (claude, nube) · Ensayo completo de la apertura de la Feria (afa4d52, SIN desplegar)

- **Adam (tarjeta):** «Sí, ensayar todo junto» y corregir lo que falle, sin tocar el sitio en vivo.
- **Entorno:** tienda, panel, taquilla, API, base, fila, CentumPay y correo de mentira en la nube, con el reloj en el 15-ene y el 22-abr de 2027 y toda salida a internet bloqueada. Guiones en `/mnt/project-files/ensayo-feria/ensayo-scripts.tgz`.
- **Salió bien:** apertura sola a las 10:00; 800 personas de golpe (640 pagos, 640 correos, 0 errores, inventario cuadrado); taquilla, anulación, reembolso con correo, corte; puerta con 393 entradas seguidas (p95 90 ms), capturas viejas y boletos repetidos negados. Compra, venta, lectura, reembolso y corte también con el código de red de las apps Android (sin emulador; en iPhone no se probó).
- **Corregido, API:** formarse antes de abrir daba un pase para saltarse la fila (ahora el número se toma al abrir); el enlace dado antes de pagar vencía a los 45 días y en abril no abría los boletos; un boleto con reembolso total en trámite entraba; un boleto reembolsado y revendido negaba a su nuevo dueño; anular una venta con boletos ya usados inflaba la disponibilidad.
- **Corregido, tienda y panel:** quien paga y vuelve al inicio ve «Tus boletos están listos»; botón «Retirar solicitud» en el reembolso (`POST payments/refunds/:id/cancel`); aviso de reembolso legible en oscuro.
- **Pruebas:** API 801 (contrato regenerado y fila repetidos tras el último cambio), tienda 59, panel 16, taquilla 12. Sin migraciones.
- **Pendiente:** desplegar API, panel y tienda con permiso de Adam. Por decidir: una entrada General pasa en una puerta puesta en zona «Staff», porque los boletos no se ligan a zonas.

## 30-12-2026 03:45–07:40 UTC (claude, nube) · Apps: equipo 1.8.8 y público 1.9.8 en TestFlight y Play interna

- **Adam (03:45 UTC):** seguir con todo y gastar menos tokens sin perder calidad.
- **Falla grave de Android (equipo), arreglada en fcf0b2bd:** ventas guardadas sin red, reembolsos, asignar boletos, crear y editar roles y zonas de acceso no salían del teléfono. `Map<String, Any?>` sin `@JvmSuppressWildcards` hace que Retrofit truene al usar la llamada. iPhone no la tenía. `LlamadasApiTest` arma todas las llamadas y el recorrido de capturas falla si una venta guardada no llega.
- **Taquilla (b00dbed6):** un cobro sin respuesta se reintenta con el mismo folio; lista «Ventas guardadas» para resolver las rechazadas e imprimir las registradas; no se cierra turno con ventas guardadas.
- **Cortesías (b00dbed6):** mandan `batchId`; la API en producción (7e020b0d) ya lo acepta.
- **Público (ad730cce):** apartado con señal lenta, un pago fallido no suelta los lugares, aviso local cuando toca en la fila, errores en español.
- **Pruebas:** Android, iPhone y iPad en verde con datos de prueba. Sin probar con cuentas reales.

## Contexto fijo

- **Repo:** GitHub `AdamPark7014/EXPERIENCEBT-app` (local `C:\dev\apps\EXPERIENCEBT-app`).
- **Arquitectura:** cada evento es un tenant por subdominio `{slug}.experiencebt.com.mx`, con superficies
  `taquilla.`, `manager.`, `admin.`, `acceso.{slug}`; consola central en `admin.experiencebt.com.mx`.
- **Tenant nuevo:** brand en `packages/shared` (`surface-brand.ts`, `brand-presets.ts`), tokens en
  `packages/ui` `brands.scss`, copy en `apps/web/lib/event-config.ts`, seed en `packages/database/scripts/seed-*.ts`,
  labels de Traefik y CORS en `deploy/experiencebt-platform.yml`.
- **Producción:** VPS Hetzner 5.78.215.109 (SSH puerto 2222, `/opt/experiencebt`). Builds y push con scripts
  PowerShell desde la PC de Adam.
- **Cuidado DNS/ACME:** un host sin registro DNS en Traefik quema intentos ACME. Activar rutas solo cuando exista el DNS.
- **Pagos en línea:** solo CentumPay; Mercado Pago lo descartó Adam el 13-12-2026.
- **Evento activo único:** Feria de Puebla 2027 (tenant `feriapuebla`, evento `feria-puebla-2027`) en
  https://feriapuebla.experiencebt.com.mx.

---

## Pendientes vivos

Actualizado: 02-01-2027, 00:40 UTC. En producción 82340caa en API, panel y tienda (regreso: `antes-82340caa`, que es ebdf5a25) y 7e020b0d en taquilla (regreso: 8dd40552).

- **(01-01) Zonas por boleto, abonos en línea y reportes por correo:** en vivo con ebdf5a25 desde las 17:41 UTC. Falta marcar en cada recinto qué boletos entran por cada zona, publicar un abono y programar un reporte; probar los tres en vivo. El abono que registra el personal (`POST season/purchase`) sigue sin emitir boletos y las apps no venden abonos.
- **(02-01) Limpieza del servidor:** con permiso de Adam, quitar las copias 7db20f67 y 7e020b0d de API, panel y tienda (regla de una por parte) y `/opt/experiencebt/migra-20270101`.
- **(01-01) Siguen faltando:** PAC para facturas, devolución por API de CentumPay y Wallet (fuera de esta ronda).
- **(30-12) Ensayo de la apertura (afa4d52):** en vivo con 7db20f67 desde las 17:32 UTC.
- **(30-12) Gasto de tokens:** al terminar la ronda actual de apps, panel y tienda, el coordinador abre un hilo nuevo por ronda (elección suya, Adam puede cambiarla); lo programado o a medias se cierra en su hilo. Falta que Adam cambie el párrafo «Bitácora» de las instrucciones del proyecto.

- **(29-12) Respaldo diario de la base:** instalado y probado; **en pausa por decisión de Adam (30-12 07:34 UTC)**: no hay datos reales todavía, no proponer ni revisar respaldos hasta que los haya o él lo pida.
- **(29-12) Revisión general (dependencias, marcos, 413, tipos):** en producción desde las 18:53 UTC con 3c0c4c24; `sharp` 0.35.5 probado dentro del contenedor de la API y `frame-ancestors 'self'` visto en vivo en panel y taquilla. Quedan como están, por ahora: `nodemailer` 10, `zod` 4 y el registro de FICTI (Next 14).
- **(30-12) Taquilla sin internet, panel con la conexión cortada y contraseña nueva para el equipo ExperienceBT:** en producción con 8dd40552. Probar una venta sin internet con la impresora real.
- **(30-12) Pagos sin avisos de CentumPay, corte con ventas anuladas:** en vivo con 7e020b0d desde las 05:27 UTC. CentumPay registró sus avisos al primer intento.
- **(30-12) Espacio del servidor:** 9.4 GB libres (mínimo 8.4). Las imágenes se cargan por flujo desde la PC.
- **(30-12) Asientos con el mismo nombre en una zona:** corregido y en producción con 8dd40552. Un mapa hecho antes se corrige al volver a crear sus boletos; prueba-noche ya tiene ventas y se queda como está.
- **(30-12) Fila virtual que no se detiene y apertura más ligera (tienda):** en vivo con 7e020b0d desde las 05:27 UTC.
- **(30-12) Mapa de asientos nuevo y cambios en vivo:** en vivo con 8dd40552 desde las 03:17 UTC. Falta verlo en Noche con un teléfono real (pellizco) y una compra.
- **(29-12) Cuenta que no se cierra sola, comprar recién entrado y regreso del banco:** en vivo con 1ecb6d00 desde el 30-12 01:26 UTC. Revisadas las páginas públicas de la Feria; falta probarlo con una cuenta real.
- **(29-12) Sin doble cobro al volver del banco, señal lenta y hora mal puesta (013d7949):** en vivo con 3c0c4c24; en producción no había apartados repetidos entre órdenes. En la Feria se revisaron las páginas públicas y que se guarde de qué enlace llegó la visita. Falta verlo con una compra real, cuando abra la venta.
- **(29-12) Verificación en dos pasos y aviso de correos (d44776a6), tienda 24795339:** en producción desde las 01:26 UTC del 30-12 (1ecb6d00). Falta activarla y entrar con una cuenta real.
- **(29-12) Descargas completas, Auditoría, aviso a compradores y errores claros:** en producción desde las 06:45 UTC (651ace0d); falta verlo con sesión. Después: que las apps manden `notify`, y ver el tope diario de Brevo.
- **(29-12) Después de comprar (reembolso parcial, evento cancelado, recibir un boleto, perfil):** en producción desde 08:09 UTC con 8ef5aa2e; en vivo se revisaron las páginas públicas de la Feria y la entrada para recibir un boleto. Falta verlo con una cuenta y un reembolso reales.
- **(29-12) Correos nuevos, contraseña por tienda, 3D al llegar y letra grande (693072f3):** en producción desde 06:45 UTC con 651ace0d; la Feria revisada en vivo (9 páginas, teléfono y escritorio, sin errores ni cortes). Falta ver un correo real en Gmail y iPhone, y Payasos y Noche en vivo.
- **(28-12) Tienda b8c74ea2 en producción:** revisada en la Feria; falta ver Payasos y Noche en vivo, la cuenta con sesión real y un pago real.
- **(28-12) Tienda 142a4ed8 en producción:** revisada en la Feria; falta ver Payasos y Noche en vivo y la cuenta con una sesión real.
- **(28-12) Tipos de boleto, publicar, equipo y corte (entrada 09:50):** en producción desde 142a4ed8 (11:21 UTC); falta verlo con sesión.
- **(28-12) Reportes y devoluciones al tamaño de la Feria, pago a medias en la tienda (b8c74ea2):** en producción desde las 18:09 UTC; falta verlo con sesión en vivo.
- **(28-12) Puerta por teléfono, buscar y entregar en una pantalla (e7b7c009):** en producción desde las 19:33 UTC; falta probar una entrega real con impresora.
- **(28-12) Compra de varios tipos, evento con varios boletos y escáner (6c726656):** en producción desde las 13:03 UTC; falta verlo con sesión en vivo.
- **(28-12) e5aa5dbd en producción (API, panel, taquilla y tienda), fila de la Feria encendida:** falta verlo con sesión.
- **(28-12) Apertura del 15 de enero:** tienda que abre sola y fila virtual (1,000 por minuto) en producción desde e5aa5dbd, 28-12. Falta que Adam vea en su teléfono la app 1.7.1 (TestFlight y Play interna) con «Prueba de pago de $1»: fila encendida y venta que abra en 5 minutos; al terminar, apagar la fila.
- **(28-12) 40a3e02c en producción (API, panel, taquilla y tienda):** falta verlo con sesión: devoluciones de evento cancelado, avisos de dinero en Inicio, PDF de taquilla; y probar una devolución real en el portal de CentumPay.
- **(28-12) Apertura de la Feria, 15-01-2027 10:00:** (Adam, 28-12 10:12 UTC: sus pendientes de precio, contacto y pruebas quedan para después; no volver a pedírselos por ahora. Sigue la revisión del precio del 11 de enero.) Adam debe confirmar con la Feria precio y cargo; **si no llega antes, mover la fecha de venta** (hoy abriría a $1). Fallas de cobro corregidas y en producción. Pruebas de Adam en el evento de $1: compra real, taquilla con sesión y escaneo. Falta el contacto para compradores.
- **(28-12) Reembolsos = todo menos el cargo por servicio (Adam):** cálculo, panel, correo (962e2faf) y textos (7d6e5c3) en main y ensayados con pagos simulados; falta subirlos juntos y corregir el texto de la app del equipo. Evento cancelado o cobro sin boleto: se devuelve el 100 %.
- **(28-12) Impresoras térmicas (617f20b5):** API en producción (a6677bf5, tabla `Printer` creada; la ruta responde 401 sin sesión) y app del equipo 1.5.0 en prueba interna. Adam debe elegir impresora; probar en papel y leer el QR en la puerta. Al pasar Android a targetSdk 37 hay que pedir el permiso de red local.
- **(27-12) Panel y taquilla (fd829cb1):** en producción; falta verlos con sesión. Probar terminal bancaria e impresora reales.
- **(27-12) API, panel y taquilla a3414815:** en producción; falta verlos con sesión iniciada.
- **(27-12) API, panel y taquilla bf169762:** en producción. Liberar espacio antes de otra carga (8.73 GB; Nexara falla bajo 8.03).
- **(27-12, 03:46 UTC) Panel y taquilla nuevos en vivo (87e9d30e):** falta verlos en vivo con sesión. Decidir si la cuenta de plataforma cobra eventos de cualquier cliente. Liberar espacio antes de la próxima subida (8.8 GB libres).
- **(27-12) Tienda:** en producción e5aa5dbd (revisada en vivo 28-12 07:29 UTC: cuenta regresiva y apertura del 15 de enero, 8 enlaces sin errores). Por subir, sin prisa: en /boletos, «deja esta página abierta» solo el día de la apertura. Por hacer: foto de Noche desde el panel y contacto visible (correo o teléfono) cuando Adam lo confirme. Falta: volver a medir con el capataz, fotos propias para Payasos y Noche (se repiten; una de Noche trae «MARSIN16») y probar un cobro real.
- **(30-12) Apps (en TestFlight y Play interna van público 1.9.8 y equipo 1.8.8):** ver «De dónde llegan las compras» con una cuenta real; ver el widget en un teléfono; probar el login con código (el servidor ya lo pide desde 1ecb6d00) y, con cuentas reales, reenviar boletos y la fila virtual; probar en un Android real un reembolso y una venta de taquilla sin red (antes de 1.8.8 no se enviaban). Para cuando Adam quiera, no pedírselo ahora: ensayar la apertura sola con fila, impresora con papel real, y probar puerta y compra completa en teléfonos reales.
- **(26-12, 22:00 UTC) Panel, taquilla y tienda nuevos en producción (aaba1ca):** falta medir con el capataz, probar en taquilla un cobro con tarjeta y un evento con mapa, y decidir si se borran `ebt-copia-db` y `ebt-copia-redis`.
- **(26-12, 21:05 UTC) Después de 8819322:** poner las cinco fotos desde el panel, rearmar Payasos y Noche con la IA, publicar y medir. Antes de la próxima subida, quitar del servidor las `antes-8819322` y `ab24e766` con el sí de Adam (9.09 GB libres). Decidir qué hacer con los 68 archivos sin commitear de la PC.
- **(as) App del comprador a tiendas (20-12):** subidas automáticas por API a TestFlight y a prueba interna de Play
  (Ola 2 incluida). Faltan capturas de tienda, ficha y privacidad; Adam debe agregarse a un grupo interno de TestFlight. Faltan de Adam: WhatsApp y correo oficiales, razón social
  para el aviso de privacidad, permiso de marca «Feria de Puebla» y las 8 decisiones de `.ai/drafts/app-publica-ronda-9.md`
  §8. API de d7a2e60 y eb433b9 en producción (20-12 19:12). Sin desplegar: ola 3 de la API (trae migración `push_devices`).
  **20-12 08:50:** llave de subida creada y AAB 1.0.0 (1) firmado en
  `C:\dev\datos\capataz\experiencebt-app-publica\play\ExperienceBT-Boletos-1.0.0.aab`; los 4 secretos
  `ANDROID_BOLETOS_*` ya están en GitHub. Adam ya subió ese AAB (09:11). Las siguientes van por
  `mobile-public-play.yml` con `PLAY_SERVICE_ACCOUNT_JSON` (cargado); falta dar acceso a la cuenta de servicio en Play
  Console. **20-12 09:36:** iOS 1.0.0 (1006) subido a TestFlight por `mobile-public-testflight.yml` (ejecución 50608066204).

- **(ar) Recuperar mis boletos (20-12):** API en producción (291d4a0d7683, c47e4cc; respaldo
  `rollback-20261220-recuperar`). Pantalla web hecha en 34ddbb5 (`/recuperar`), **falta desplegar la tienda**.

- **(at) Ola 3 de la app (20-12):** API (asistente + push, migración `push_devices`) en main esperando el sí de Adam para
  producción. Llaves de push pendientes de Adam (ver entrada 18:45–20:05). Falta en la app: cuenta entre teléfonos; en el
  panel: «Preguntas que tu FAQ no responde» (`AssistantService.unanswered`).

- **(ap) Reventa apagada (19-12): hecho** en api (b6edde0cbb1c, 410), tienda y admin (entradas 19:54 y 17:10). Queda:
  revisar el `Tenant not found` cada 30 s desde un host interno (respaldos viejos borrados 19-12 22:10, disco 91 %).

- **(ao) Seguridad «1 de 10» (19-12):** 23 arreglos **desplegados** (api, worker y taquilla desde 5c1a80d, 08:48–08:55
  UTC; entrada 08:15). Respaldos `experiencebt-{api,worker,taquilla}:rollback-20261219-seguridad`. Quedan abiertos: sin 2FA
  para el personal; token de la orden en `?token=`; reventa sin cobro real (aceptar una oferta entrega el boleto sin
  pago); reembolso con CentumPay es manual; caché offline del escáner puede guardar códigos viejos tras transferir.

- **(aq) Panel a 10 (20-12):** Adam lo ve en 5–7 y pide no parar hasta 10, funciones incluidas. Producción: admin
  0ddf454; 663cc51 desplegándose (respaldo ronda9). En main sin subir: 4938d10, cb9b5a8, bb77ff8, 486d060 (corregir
  correo, promotor sin botones que fallan, comparación con la edición pasada, exportar órdenes). Respaldos del panel:
  ronda7, ronda8 (+ ronda9). Ideas siguientes: reportes por correo, enlaces con seguimiento, entradas por puerta.

- **(an) «Cromo y escenario» y ronda nocturna (19-12):** admin en producción hasta fe7ee00; en `main` faltan por
  subir ec5b674…3a2964c (arreglos del capataz y ritmo de venta). Tienda web compilada en la PC de Adam, espera su «sí» en
  el hilo. Pendiente: capataz de escritorio y del promotor, disco del servidor al 96 %. QR dinámico: **API en
  producción desde 21:52 UTC** (a8aba9476d15, ya da `/passes`; acceso en línea solo con QR dinámico); falta subir la
  tienda 21834eb (hilo de diseño) y revisar la app del comprador. Falta que Adam diga precio real y
  cargo por servicio de la Entrada General (hoy $1 y $0) antes del 15 de enero.

- **(al) Correo (19-12):** ExperienceBT **ya envía** por Brevo desde las 21:19 UTC (prueba entregada a Adam). Queda
  solo Black Ticket: `bt-api` tiene `MAIL_FROM` pero ninguna llave ni SMTP; su remitente `noreply@blackticketapp.com`
  y su dominio ya están verificados en la misma cuenta. Falta cargarle la llave igual que a ExperienceBT.
- **(am) Pago real de $1 en Black Ticket (19-12):** tiene los mismos arreglos de CentumPay (3611adf) y conciliación cada
  30 s en el worker, pero aún sin ningún pago completado. Falta que Adam pague $1 ahí y que confirme en su banco el
  cargo de $1 de la orden a7b5fd31 de ExperienceBT.

- **(aj) App del comprador f091eae (18-12):** necesita versión nueva en tiendas (la web 6fb459f ya está arriba).
- **(ak) Capataz de la compra (18-12):** 10/10 local con datos reales y desplegado el 18-12 (63ca1a3). Regla
  `compra-sin-boletos` corregida el 19-12. Falta solo repetir el capataz en producción tras el próximo despliegue.
- **(ai) Precios de prueba a $1 (18-12):** Feria, Prueba IA, Prueba Noche y Payasos a $1 por pedido de Adam. Regresar los
  precios reales desde `C:\dev\datos\respaldos-experiencebt\precios-antes-de-1peso-20261218.csv` **antes del 15-01-2027**
  (apertura de la venta de la Feria). Recintos editables con IA, tienda sin «modo demo» y precios por zona: desplegados 18-12.

- **(ah) Equipo y accesos del evento (16-12):** en producción desde 16-12 21:47 UTC (c6bcc73, migración aplicada).
  `ACCESS_VAULT_KEY` opcional. Capataz 10/10 el 19-12 con «Cromo» y excepción de Adam; en producción desde 19-12 22:40 UTC (admin b1a5e232d5e5).
- **(ag) Conversación por evento (16-12):** en producción desde 16-12 17:10 UTC (f9085d9, migración aplicada). Falta:
  hilo de estación en la app de taquilla y fase 2. Capataz 10/10 el 19-12 con «Cromo»; en producción desde 19-12
  22:40 UTC (admin b1a5e232d5e5).
- **(af) Lanzamiento en un clic (16-12):** en producción (los despliegues del 16 al 18-12 lo incluyen). Falta: probar «Poner a la venta» de punta a punta en un cliente de prueba (emitir, comprar un boleto en
  taquilla), capataz de la ficha del cliente con el panel nuevo, y siguientes automatizaciones propuestas a Adam:
  alta exprés (un solo texto crea cliente, evento, página y mapa), y que el panel del promotor vea su propio tablero.
- **(ae) Modalidad de servicio, equipo del cliente y equipo interno (14-12):** en producción desde 15-12 21:29 UTC
  (277e0e5). Falta: capturar la modalidad real de la Feria y Ficti, capataz de las dos
  pantallas nuevas, y la revisión a ojo de Adam del corporativo en su teléfono (su queja del 11-12 sobre la paleta
  ya la atendieron las rondas 2–19 del 12–13 dic).
- **(ad) Panel del promotor y admin (14-12):** en producción desde 438b5c1 (ver entrada del 14-12 18:30): enlaces,
  errores humanos, sesión estable, textos en español, selector de evento en Accesos/Escáner. Falta: capataz de diseño
  a 10/10 con todas las pantallas y la regla de texto truncado (levantar stack local con `levantar.ps1`), carga lenta
  del Mapa del recinto. Disco del servidor: 85 % tras limpiar rollbacks el 15-12 (sigue justo, vigilar).
- **(aa) Página de venta armada por IA (13-12):** en producción desde 13-12 12:40 UTC (api, web, admin; rollback
  `rollback-20261213-pagina`). 13-12 16:10: primera página real en el cliente `prueba-ia` (esquema arreglado; armado
  US$0.055, cambio US$0.019, sin publicar). 13-12 17:00: d84e7db (cartel de rayos, botón con color) desplegado en web y
  api (rollback `rollback-20261213-sincartel`). Adam (16:41): «se ve horriblemente simple… mejora el preesqueleto
  muchísimo, que todas las páginas sean medio distintas pero muy bien hechas»: el rediseño del esqueleto lo lleva la
  sesión de la nube. Capataz más estricto (reglas de riqueza): la vista previa saca 3/10 frente a la Feria; falta que el
  esqueleto nuevo llegue a 10. Feria: logo apilado y página larga en teléfono, decisión de Adam. Doc: https://claude.ai/artifact/A9ahw3fgUbEqRADMi3mrhq
  13-12 noche: esqueleto rico y rondas de la PC de Adam, prueba-ia y prueba-noche en 9.7 con el capataz nuevo (falta
  10/10); ~US$0.01 por página con Haiku. fd1b82b arregla «Comprar boletos» por subdominio (falta desplegar y
  verificar). En curso: prueba de usuario final desde el panel (show de payasos), regla del capataz que recorra
  enlaces y flujo de compra, y decidir de dónde salen las fotos cuando el cliente no sube ninguna. Al final: borrar
  los clientes de prueba (prueba-ia, prueba-noche y los que se creen) tras enseñarle la lista a Adam; quedan Feria y
  Ficti.
- **(ac) Mapas 3D de zonas por evento (14-12):** en producción (web 438b5c1) con el mapa de prueba-noche; capataz 0 problemas. 15-12: f58d00b y 2a24d4e (explanada al aire libre) desplegados en api, web y admin. Falta rearmar prueba-noche.
- **(ab) Pasarela por cliente y evento + CentumPay (13-12):** código en producción y migración aplicada (13-12;
  confirmado 15-12), sin activar. Falta: `PAYMENT_CREDENTIALS_KEY` en el `.env` del servidor; cuando Adam se desocupe, abrir CentumPay («Pagos a distancia →
  Documentación») y llenar `packages/payments/src/centumpay/contract.ts` siguiendo `docs/PASARELAS.md` (el proveedor ya
  está escrito y probado); homologarlo en la Feria; que Adam capture API KEY, SECRET
  y TOTP en Ajustes → Pagos de la Feria; capataz a las dos pantallas nuevas del panel; **Adam debe cambiar la contraseña de CentumPay**
  (salió en una captura del chat).
- **(z) App pública nativa (comprador), 13-12:** en main en `apps/mobile-public/` (Android Compose e iOS SwiftUI).
  Android compila y pasa pruebas; capataz a ojo en emulador ≈ 9/10 (rondas 1–2 en
  `C:\dev\datos\capataz\experiencebt-app-publica\`). iOS compila en CI (repo público desde 13-12 06:54 UTC; corrida 49079382376 verde en Android e iOS) y saca
  capturas del simulador como artefacto; copia en `C:\dev\datos\capataz\experiencebt-app-publica\ios-r1\`.
  Rediseño del 13-12 08:10 (canon NEXARA/ARTA) en `ios-r2\`; marca en Inicio y arreglos de SE en `ios-r3\`. Ícono 3D de fondo oscuro (elegido por Adam) instalado el 13-12; capataz con la matriz completa en `r4\` (13-12 14:40). Falta:
  token de Mercado Pago para probar la compra de punta a punta, llenar `APP_ANDROID_SHA256` y `APP_APPLE_TEAM_ID` en el `.env` (la web ya
  sirve los archivos desde 6e2bb46, falta desplegar), capturas de tienda y flujos de publicación. Nada se sube a tiendas antes del 10.
  **20-12 ronda 6** (76a1925, ce9ed01, bd21799): jerarquía nueva y QR dinámico en las dos apps; falta probar `/passes`
  con una orden real en un teléfono y en el torniquete. Ronda 7 (62705d0): QR validado contra `verifyTicketQr`; pendientes riel
  lateral en tableta y escala de 4 tamaños.
- **(a) Cartelera:** hoy 18 tarjetas «Por anunciar». Recomendado: un solo aviso «Cartelera 2027 próximamente».
  Espera decisión de Adam.
- **(b) `/boletos`:** ¿agregar logo y menú arriba? Espera decisión de Adam.
- **(ac) Sitio de varias rutas por evento (14-12):** en producción desde 15-12 21:29 UTC (las 4 rutas de
  pruebapayasos dan 200). Falta: comprobar que la Puerta IA acepta el esquema con `info` (6875 caracteres; el tope conocido dio «compiled grammar is
  too large» el 13-12); regenerar y publicar `pruebapayasos` desde el panel (Adam debe dar «Entrar»); capataz con
  riqueza en producción en las cuatro rutas; regenerar y publicar el mapa de `prueba-noche` y avisar al hilo de
  mapas; banco de imágenes por escena en `apps/web/public/auto-banco/`; proveedor de imágenes en la Puerta IA
  (decisión y llave de Adam); borrar clientes de prueba solo con el visto bueno de Adam (quedan Feria y Ficti).
- **(c) Pie de página:** contacto/WhatsApp oficial y política de reembolsos. Espera datos de Adam.
- **(e) Datos oficiales 2027:** hoy 22 abr al 9 may, venta abre 15 ene 2027. Precio por confirmar con la Feria (Adam, 28-12): en vivo $1 de prueba; $50 era solo el anterior. Confirmar fechas y precio, y cerrar
  acuerdo con el organizador antes de cobrar.
- **(p) FICTI:** panel del promotor revisado 13-12 (HECHO). Datos del registro en el detalle de la orden: en main
  3af5d19, falta desplegar. Falta decidir dominio `ficti.experiencebt.com.mx`.
- **(r) Importar datos:** en producción la API 13-12; falta el admin (lo sube el hilo de pulido) y probarlo en un
  evento nuevo. Siguiente: resumir impresiones/altas y marca automática al importar.
- **(q) Sacar de internet:** botón en producción 13-12; falta prueba de punta a punta en un cliente que elija Adam.
- **(h) Boleto señuelo:** ¿cómo funciona? No aparece en ningún repo.
- **(i) Boleto térmico:** aprobarlo tal cual (~25 cm) o recortarlo a 14.8 cm.
- **Seguridad:** cambiar las credenciales seed de feriapuebla el primer día.
- **(j) IA:** HECHO 12-12. Falta probar en el panel un mapa y una marca reales; si sonnet no lee bien un plano,
  cambiar `AI_MODEL` en `/opt/experiencebt/.env` y recrear api.
- **(x) Portada `/` de la feria:** HECHO 13-12 (df600b7 + 6e485b4), 10/10 en producción con fotos generadas. Falta: cambiar las fotos por las oficiales cuando la feria las dé.
- **(m) Cargo por servicio de la feria:** la minuta propone $2 sobre $50; falta decisión de Adam y los
  porcentajes reales de la pasarela.
- **(n) Fila virtual:** desplegada apagada (api 74cbd22+) y con prueba de carga local (500 personas, 1 turno/s). Falta solo la decisión de Adam: encenderla para la feria antes de la preventa (`metadata.queue.enabled=true`) y el ritmo.
- **(q) Alta de eventos y promotores (12-12):** desplegado; FICTI archivada y arte de la feria puestos (21:10–21:35).
  Falta: desplegar 97b4c06 (DTOs del alta y terminales) si no salió con el último deploy, probar el panel con la cuenta
  del promotor y mandarle `https://admin.experiencebt.com.mx/login`. Para comprar dominios: permiso
  `domains.domain:create` en el token de GoDaddy y tarjeta + datos del titular en la cuenta.
- **(w) Admin premium (12-12):** aprobado por Adam 22:56; desplegados api 603ee48 y manager 38ad942 (login redondeado, foto de perfil). Adam 23:15: «mejorarlo muchísimo más». FICTI con logo oficial del Gobierno del Estado (23:27).
- **(y) Admin reestructurado (13-12, cliente → eventos → evento, contabilidad, promotor con 5 módulos):** en main
  (50b5710 api, e0258c0 admin). Falta visto bueno de Adam a `/mnt/project-files/admin-reestructura/` y desplegar api y
  manager. Corrige «no pudimos cargar los eventos» en producción.
- **(p) Página corporativa (negro y plata):** HECHO 13-12 07:55 UTC: ronda 19 (aefa8be) en producción con 10/10 en el
  capataz con pase de celular (informe C:\dev\datos\capataz\experiencebt-corporativo\2026-12-13_0152). Falta la
  revisión a ojo de Adam en su teléfono. Correo: en pausa por decisión de Adam.
- **(t) Registro de dominios a Cloudflare (Adam 19:23: nada se paga ahora):** iniciar la transferencia ~30 días antes
  de cada vencimiento (las .mx tardan hasta 10 días; requieren desbloqueo y código EPP en GoDaddy y confirmar el correo
  de NIC México), pagando Adam en ese momento: **experiencebt.com.mx vence 25-07-2027** (transferir ~25-06-2027),
  **nexara.com.mx vence 15-08-2027, sin renovación automática** (transferir ~15-07-2027). Precio de renovación
  .com.mx en Cloudflare ≈ US$16.75/año (confirmar en el panel). acrobat.mx: zona en Cloudflare, registro con
  Key-Systems GmbH, vence 24-04-2027.
- **(u) Buzones Microsoft 365 de GoDaddy → Microsoft 365 directo (decisión de Adam, 12-12 19:39: «Va, que va»):**
  20 «Correo esencial» leídos en su Chrome (19 nexara + `myticket@experiencebt`), ninguno renueva solo; el primero
  vence el **23-06-2027** (sistemas@nexara), los últimos el 11-11-2027. Lista y paso a paso en
  `C:\dev\archivo\inventario-dominios-2026-12-12.md`. Hacerlo en mayo–junio 2027, sin costo hoy: cuenta admin global
  propia en el inquilino, quitar a GoDaddy como administrador delegado (desfederar), comprar licencias en Microsoft,
  asignarlas y cancelar las de GoDaddy. Después transferir los dominios a Cloudflare (punto t). Cloudflare no vende
  buzones (solo DNS, registro y reenvío).
- **(v) Squarespace → Cloudflare:** siguiente fase; zona por API y cambio de nameservers a mano en Squarespace.
