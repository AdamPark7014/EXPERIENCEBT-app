# Bitácora ExperienceBT

Registro continuo para pasar entre sesiones (Claude Code, proyecto Experience-bt en claude.ai, Cursor) sin perder
contexto. **Regla:** léela al empezar cada tarea; al terminar agrega una entrada fechada (qué se hizo, decisiones de
Adam, archivos/PR/despliegues, pendientes), actualiza «Pendientes vivos» y haz commit a `main`.
**Nunca escribas secretos:** solo rutas a archivos, jamás contraseñas, tokens ni PINs.

Complementa a `.ai/RELEVO.md` (detalle técnico por turno). Reglas de trabajo: `AGENTS.md`, `docs/DEPLOY-ITERATE.md`,
protocolo de relevo (`C:\dev\scripts\relevo\relevo.ps1 estado | salvar | cerrar`). Solo rama `main`.

---

## 30-12-2026 03:06–03:26 UTC (claude, nube + PC de Adam) · 8dd40552 en producción

- **Adam (03:06:42 UTC):** «Sí, sube API, panel, taquilla y tienda, versión 8dd40552, y quita las copias de regreso anteriores.»
- API y panel sanos a las 03:16, taquilla y tienda a las 03:17 UTC. Sin migraciones, reinicios ni respuestas 5xx. Regreso por parte: 1ecb6d00; se quitaron las 3c0c4c24. Libres: 11 GB antes, 10 GB después.
- Respaldo: `C:\dev\datos\respaldos-experiencebt\20261230-8dd40552.dump` (57 tablas, legible).
- En vivo: Feria (inicio, boletos, entrar), panel y taquilla abren sin errores en tamaño de teléfono. No probado con sesión real.
- **CentumPay no confirmó el registro de sus avisos de pago** a las 03:17, 03:18 y 03:24 UTC: contesta sin el estado esperado. A la 01:24 sí lo aceptó y el código de pagos es idéntico (sin cambios entre 1ecb6d00 y 8dd40552), por eso no se regresó. Reintenta solo cada hora; la conciliación revisa los pagos mientras tanto. Volver a revisarlo de día.

## 30-12-2026 02:54–03:05 UTC (claude, nube + PC de Adam) · Los dos respaldos de la base sí se restauran

- **Sí de Adam:** tarjeta «Sí, probar las dos copias» (02:54 UTC). Base temporal en memoria (`postgres:16-alpine`, sin red, tmpfs), borrada al terminar; en producción solo consultas de lectura.
- **Copia local** (29-12 19:44 UTC, 7.0 MB): restaura en 3.4 s, 57 de 57 tablas, 118,202 filas de 118,242.
- **Copia de fuera** (`respaldo-offsite`, instantánea a5910dbb del 29-12 10:30 UTC, 62.6 MB sin comprimir): baja en 8 s, restaura en 3.7 s, 57 de 57 tablas, 118,124 filas.
- Órdenes 10,209, boletos 30,212, escaneos 11,046, usuarios 10, eventos 7: iguales a producción salvo lo ocurrido después de cada copia (auditoría, apartados, dispositivos y 1 orden pendiente sin boletos). Sin boletos huérfanos ni órdenes sin partida.
- **Ojo:** a las 02:54 UTC la última instantánea de fuera era la de las 10:30; la de las 16:00 no apareció. Falta ver si esa corrida está activa o si la retención de 1 por etiqueta la reemplaza.
- **Para la venta:** las dos copias son diarias; en el peor caso se pierde cerca de un día. Antes del 15 de enero conviene respaldar más seguido (cada hora cuesta unos 7 MB por copia).
- En `/dev/shm` del servidor hay archivos chicos del 18 y 25-12 (`antes`, `despues`, `err`, `testigo`) que no son de esta prueba; no se tocaron.

## 30-12-2026 00:22–02:28 UTC (claude, nube) · Apps: público 1.9.7 y equipo 1.8.7 en TestFlight y Play interna

- **Adam (29-12 18:15 UTC):** «Si continúa con todo porfa». Otra ronda en las apps; servidor sin cambios.
- Equipo, en una orden (consola y evento): reenviar boletos, corregir o agregar el correo del comprador y cancelar la que quedó sin pagar, con las reglas del panel (`OrdenSoporte.kt/.swift`). Si ya entró al evento, el reenvío se pide aparte.
- Equipo, Ventas: con 3 letras busca en todas las compras. Dentro de un evento, el servidor filtra sus compras; antes la app recorría las de todo el cliente.
- Equipo, Configuración del evento: encender, apagar y ajustar la fila virtual (`FilaCard`). En Tu cuenta: cambiar contraseña.
- La app del público no tenía pendientes frente a la tienda; 1.9.7 trae estos cambios por la app del equipo que lleva dentro.
- Commits 69210a61 y 06aa2db2. Pantallas revisadas en Android, iPhone y iPad con datos de muestra. Rapidez en Android (emulador) contra 933d87ac: sin retroceso.
- No probado con cuentas reales: mandar correos de boletos, encender la fila, cambiar una contraseña.

## 30-12-2026 01:16–01:29 UTC (claude, nube + PC de Adam) · 1ecb6d00 en producción

- **Adam (01:14 y 01:16:56 UTC):** «Sí, sube API, panel, taquilla y tienda, versión 1ecb6d00, y quita las copias de regreso anteriores.»
- API y panel sanos a las 01:24, taquilla y tienda a las 01:26 UTC. Sin migraciones, reinicios ni errores en los registros. Avisos de CentumPay registrados a la primera.
- Regreso por parte: 3c0c4c24; se quitaron las 8ef5aa2e. Libres: 12 GB antes, 11 GB después.
- Respaldo: `C:\dev\datos\respaldos-experiencebt\20261230-1ecb6d00.dump` (57 tablas).
- En vivo: Feria (inicio, boletos, entrar), panel y taquilla abren sin errores en tamaño de teléfono; las rutas de dos pasos y de correos restantes ya existen y piden sesión. No probado con sesión real.
- Trae: verificación en dos pasos, aviso de correos restantes en Inicio y la tienda 24795339. En main queda sin subir: 8670420b (mapa), 0a0145c5 y 8fc14e77 (taquilla y panel) y 255b0f54 (asientos).

## 30-12-2026 00:38–00:50 UTC (claude, nube) · Asientos numerados: ningún lugar repite nombre en su zona (SIN desplegar)

- Avisó el hilo de la tienda. En un teatro de prueba de 3,692 butacas solo había 1,342 nombres distintos («VIP A-9» en varios bloques), y el boleto solo dice zona, fila y número.
- Plantillas de recinto: cada fila se numera de corrido por toda la zona; si la zona ocupa dos niveles, sus filas tampoco repiten letra (`packages/venue-engine/src/seat-numbers.ts`, `plantillas/comun.ts`). Las pruebas del paquete fallan si algo se repite.
- Mapas guardados antes: se corrigen solos al dar «Crear boletos del mapa» (`event-publish.service.ts`). Con boletos ya vendidos el sistema no deja volver a crearlos: prueba-noche conserva sus nombres. La Feria no usa asientos numerados.
- Vista 3D del panel con las 3,692 butacas: abre en 3 s y las dibuja todas (sin tarjeta gráfica, vista compatible). API 796 pruebas.

## 30-12-2026 00:22–00:45 UTC (claude, nube) · Taquilla sin internet y panel con la conexión cortada (SIN desplegar)

- **Pedido de Adam (29-12 18:15):** «Si continúa con todo porfa». No va en 1ecb6d00, que sigue esperando su permiso.
- **Falla seria corregida, taquilla:** una venta guardada sin conexión que el sistema rechazaba se borraba y salía como «enviada» (dinero cobrado sin registro). Ahora se queda en pantalla, en rojo, hasta reenviarla o confirmar que se devolvió el dinero.
- **Taquilla:** detecta que no hay internet aunque el wifi siga encendido; un solo aviso en todas las pantallas; las guardadas se envían desde cualquiera y se imprimen con un botón. Sin respuesta del cobro reintenta con el mismo folio (una sola venta) y dice si la anterior quedó. API: `GET /taquilla/sale-status`, `orders` en `offline/sync`.
- **Panel:** ningún cambio se repite solo si se corta la conexión (antes sí: podía duplicar altas). Dice «no sabemos si el cambio quedó» y vuelve a leer la compra. Cortesías por lista: «Terminar el envío» con el mismo folio, sin boletos dobles, aunque se recargue la página.
- **Equipo ExperienceBT:** «Contraseña nueva» para otra persona del equipo; apaga sus dos pasos, cierra sus sesiones y queda en el historial (`POST /admin/platform/team/:userId/password`). Con una sola cuenta de ExperienceBT no hay quién la recupere: conviene tener dos.
- Probado en navegador (venta sin red, rechazo, respuesta perdida, reembolso y cortesías cortadas). API 795 pruebas, panel 16, taquilla 12. No probado con impresora ni terminal reales.
- Trampa: la API y la taquilla de esta ronda se suben juntas.

## 30-12-2026 — Tienda, séptima ronda: elegir asiento numerado (sin desplegar; lleva API y tienda)

- **Pedido de Adam (29-12 18:15):** «Si continúa con todo porfa».
- Mapa de `/events/[slug]` (Noche y cualquier evento con butacas) rehecho: se ven las butacas de su color, no bloques encimados;
  pellizco con dos dedos (el texto lo prometía y no existía), un toque de lejos acerca en vez de elegir un asiento al azar,
  la página se puede seguir deslizando sobre el mapa, zonas sin repetir, elección por fila para teclado y lector de pantalla.
- Un asiento sin boleto o el mapa sin inventario ya no salen «libres». Si otra persona se lleva un elegido se quita y se avisa al momento.
  Si el evento dibuja butacas pero no tiene boletos por asiento, se compra por cantidad.
- API: `GET /inventory/:id/stream?solo=cambios` manda solo los asientos que cambiaron; sin el parámetro sigue igual (taquilla).
- `packages/venue-3d`: la vista 3D cortaba en 1,200 asientos y dibujaba parte del recinto; también la usa el panel.
- Probado con compras simuladas (teléfono, computadora, lista, inventario caído). Archivos: `components/SeatMapViewer.tsx`,
  `components/seatmap/*`, `lib/lugares.ts`, `packages/venue-engine/src/render/*`, `inventory.service.ts`.
- Pendiente: en el mapa de prueba-noche 297 asientos repiten nombre dentro de su zona (hay 8 «VIP A-9»): revisar la plantilla.

## 29-12-2026 19:47 UTC (claude, nube + PC de Adam) · Disco del servidor: qué lo ocupa (solo lectura, nada borrado)

- **Los 700 MB de las 19:15 UTC fueron un despliegue de Black Ticket** (`blackticket:eaa33893`), no ExperienceBT. Cada versión suya suma unos 840 MB y las anteriores se quedan: hay 7 desde el 27-12.
- **Recuperable, 7.37 GB en imágenes sin contenedor:** Black Ticket 5.03 GB (`473bce49`, `6bd3dc0a`, `ac53e579`, `fccfdd4a`, `5549e2c3`, `40d5eee0`); ExperienceBT 1.18 GB (regreso `antes-3c0c4c24`); Nexara 1.15 GB (`nexara-api:prev`, `nexara-web:prev`).
- **Propuesta, espera el sí de Adam:** borrar las 5 más viejas de Black Ticket y dejar `473bce49` (unos 4.2 GB). Los regresos de ExperienceBT y Nexara se quedan.
- Otros grandes, sin tocar: `.git` de Nexara 5.1 GB, binlogs de MySQL de ACROBAT 645 MB, `mailing.db` 817 MB y su caché 563 MB. Caché de build y logs: poco que ganar.
- Libre a las 19:47 UTC: 9,129 MB. El respaldo diario se salta bajo 8,600 MB.
- **19:55 UTC, con el sí de Adam («Sí, borrar las 5», tarjeta de las 19:53):** borradas `blackticket` `6bd3dc0a`, `ac53e579`, `fccfdd4a`, `5549e2c3` y `40d5eee0`, una por una y sin forzar. Libres: 13,128 MB (83 % usado). Se quedan `eaa33893`, `473bce49` y los regresos de ExperienceBT y Nexara. 68 contenedores antes y después, sin reinicios. Pendiente del proyecto Black Ticket: que su despliegue conserve solo la versión actual y la anterior.

## 29-12-2026 19:44–19:50 UTC (claude, nube + PC de Adam) · Respaldo diario de la base instalado en el servidor

- **Sí de Adam:** tarjeta «Sí, instalarlo» (19:05 UTC) y, por escrito, «Sí, instálalo.» (19:44 UTC), ya sabiendo que existe `respaldo-offsite` y que el disco está justo.
- Instalado `/opt/experiencebt/respaldo-diario.sh` (main 212ede9, sha256 22378ba7…, mínimo de 8,600 MB libres). Primera copia a mano: `/opt/experiencebt/respaldos/experiencebt-20261229-1944.dump`, 6.7 MB, 57 tablas, legible con `pg_restore -l`. No se probó restaurarla.
- Cron de root, línea nueva y las demás intactas: `17 9 * * * /opt/experiencebt/respaldo-diario.sh >> /var/log/ebt-respaldo.log 2>&1` (03:17 de Puebla). Guarda 7. Lista anterior en `/root/crontab.antes-ebt-respaldo-20261229`.
- **Quitar:** borrar esa línea con `crontab -e` y el guion.
- **Disco:** 9,130 MB libres al terminar (9,842 MB cuarenta minutos antes; el respaldo ocupó 7 MB, lo demás fue otra cosa). Con menos de 8,600 MB el respaldo se salta y solo lo dice `/var/log/ebt-respaldo.log`.

## 29-12-2026 18:16–19:50 UTC (claude, nube) · Apps: widget del próximo boleto, enlaces por medio y verificación en dos pasos (público 1.9.6, equipo 1.8.6)

- **Pedido de Adam (18:15):** «Si continúa con todo porfa». Sus pruebas en teléfono siguen para después: no pedírselas.
- **Público, nuevo:** widget «Tu próximo boleto» con la foto y los colores del evento, cuánto falta y su QR a un toque. Android: `widget/WidgetBoleto.kt`, `res/layout/widget_boleto.xml`, y en Cuenta sale «Boleto en tu pantalla de inicio» para ponerlo. iPhone: extensión `apps/mobile-public/ios/WidgetBoleto` (pantalla de inicio y de bloqueo), `Data/WidgetInicio.swift`.
- **Cómo comparten datos en iPhone:** sin App Groups (la API de Apple no los crea). La app deja un resumen sin llaves del QR en un grupo del Llavero. En `project.yml` el grupo propio va PRIMERO en `keychain-access-groups`; si se cambia el orden, la sesión guardada se pierde.
- **Firma:** `mx.experiencebt.boletos.widget` es otro bundle con su propio perfil; `mobile-public-testflight.yml` hace los dos (`ASC_SALIDA` en `asc_perfil_boletos.py`) y ya no fuerza un solo `PRODUCT_BUNDLE_IDENTIFIER`.
- **Público, nuevo:** el `?de=` de un enlace de evento que abre la app se guarda 7 días por cliente y viaja como `source` en la orden, igual que en la tienda (`data/Origen.kt`, `Data/Origen.swift`, `OrigenTest.kt`).
- **Las dos apps:** el login pide el código si la API responde `TWO_FACTOR_REQUIRED` (contrato de d44776a6, aún sin desplegar). Las versiones anteriores dicen «Correo o contraseña incorrectos» en ese caso; el panel ya avisa que hace falta equipo 1.8.6.
- **Revisado:** la ruta de enlaces por medio ya responde en producción (401 sin sesión). Pruebas de Android en verde; capturas de Android (normal, letra grande, chico) y iPhone. **Sin ver:** el widget puesto en un teléfono real, el de la pantalla de bloqueo, la lista de enlaces con una cuenta real y el login con código contra el servidor.
- **Publicado:** TestFlight y Play interna, público 1.9.6 y equipo 1.8.6.

## 29-12-2026 18:16–18:55 UTC (claude, nube + PC de Adam) · 3c0c4c24 en producción

- **Adam (18:15:53):** «Sí, sube API, panel, taquilla y tienda, versión 3c0c4c24, y quita las copias de regreso anteriores.»
- API, panel y taquilla sanos 18:52 UTC, tienda 18:53. Sin migraciones ni errores en registros. Regreso: 8ef5aa2e por parte. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261229-3c0c4c24.dump`.
- **CentumPay: «avisos registrados» a la primera** (antes agotaba el tiempo). Llegaron 4 avisos sin número de orden, ajenos a esta plataforma; se ignoraron.
- `sharp` 0.35.5 probado dentro del contenedor (Alpine). Libres: 9.8 GB. Ojo: con 10 GB la API no cabe sin quitar antes su copia de regreso vieja (piso de 8.4 GB).
- Siguiente versión compilada: 1ecb6d00 (dos pasos, aviso de correos y tienda 24795339), sin desplegar.

## 29-12-2026 — Tienda, sexta ronda: del regreso del banco a tener el boleto, y la cuenta que se cerraba sola (sin desplegar; lleva API y tienda)

- **Entrar a la cuenta podía impedir la compra (corregido).** `OptionalJwtAuthGuard` respondía 403 «Invalid CSRF token» cuando llegaba la cookie de sesión sin esa prueba, y la tienda aparta sin mandarla. Le tocaba a quien compraba en los 15 minutos después de entrar. Visto en el código y con prueba del guardia; no reproducido en producción (haría falta una cuenta). Ahora esa petición sigue como visitante.
- **La cuenta se cerraba a los 15 minutos (corregido).** La llave dura eso y la tienda nunca usaba `/auth/refresh`, aunque la sesión es de 30 días; además, con la llave vencida la compra se guardaba como de visitante. `lib/sesion.ts`: `apiCuenta`, `llaveDeCuenta`, `cierraSesion` (que ahora también cierra en el servidor).
- **Regreso del banco** (`PaymentReturnWatcher`): sigue preguntando hasta 40 min (antes se rendía a los 90 s), al volver a la pestaña pregunta enseguida, y también si se regresa sin `?pago=`. Mientras confirma ya no sale «Completa tu pago» con su botón al lado.
- **Pases:** con mala señal, cada intento cortaba al anterior a los 10 s y podían no cargar nunca; ahora el siguiente espera a que falle el actual (`OrderQrCards`).
- **Mi cuenta:** cada parte se pinta al llegar y nada espera sin fin; con la sesión terminada, el enlace de «Te mandaron un boleto» ya no se pierde.
- El acceso de la tienda pide el código de la verificación en dos pasos a las cuentas del equipo que la activen.
- «Recuperar mis boletos» trae tu correo y deja corregirlo tras enviar. El servidor de la tienda deja de esperar a la API a los 15 s.
- Revisado: 7 pruebas del guardia, 50 de la tienda, y simulado en los tres eventos (cuenta vencida, terminada y colgada, regreso del banco, pases lentos, compras, pase sin señal). No corrí la suite completa del API ni usé una cuenta real.
- Pendiente: desplegar, y entrar con una cuenta real y apartar un boleto antes de que pasen 15 minutos.

## 29-12-2026 18:16–18:30 UTC (claude, nube) · Revisión general, segunda ronda: vigía de producción y respaldo diario

- **Pedido de Adam (18:15):** «Si continúa con todo porfa». Las mejoras de la mañana (7ca786a) sí van en la versión 3c0c4c24.
- **Revisado sin hallazgos:** las rutas de la API sin sesión son las que deben ser públicas; las internas (`tick`, `reconcile/spei`) piden su llave y reportes y métricas piden rol y cliente.
- **Hallazgo 1, nadie avisaba si el sitio se caía.** Nuevo `.github/workflows/vigia-produccion.yml` («Vigía · producción responde»): cada 10 minutos pregunta desde GitHub por la API con su base, `/boletos` de la Feria, el login del panel y el de taquilla. Tres intentos por parte; si alguna falla, la corrida queda en rojo y GitHub manda correo. Solo lee páginas públicas. Para apagarlo, borrar el archivo.
- **CORRECCIÓN (19:08 UTC): el hallazgo 2 estaba mal.** El servidor sí respalda la base fuera de él: `respaldo-offsite` (restic a S3, 10:30 y 16:00 UTC, trabajo «experiencebt-ts») hace `pg_dump` de `ebt-db`; guarda 1 copia por etiqueta y no se ha probado restaurarla. No estaba en el repo ni en la bitácora y por eso no se vio. El respaldo diario local solo agrega 7 días de historia (unos 7 MB por copia).
- **Hallazgo 2 (como se escribió, ver corrección):** la base solo se respalda a mano al desplegar. Nuevo `deploy/scripts/respaldo-diario.sh`: `pg_dump` de `ebt-db`, comprueba que la copia se lee, guarda 7 y no escribe si quedan menos de 4 GB libres. Probado aquí contra un Postgres local (copia, rotación, disco bajo y base inexistente). **NO está instalado en el servidor:** es un cambio en producción y espera el sí de Adam. Los pasos están al inicio del archivo. La copia queda en el mismo servidor; falta decidir a dónde se baja.
- La PC de Adam no respondió al pedirle la lista de respaldos (149 s), así que no se confirmó desde el servidor si ya hay algún cron; revisar con `crontab -l` antes de instalar.
- **18:31 UTC, visto por el hilo de panel y API:** el servidor no tiene cron propio de la base de ExperienceBT. Sí corren `respaldo-nexara` (09:30) y `respaldo-offsite` (10:30 y 16:00); falta ver qué incluye el segundo, quizá sirva para sacar la copia del servidor. Quedan unos 10 GB libres con piso de 8.4 GB: el guion ya no escribe con menos de 9 GB libres.
## 29-12-2026 18:16 UTC (claude, nube) · Verificación en dos pasos y aviso de correos del mes (en main, SIN desplegar)

- **Decisión de Adam (18:18 UTC):** ExperienceBT sigue usando la cuenta general de Brevo (unos 20,000 correos al mes, compartida con Nexara). No se crea una aparte.
- **Aviso de correos:** Inicio de la cuenta de plataforma avisa en «Por resolver» con menos de 2,000 envíos del mes y lo pone hasta arriba con menos de 500 (`GET admin/platform/mail-left`).
- **Verificación en dos pasos** (opcional, cada quien la activa en su menú del panel): app de autenticación más 8 códigos de respaldo de un solo uso. Sin migración: usa `User.twoFactorEnabled` y `twoFactorSecret`, cifrado con la misma llave del servidor que las pasarelas (`PAYMENT_CREDENTIALS_KEY`); si esa llave cambia, hay que apagarla y volver a activarla. Archivos: `apps/api/src/modules/auth/two-factor*.ts`, `components/shell/TwoFactorModal.tsx`.
- **Contrato:** `POST /auth/login` con `code` opcional. Sin código, 401 `TWO_FACTOR_REQUIRED`; código malo o repetido, 401 `TWO_FACTOR_INVALID` (cuenta como intento fallido). `GET /auth/two-factor`, `POST /auth/two-factor/begin|enable|disable`. Renovar la sesión, y Google o Apple, siguen igual (no piden código).
- **Quien pierde teléfono y códigos:** «Contraseña nueva» en la ficha del cliente también apaga la verificación. Una cuenta de plataforma no tiene esa salida: debe guardar sus códigos.
- Las apps piden el código desde público 1.9.6 y equipo 1.8.6. Las anteriores enseñan «Correo o contraseña incorrectos» a quien la activó; el panel lo avisa antes de activarla.
- Probado en local: activar, salir, entrar con código y con respaldo en panel (computadora y teléfono) y taquilla, y apagar. API 788, panel 16, taquilla 9 en verde.

## 29-12-2026 09:30–13:20 UTC (claude, nube) · Apps: atajos del ícono, avisos de eventos cancelados y enlaces por medio (público 1.9.5, equipo 1.8.5)

- **Público, corregido:** en Android, un evento cancelado seguía avisando «Mañana: …» porque los avisos no se rehacían al cambiar su estado; en iPhone tampoco se rehacían al cambiar estado o fecha con la app abierta. En iPhone, tocar «Hoy es tu evento» con la app cerrada no abría Mis boletos (`Avisos.swift`).
- **Público, nuevo (928dfb9e):** atajos al dejar presionado el ícono: el QR del próximo evento por su nombre, Mis boletos y Buscar (o Comprar en la app de un cliente). `avisos/Atajos.kt`, `Data/Atajos.swift`, prueba `AtajosTest.kt`.
- **Equipo, nuevo (192c383f):** Reportes del evento → «De dónde llegan las compras» (boletos y dinero por enlace) y «Crear enlace» con su QR para compartir o guardar. Misma etiqueta que panel y tienda (`EventOrigenes.kt/.swift`, `OrigenesVentaTest.kt`). Usa `GET admin/events/:id/sources`, que aún no está en producción: mientras responda 404 la sección no sale.
- **Trampa:** la app del público incrusta los módulos del equipo con su propio Gradle (`apps/mobile-public/android/equipo/build.gradle.kts`): una librería nueva del equipo se declara también ahí.
- **Revisado:** pruebas de Android en verde; capturas de iPhone, iPad, teléfono Android y tableta. Sin ver: el menú del ícono en un teléfono (las capturas no lo abren; en Android sí se probó abrir Buscar desde el atajo) y la hoja del enlace con el QR ya puesto en iPhone.
- **Publicado:** TestFlight y Play interna, público 1.9.5 y equipo 1.8.5.

## 29-12-2026 08:35–08:45 UTC (claude, nube) · Revisión automática del servidor en GitHub (activa)

- **Decisión (coordinador, 08:35):** adelante con la revisión automática, ligera y sin desplegar. SMTP y registro de FICTI se quedan como están.
- `.github/workflows/servidor-revision.yml` («Servidor · tipos y pruebas»): en cada subida a main que toque `apps/` del servidor, `packages/` o el candado, instala, compila los paquetes y corre `pnpm check-types` y `pnpm test`. Un trabajo en Linux, 1 min 47 s; si llegan varias subidas solo revisa la última. No arma imágenes ni despliega. Los commits con `[skip ci]` no la disparan. Para quitarla, borrar el archivo.
- Primera corrida en verde: 52483297435 (eff34f1). La anterior falló porque los tipos de la API necesitan los paquetes ya compilados; por eso el paso «Compilar paquetes».
- `imagenes-servidor.yml`: la prueba de arranque de la imagen de la API ahora también carga `sharp`.
- Si falla: `gh api repos/AdamPark7014/EXPERIENCEBT-app/actions/workflows/servidor-revision.yml/runs?per_page=1`. Quien rompa main lo arregla en su siguiente commit.

## 29-12-2026 03:30–08:50 UTC (claude, nube) · Apps: taquilla del teléfono corregida, cancelar eventos y boletos de eventos cancelados

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema». Lo suyo (pruebas en su teléfono) queda para después: no pedírselo.
- **En TestFlight y Play interna:** público 1.9.3 y equipo 1.8.3; equipo 1.8.4 ya en Play. Corrigen la taquilla del teléfono, que en todas las versiones anteriores no podía operar contra el servidor real (abrir caja, precios, entregar, retirar). También: anular con PIN y últimas ventas del turno.
- **Contrato con la API:** `apps/mobile-native/capturas/contrato.json` sale de los DTO (`contrato-apps.spec.ts`); las pruebas de las apps fallan si mandan algo que la API rechaza. Al cambiar un DTO: `CONTRATO=1 npx --no-install jest contrato-apps` en `apps/api`.
- **Equipo (608be582):** cancelar un evento y avisar por correo a los compradores al cancelar o cambiar la fecha; antes de confirmar se ve a cuántos les llega. **Manda correos reales.** Si el recinto está ocupado se puede cambiar de todos modos, como en el panel.
- **Público (54067f57 y siguiente):** con el evento cancelado el boleto ya no enseña QR y dice cuánto se devuelve; con otra fecha, avisa la nueva; el recibo muestra lo devuelto. El apartado y el turno de la fila cuentan con la hora del servidor. Si la señal se corta al pagar, se ofrece terminar esa compra (`ORDER_PENDING`, vive con 013d7949 desplegado).
- Visto a ojo en iPhone y iPad y publicado; sigue en la entrada de las 09:30.

## 29-12-2026 08:20–08:50 UTC (claude, nube) · Revisión de todo el sistema: dependencias, panel sin marcos ajenos y avisos claros (en main, SIN desplegar)

- **Pedido de Adam (08:20):** «Sube a fable dos a ver que puedes mejorar en el sistema». Tres hilos ya llevan panel, tienda y apps, así que aquí se revisó lo que cruza todo: dependencias, cabeceras, tipos y errores.
- **Dependencias con fallas conocidas:** `pnpm audit --prod` daba 165 avisos (6 críticos, 79 altos); quedan 122 y casi todo lo que resta es del registro de FICTI (`registro-web` con Next 14, `registro-api`) o solo corre al instalar. Arreglado sin cambiar de versión mayor, en `pnpm-workspace.yaml` (overrides): `proxy-addr` (se podía falsear la IP detrás del proxy), `body-parser`, `qs`, `lodash`, `js-yaml`, `cross-spawn`, `brace-expansion`, `fflate`, `effect`, `semver`. Directas: `sharp` 0.33 → 0.35.5 en la API y `axios` 1.22 en la tienda. Se quitó `@nestjs/typeorm` de la API: nadie lo usaba y traía `typeorm` entero.
- **Panel y taquilla:** ya no se pueden abrir dentro de la página de otro sitio (`Content-Security-Policy: frame-ancestors 'self'` en `apps/admin/next.config.ts` y `apps/taquilla/next.config.ts`). `/embed` y `?embed=1` siguen abriendo desde `panel.experiencebt.com.mx`, comprobado en local. La tienda ya lo tenía.
- **API:** un envío de más de 1 MB respondía 500 «Internal server error»; ahora 413 con «Lo que enviaste pesa demasiado…» y `code: PAYLOAD_TOO_LARGE`. Un JSON cortado se explica en español (`common/http-exception.filter.ts`, `common/mensajes-es.ts`, prueba nueva).
- **Tipos:** `pnpm check-types` fallaba en la API por 13 errores en tres archivos de pruebas; ya pasa en los 15 paquetes. Ojo: `docker/api.Dockerfile` tolera errores de compilación (`|| true`), por eso no se notaba.
- **Comprobado:** tipos 15/15, pruebas de los 16 paquetes (API 771), compilación de API, panel, taquilla y tienda, y la API levantada en local con Postgres y Redis (salud, entrar, JSON cortado, cuerpo comprimido, cuerpo de 1.2 MB).
- **Sin comprobar:** la imagen de Docker de la API con `sharp` 0.35 en Alpine (aquí no hay Docker); el candado ya trae el binario de musl. Verlo al armar la próxima imagen: subir un logo o una foto desde el panel.
- **No se tocó:** `nodemailer` 8 (22 avisos; en producción el correo sale por la API de Brevo, no por SMTP), `zod` 3 → 4 y `tar` (solo al instalar `bcrypt`): piden versión mayor.
- **Hallazgos sin arreglar:** el cliente de Prisma guardado en `packages/database/generated/client` está viejo (cada `pnpm install` lo regenera y ensucia el árbol); no hay flujo de GitHub que corra tipos y pruebas del servidor en cada subida a main.

## 29-12-2026 — Tienda, quinta ronda: comprar cuando algo falla o tarda (013d7949, en vivo con 3c0c4c24 desde las 18:53 UTC)

- **Dos cobros por los mismos boletos (corregido).** Con pasarela, el apartado sigue ACTIVE mientras se paga. Quien volvía del banco con «Atrás» veía otra vez «Pagar», y con la página recargada salía una segunda orden con su propia liga: se podían pagar las dos. Reproducido contra una base real de prueba; no se revisó si le pasó a alguien en producción. Ahora `orders.service.ts` (`pendingOrderForHolds`, `resumePendingOrder`, `replay`) devuelve la misma orden con su liga y el correo o nombre corregidos; con otro total responde 409 `ORDER_PENDING` y la tienda ofrece «Terminar mi pago». Dos peticiones a la vez: `expiresAt` hace de candado. Prueba: `order-resume.unit.ts`.
- **Hora mal puesta en el teléfono:** adelantada más de 15 min, salía «Tu reserva venció» recién apartado y no se podía comprar. La API manda `expiresInSeconds` en los apartados y la tienda cuenta con eso (`lib/apartar.ts`).
- **Señal lenta:** ninguna petición de la compra se queda esperando para siempre (`espera` en `lib/api.ts`); a los 6 s se dice que sigue en camino. Un apartado que contesta tarde se suelta solo. La página del banco que no abre trae su enlace.
- Nombre, correo y llave del intento se conservan en la pestaña al regresar o recargar (`lib/compra-en-curso.ts`). Dos pestañas comparten el carrito. Si fallan los datos por boleto, se vuelven a pedir.
- **Más rápido:** la pasarela se consulta antes del toque; con 400 ms por consulta, de «Continuar» a poder pagar bajó de 1.3 a 0.5 s.
- **De dónde llegan las compras** (parte de la tienda): `lib/origen.ts` guarda `?de=` o `utm_source` 7 días y lo manda como `source`; `/events/<slug>` no lo pierde al redirigir. La API debe subir antes que la tienda.
- Revisado: 76 pruebas del API (órdenes, apartados, mensajes, contrato) y 45 de la tienda; fallas, compras, cuenta y pase sin señal simulados en los eventos de prueba. No corrí la suite completa del API ni un pago real.
- Pendiente: desplegar y revisar en vivo.

## 29-12-2026 — Enlaces por medio, panel sin conexión y devoluciones de taquilla (sin desplegar)

- **De dónde llegan las compras:** en el resumen del evento, «Crear enlace» arma una liga y un QR por lugar (`?de=instagram`) y enseña boletos y venta de cada uno. API: `source` opcional en POST /orders (se guarda en `posOps.source`, sin migración) y `GET /admin/events/:id/sources`. Falta la parte de la tienda.
- **Panel sin conexión:** aviso con la hora de los datos y «Reintentar» (`StaleDataNotice`). Antes seguía enseñando ventas viejas como actuales, y una actualización fallida quitaba la lista o el formulario que se estaba llenando.
- **Reembolsar una venta de taquilla:** el panel dice si el dinero se entrega en la caja o se devuelve en la terminal; el pago reembolsado ya no dice «Cobrado». Duplicar un evento lleva a sus fechas.
- **Registro de la API:** los 4xx salen como aviso corto, las peticiones de más de 1 s quedan anotadas y ya no se escriben los valores de la consulta (correos, llaves).
- **CentumPay:** en 8ef5aa2e el registro de avisos agotó el tiempo dos veces. Desde esta versión la API insiste cada hora en vez de rendirse al cuarto intento.
  Causa probable, sin comprobar en vivo: al registrar, CentumPay prueba nuestra dirección y espera la respuesta, y la API le preguntaba de regreso antes de contestar. Ahora acusa a los 3 s y sigue aparte (`webhook-ack.unit.ts`), y el registro espera hasta 60 s sin repetirse encima.
- Con 281 mil compras de prueba, las consultas medidas del panel tardan menos de 1.2 s ya en marcha. 41 pantallas revisadas en computadora y teléfono sin cortes ni errores.
- Pruebas: API 775, panel 16 y taquilla 9 en verde.

## 29-12-2026 — Correos que no se pierden, equipo completo y turno de taquilla recorrido (en vivo, 8ef5aa2e)

- Brevo: el contrato es mensual (renueva el 30 de cada mes), con 3,071 envíos libres al 29-12, y la cuenta se comparte con las campañas de Nexara. Los avisos grandes esperan turno por horas y dejan 1,000 envíos para correos de compra (`event-scheduling/buyer-notice.*`). La confirmación y el reembolso se reintentan más de un día; antes, unos 6 segundos.
- Equipo del panel: se leen todas las cuentas de 200 en 200 (antes se cortaba en 200 sin decirlo) y hay buscador desde 13 personas.
- Con reembolso parcial, taquilla busca, entrega y reenvía los boletos; no deja anular la venta entera. El recordatorio en el teléfono también les llega.
- Taquilla recorrida en local: vender, anular, retirar, cerrar y entregar turno, en computadora y teléfono. Las ventas de otro día llevan fecha; importes con coma en los avisos; textos más claros.
- La descripción que sale al compartir el enlace del panel ya no habla de «tenants» ni «hosts». Se borró `admin/lib/queries/crm.ts`, que nadie usaba.
- Entra también 7bd48427 de la tienda (reembolso parcial, evento cancelado o movido, recibir boletos, perfil).
- Pruebas: API 767, panel y taquilla en verde.
- Desplegado 08:08-08:09 UTC con el sí de Adam: «Sí, sube API, panel, taquilla y tienda, versión 8ef5aa2e, y quita las copias de regreso anteriores.» Copia de regreso por parte: 651ace0d. Respaldo: `C:\dev\datos\respaldos-experiencebt\20261229-8ef5aa2e.dump`. 11 GB libres en el servidor.
- Al arrancar, CentumPay no contestó a tiempo el registro de la dirección de avisos de pago; la API lo reintenta sola y la conciliación cubre mientras. Falta confirmar que quedó.

## 29-12-2026 06:53–07:10 UTC (claude, nube) · Tienda: lo que pasa después de comprar (en vivo desde 08:09 UTC, 8ef5aa2e)

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema». Toca **API y tienda**, sin migraciones. **Subir primero el API.**
- **Falla corregida:** con un reembolso parcial, el boleto seguía valiendo en la puerta pero la tienda decía «Esta compra no se completó» y `GET /orders/:id/passes` respondía 400. Ahora se ven los pases y cuánto se devolvió (`refundedAmount`).
- **Evento cancelado:** la compra ya no enseña pases; dice cuánto se devuelve y por dónde (tarjeta o taquilla). Sus boletos ya no se pueden transferir. Con cambio de fecha se avisa la nueva; con evento terminado, «Gracias por venir» sin QR.
- **Recibir un boleto:** el enlace del correo lleva a crear la cuenta o entrar, y se acepta con un toque, sin copiar el código. Si se entró con otro correo, lo dice y deja cambiar de cuenta.
- **Cuenta:** cambiar contraseña y eliminar la cuenta desde Perfil (rutas que ya existían para las apps). Al registrarse con un correo que ya tiene cuenta, pasa a «Entrar» con el correo puesto.
- **Corregido de 651ace0d:** en el teléfono, el total de una compra con cargo por servicio quedaba en medio de la tarjeta.
- Revisado: 40 pruebas de órdenes, transferencias y contrato de apps, 40 de la tienda; todo simulado en los tres eventos a 390 y 1366 px, más compras, cuenta y pase sin señal. Falta verlo con una cuenta y un reembolso reales.

## 29-12-2026 06:38–06:46 UTC (claude, nube + PC de Adam) · 651ace0d en producción (API, panel, taquilla y tienda)

- **Adam (06:38:58):** «Sí, sube API, panel, taquilla y tienda, versión 651ace0d, y quita las copias de regreso anteriores.»
- En vivo: API 06:44:36, panel 06:45:02, taquilla 06:45:22, tienda 06:45:43. Sin migraciones ni errores. 11 GB libres en el servidor.
- Copia de regreso: e7b7c009 en API, panel y taquilla; b8c74ea2 en la tienda. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261229-651ace0d.dump`.
- **Desde ahora cancelar o mover un evento en el panel puede mandar correos reales a compradores** (se confirma antes, con el número de personas).
- PC de Adam: borrada `C:\dev\datos\ebt-medir-1225c` (Adam, 03:32: «Borrar solo esa copia»). El espacio libre sube y baja unos 15 GB porque Windows agranda `pagefile.sys` cuando la memoria se llena. Adam (06:38:54) aprobó `pnpm store prune`.

## 29-12-2026 03:32–04:10 UTC (claude, nube) · Panel, taquilla y API: descargas completas, Auditoría y aviso a compradores (sin desplegar)

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema». Una sola versión junto con 693072f3 de la tienda. Toca **API, panel y taquilla**, sin migraciones ni variables nuevas.
- **Descargas:** «Descargar para Excel» en Ventas solo traía las 50 compras de pantalla y Reportes las últimas 5,000 sin respetar el periodo. Ahora `GET admin/orders/export` manda todas por pedazos (281,497 en 20 s). Un solo generador de CSV en el panel (`apps/admin/lib/download.ts`), sin fórmulas ejecutables, encabezados en español. El corte de caja descarga fechas legibles.
- **Auditoría:** filtraba solo los últimos 200 registros; en la Feria las ventas y lecturas los llenaban en minutos. Ahora busca, filtra y pagina en el servidor; cada venta y cada lectura salen de la lista (están en Ventas y Accesos). Los avisos miran 7 días completos.
- **Aviso a compradores:** cancelar o cambiar de fecha no avisaba a nadie. El panel dice a cuántas personas les llega y lo confirma; un correo por persona con todas sus compras y aviso en la app (`event-scheduling/buyer-notice.*`, fila `buyer-notices`). Probado con 24,002 personas sin mandar correos reales: una vez cada una. Las apps aún no mandan `notify`, así que desde ahí no se avisa.
- **Trampa:** registrar dos veces `BullModule.registerQueue` impide que la API arranque; todas las filas van en `notification.module.ts`.
- **Recintos:** un evento nuevo en un lugar ya registrado lo daba de alta otra vez sin dirección. Ahora usa el que existe (`knownVenue`).
- **Errores:** los de validación y los que seguían en inglés salen en español y dicen qué dato (`validacion-es.ts`, `mensajes-es.ts`); una prueba impide que entre uno nuevo en inglés.
- Revisado: API 764 pruebas, panel 16, taquilla 9; recorrido de tres tipos de cuenta; evento de 23 mil boletos creado, publicado, duplicado, movido, cancelado y archivado.

## 29-12-2026 03:31–03:47 UTC (claude, nube) · Tienda: correos claros, letra grande y menos datos (en vivo desde 06:45 UTC, 651ace0d)

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema». Sale en una sola versión con el hilo del panel. Toca **API y tienda**, sin migraciones.
- **Correos a compradores** (`notification/correo-plantilla.ts`): confirmación, recuperar, reembolso, lista de espera, contraseña y transferencia, con botón, fecha en la hora del evento, lugar, zonas y asientos, total, versión en texto y el nombre de la tienda como remitente. Antes la confirmación no decía cuándo ni dónde.
- **Falla corregida:** el enlace para cambiar la contraseña llevaba siempre a la Feria, aunque se pidiera en otra tienda. Ahora vuelve a la tienda que lo pidió, solo si está registrada (`AuthService.tiendaDeOrigen`).
- **Recinto en 3D:** la portada de Noche de Rock bajaba 1,084 KB de código en el teléfono; ahora la escena (900 KB) se baja al llegar a ella. Con datos limitados o señal lenta abre el plano, con «Ver en 3D».
- **Accesibilidad:** con la letra al doble ya no se corta ni se encima nada (pie, pasos de compra, pestañas de la cuenta, recuperar, total). Revisión automática (axe) sin fallas en los tres eventos; contraste de «Pago pendiente» y títulos de la fila corregidos.
- Revisado: 129 pruebas del API (correos y acceso) y 38 de la tienda; compras simuladas en los tres eventos a 390 y 1366 px, cuenta y pase sin señal. Falta: ver un correo real en Gmail y en el iPhone, y la señal lenta en un teléfono de verdad.

## 28-12-2026 19:26–19:36 UTC (claude, nube + PC de Adam) · e7b7c009 en producción (API, panel y taquilla)

- **Adam (19:26:43):** «Sí, sube API, panel y taquilla, versión e7b7c009, y quita las copias de regreso anteriores.»
- En vivo: API 19:32:40, panel 19:33:04, taquilla 19:33:22. Sin migraciones ni errores. La tienda sigue en b8c74ea2. 12 GB libres en el servidor.
- Copia de regreso: b8c74ea2 en esas tres; 142a4ed8 en la tienda. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261228-e7b7c009`.
- La PC de Adam bajó de 39 a 21 GB libres en una hora, por algo ajeno a este despliegue.

## 28-12-2026 18:30–19:00 UTC (claude, nube) · Apps: entregar boletos comprados en línea

- **Falla corregida (Android y iPhone, avisada por el hilo del panel):** una compra en línea sin recoger se podía «Reimprimir», y la puerta rechazaba ese papel hasta registrar la entrega. Ahora hay un solo botón: «Entregar e imprimir», con la casilla de identificación igual que la web; registra y luego imprime. Si otra caja ya la entregó, lo dice y no imprime. Lo demás solo tiene «Reimprimir». Publicado en público 1.9.2 (1026) y equipo 1.8.2 (16), desde ad693906, en TestFlight y Play interna; las anteriores tienen la falla. Visto en teléfono y tableta Android y en iPad; no se ha impreso en papel real.
- En Android, la tecla «Buscar» del teclado en Boletos ya busca. API e7b7c009 en producción ya manda `pickedUpAt` al escanear en taquilla.
- **API b8c74ea2 revisada contra las apps:** la admisión general de la Feria se ve bien (20,000 disponibles); las apps no cuentan `tickets` de `/inventory/:id/availability`.

## 28-12-2026 18:14–18:45 UTC (claude, nube) · Panel, taquilla y API: un día lleno en taquilla y puerta (en vivo desde 19:33 UTC, e7b7c009)

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema».
- **Medido en local con 280 mil compras:** 15 cajas a la vez, 27 ventas por segundo, 0.5 s por cobro y ningún boleto duplicado (208 vendidos, 208 marcados). Puerta con 20–30 teléfonos: más de 130 lecturas por segundo; dos puertas con el mismo boleto, solo pasa una.
- **Puerta:** el límite de 600 lecturas por minuto era por IP y todos los teléfonos de la sede comparten una; con más de diez la fila se detenía. Ahora es por sesión (`access/session-tracker.ts`). El aviso de «demasiadas solicitudes» sale en español.
- **Taquilla:** Buscar y Entregar quedan en una pantalla (`/buscar`; `/willcall` redirige). Reimprimir una compra en línea sin registrar la entrega sacaba boletos que la puerta rechaza: ahora primero se entrega y luego se imprime, con un solo botón.
- **Entradas y salidas:** la descarga estaba en inglés, sin evento, y fallaba con más de 32,767 lecturas; ahora en español, por páginas, hasta 150,000. Armar el Excel detenía toda la API casi medio minuto; con 60 mil lecturas baja en 8 s.
- Motivos de rechazo en `packages/shared/src/motivo-lectura.ts` (faltaba traducir la falta de zona en «Puerta en vivo»).
- Pruebas: API 735, panel 16 y taquilla 9 en verde. Sin migración.

## 28-12-2026 18:03–18:12 UTC (claude, nube + PC de Adam) · b8c74ea2 en producción (API, panel, taquilla y tienda)

- **Adam (18:03:23):** «Sí, sube API, panel, taquilla y tienda, versión b8c74ea2, y quita las copias de regreso anteriores.»
- En vivo: API 18:08:03, panel 18:08:27, taquilla 18:08:46, tienda 18:09:06. Sin migraciones ni errores. 12 GB libres en el servidor.
- Copia de regreso: 6c726656 en API, panel y taquilla; 142a4ed8 en la tienda. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261228-b8c74ea2`.
- Revisado en vivo: páginas en 200 y la disponibilidad de la Feria pesa 65 bytes (antes, 3 MB).

## 28-12-2026 17:25–17:32 UTC (claude, nube) · Tienda: que el pago no se atore y los boletos sí lleguen (ab1d264a, en producción desde b8c74ea2)

- **Pedido de Adam (28-12 10:12, vigente):** «continúa mejorando todo el sistema».
- **Correo mal escrito** (`lib/correo.ts`): «gmial.com» o «hotmail.con» propone el correcto en pago, crear cuenta, recuperar y lista de espera. Nunca lo cambia solo.
- **Pago a medias** (`lib/pago-pendiente.ts`, `PagoPendienteAviso`): quien regresa de la pasarela veía «Primero elige tus boletos»; ahora «Tienes un pago sin terminar», o «Tu compra ya quedó» si sí entró. Se pregunta a `/orders/:id/status`; dura 2 horas.
- **Código de descuento:** Enter lo aplica (antes mandaba a pagar sin descuento) y no se paga con un código escrito sin aplicar. Ya no se pide el precio con cada letra.
- **Entrar:** dentro de Instagram, Facebook o TikTok se avisa que Google solo funciona en Safari o Chrome. «Comprar sin cuenta» va a los boletos, no a un carrito vacío. Enlace de contraseña incompleto ofrece pedir otro.
- **Pago y orden:** si el banco tarda más de un minuto se dice que no pague otra vez; una orden vencida ya no se queda «confirmando»; el recibo dice cuánto es el cargo por servicio. Se quitó «Escríbenos desde Ayuda»: Ayuda aún no tiene contacto.
- **Probado en local con API simulada:** 38 pruebas, tsc y la compra completa en los tres eventos a 390 y 1366; boletos y cuenta sin red.
- En producción desde b8c74ea2 (18:09 UTC).

## 28-12-2026 17:25–18:10 UTC (claude, nube) · Panel, taquilla y API: aguantar el tamaño de la Feria

- **Pedido de Adam:** «Esas cosas déjalas para después, continúa mejorando todo el sistema, ¿vale?»
- **Medido con 280 mil compras de prueba en local:** Reportes, resumen del evento, Inicio de plataforma y Devoluciones daban error 500 al pasar de 32,767 compras (límite de variables de Postgres por consulta).
- **Ventas sumadas en la base** (`apps/api/src/common/sales-lines.ts`): solo se leen una por una las compras con reembolso. Mismas cifras al centavo que el código anterior; Reportes 1.3 s, resumen 0.8 s, evento 1.5 s.
- **Devoluciones de un evento cancelado** (`event-refunds.service.ts`): lista de 9 s a 0.5 s y cada tanda de 25 de 6 s a 0.25 s. Con el evento en pie ya no se leen sus compras.
- **Disponibilidad** (`inventory.service.ts`): la admisión general va contada por estado y no boleto por boleto (3 MB con los 20,000 de la Feria). El mapa en vivo hace una consulta cada 3 s por evento, no una por comprador. Taquilla sin red toma su cupo de `statusCounts`; una pestaña de taquilla abierta desde antes debe recargarse.
- **«Hoy es tu evento»** (`push.service.ts`): parte de los teléfonos por páginas; antes fallaba y nadie recibía el aviso.
- Taquilla: el icono de Efectivo y Tarjeta ya no se aplasta cuando cada método tiene su precio.
- Pruebas: API 731 en verde, taquilla 9 de 9, venta mixta en navegador. Sin migración. En producción desde b8c74ea2 (18:08 UTC).

## 28-12-2026 12:40–14:45 UTC (claude, nube) · Apps: taquilla con varios boletos y avisos de puerta (público 1.9.0, equipo 1.8.0)

- **Taquilla de la app (f6dfda01):** varios tipos de boleto en una compra, con más y menos en cada tarjeta. Manda `items` solo con dos tipos o más; la API lo acepta desde 6c726656.
- **Puerta (f4e315b9):** la app reconoce las frases nuevas de la API: «Falta elegir la zona», «Ya salió» y «Boleto rechazado» en vez de «No se pudo validar». Al salir ya no dice «Puede reingresar», porque en la Feria no se puede. Las frases quedan amarradas en `VeredictoTest.kt`: si cambian en `apps/api/src/modules/access`, cambian ahí.
- **Después de esa subida, para la siguiente versión:** el motivo del rechazo va sin «Entrada denegada:» y la tarjeta de boleto del iPhone enseña zona y cargos igual que en Android.
- **Auditoría, para la siguiente versión:** por día, con hora, filtros por tema y las mismas palabras que el panel. La tabla sale de `labels.ts` del panel con `node scripts/mobile/auditoria-textos.mjs`; al agregar una acción se cambia ahí y se corre el script. Se agregaron 16 acciones que el panel enseñaba como «Otro cambio» (falta desplegar el panel).
- Público 1.9.0 (1024) y equipo 1.8.0 (14) confirmados en TestFlight y en la prueba interna de Play. Público 1.9.1 (1025) y equipo 1.8.1 (15), con la auditoría nueva y los rechazos cortos, también confirmados en los dos.
- Versiones anteriores (1.8.0 y 1.7.0) quedaron en TestFlight y en la prueba interna de Play. Pruebas de Android y compilación de iPhone en verde; pantallas revisadas en teléfono, letra grande, teléfono chico y tableta.

## 28-12-2026 13:00–13:05 UTC (claude, nube + PC de Adam) · 6c726656 en producción (API, panel y taquilla)

- **Adam (13:00:26):** «Sí, sube API, panel y taquilla, versión 6c726656, y quita las copias de regreso anteriores.»
- En vivo: API 13:02:54, panel 13:03:18, taquilla 13:03:36. Sin migraciones ni errores nuevos. La tienda sigue en 142a4ed8. 13 GB libres.
- Copia de regreso: 142a4ed8 en esas tres (tienda: e5aa5dbd). Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261228-6c726656`.
- Falta ver con sesión, en vivo, la compra de varios tipos y el escáner; en local quedaron probados.

## 28-12-2026 10:12–12:00 UTC (claude, nube) · Apps: hora de cada ciudad, módulos al instante y boletos terminados (público 1.8.0, equipo 1.7.0)

- **Adam (10:12):** «Esas cosas déjalas para después, continúa mejorando todo el sistema, ¿vale?». Sus pendientes propios no se le piden por ahora.
- **Hora:** cada evento usa la zona de su ciudad en las dos apps; la API manda `timezone` y las altas nuevas la deducen del estado (`common/show-plan.ts`). La API ya está en producción desde 142a4ed8.
- **Rapidez:** los módulos del equipo pintan lo último visto y la red lo actualiza (`core/session/Memoria.kt`, `Data/Memoria.swift`; se borra al cerrar sesión). Fechas y Canales piden todo a la vez.
- **Diseño:** `EbtTalon` (boleto con su corte) en venta hecha (el cambio a entregar va en grande), alta de cliente, alta de evento y Tu cuenta. En la app del público, «Tu trabajo» lleva el cartel de cada evento. Contabilidad en iPhone quedó con una sola flecha.
- Revisado a ojo: teléfono Android, iPhone y iPad de las dos apps. La tableta Android del equipo tiraba el emulador con `swiftshader`; se cambió a `swangle_indirect`.
- Subidas pedidas desde 471fe8c4 a TestFlight y a la prueba interna de Play.

## 28-12-2026 11:25–11:55 UTC (claude, nube) · Taquilla con varios tipos, eventos con varios boletos y escáner (en vivo desde 13:03 UTC, 6c726656)

- **Adam (11:16:53):** «Ya, continúa.»
- **Taquilla:** varios tipos de boleto en una sola compra (`items` en `POST /taquilla/checkout`); si uno se agota, se suelta lo apartado de los otros. Los precios o tipos cambiados en el panel aparecen sin recargar. Avisos de impresora en español claro.
- **Crear evento:** varios tipos (nombre, precio, cantidad) desde el inicio (`template.offers`); nombres repetidos no pasan.
- **Escáner del panel, falla corregida:** abría con «Todos» y sin zona; donde hay zonas con cupo, un boleto bueno salía «Denegado». Ahora abre con el evento más próximo y su zona, la API usa sola la zona si el recinto tiene una, y si falta elegirla dice «Falta elegir la zona» en ámbar. La zona guardada de otro recinto se borra. En la Feria (zonas sin cupo) no pasaba.
- **Escáner, claridad:** «Pasa», «No pasa», «Ya entró», «Salida registrada». «Ya entró» nunca se mostraba por una frase distinta. Sin reingreso ya no pide marcar la salida. En teléfono, estación, evento y zona van plegados. Recuerda si se lee con cámara.
- **Panel de clientes:** los controles y el foco son azules; el color del evento pisaba el tema (`use-event-brand-theme.ts`) y un campo activo parecía error. Selectores de puerta y Aforo: lo próximo primero, sin cancelados.
- Probado en local con navegador (compra 2+3, evento con 3 tipos, entra, repetido, sale). API 726 pruebas, panel 16, taquilla 9. Sin migraciones.

## 28-12-2026 11:16–11:25 UTC (claude, nube + PC de Adam) · 142a4ed8 en producción (API, panel, taquilla y tienda)

- **Adam (11:16:49):** «Sí, sube API, panel, taquilla y tienda, versión 142a4ed8, y quita las copias de regreso anteriores.»
- En vivo: API 11:20:44, panel 11:21:08, taquilla 11:21:26, tienda 11:21:46. Sin migraciones ni errores nuevos; el programador no tuvo boletos que emitir. 13 GB libres.
- Copia de regreso por parte: e5aa5dbd. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261228-142a4ed8`.

## 28-12-2026 10:15–10:28 UTC (claude, nube) · Tienda: cuenta del comprador y página del evento (02ca3fc7, en producción desde 142a4ed8)

- **Pedido de Adam (10:12:43):** «Esas cosas déjalas para después, continúa mejorando todo el sistema, ¿vale?».
- **Cuenta** (`app/cuenta`, `lib/cuenta.ts`): abre sin señal con lo último guardado (`pases-sw.js` guarda también `/cuenta`; la copia va sin códigos y se borra al cerrar sesión). Un fallo de red ya no borra lo que estaba en pantalla. Se puede **cancelar un envío** (la API ya lo permitía). El selector nombra «General · boleto 1 de 2» en vez del código y no ofrece usados ni enviados. Montos con centavos ($1.66 salía «$2»). «Volver a comprar» en compras vencidas. Una compra de otra tienda se abre en su dominio.
- **`/events/<slug>`** en tiendas con página propia (Feria y las armadas desde el panel) reenvía a la portada o a `/boletos`: era una segunda versión sin diseño. Se queda solo si el evento tiene butacas numeradas. Su foto ya va optimizada (297 KB a 15 KB).
- **`/boletos` agotado:** lista de espera con correo (antes solo existía en `/events/<slug>`).
- **Buscadores:** Payasos y Noche ya llevan los datos del evento (JSON-LD), con su propio dominio.
- **Probado en local con API simulada:** 17 pruebas, tsc, compras en los tres eventos a 390 y 1366, boleto y cuenta sin red, enviar y cancelar, agotado. Falta con una cuenta real en vivo.
- **En vivo desde las 11:21 UTC (142a4ed8), revisado a las 11:25 en la Feria:** portada, boletos, entrar y ayuda a 390 y 1366 sin errores; `/events/feria-puebla-2027` lleva a la portada; la cuenta abre sin red (datos simulados en el navegador). Teléfono con red lenta: la página del evento pasó de 3.5 a 1.7 s y la cuenta de 2.5 a 0.9 s.
- Pendiente: Payasos y Noche en vivo (la red de la nube no deja abrir esos dominios) y la cuenta con una sesión real.
## 28-12-2026 09:50–10:45 UTC (claude, nube) · Tipos de boleto, publicar, equipo y corte (SIN desplegar)

- **Adam (10:12 UTC):** «Esas cosas déjalas para después, continúa mejorando todo el sistema, ¿vale?» (no volver a pedirle por ahora precio, cargo, contacto, compra real ni pruebas en teléfono).
- **Boletos (panel, Fechas y precios → Precios):** agregar un tipo (VIP, niños), cambiar cuántos hay (nunca menos de lo vendido o apartado) y pausar o reanudar uno (`POST/PUT /events/manage/:id/offers`). En el teléfono esa tabla estaba oculta y no se podían ver ni cambiar precios.
- **Publicar un borrador:** botón «Publicar evento» (`POST /events/manage/:id/publish`). **Falla corregida:** un evento creado o publicado desde el panel salía a la venta sin boletos emitidos y contestaba «agotado». Se emiten al crear o publicar y el programador (`runTick`) emite los que falten. Las copias de eventos con mapa (`needsSeatMap`) esperan a publicar el mapa.
- **Preventas:** nacen dos días antes de la venta general y terminan cuando abre; «Preventa con código» pide código.
- **Equipo:** cambiar puesto, contraseña nueva, y cada quien cambia la suya (panel y taquilla); cierra las otras sesiones y queda en la auditoría.
- **Ventas y reportes:** tarjeta en taquilla ya no dice «Efectivo»; «Por resolver» con nombre, evento y monto; descarga de compras en español y con reembolsos parciales; cortes con contado, diferencia y nota. «Efectivo esperado» enseñaba lo vendido, no el efectivo. Ritmo de venta igual en Resumen y Zonas (7 días).
- **Taquilla:** el retiro dice quién se lo lleva, no pasa de lo que hay en caja y no se duplica; la nota del corte se guarda (antes se perdía).
- Probado en local con navegador. API 715 pruebas, panel 16, taquilla 9. Sin migraciones.

## 28-12-2026 09:46–10:00 UTC (claude, nube) · Apps en TestFlight y revisión en iPhone y iPad

- **TestFlight confirmado:** público 1.7.1 (1022) y equipo 1.6.0 (12), en pruebas.
- Revisadas las capturas nuevas de 7b417598 en iPhone (público) y iPad (equipo y público): cliente, cortesías, canales, orden, reembolso, inicio, cuenta y evento. Sin cambios de diseño.
- El recorrido del equipo en iPhone fallaba al escribir la contraseña (`Capturas.swift`, solo capturas, no la app): corregido, corre de nuevo con este commit.
- Pendiente: ver «Apps» en Pendientes vivos.

## 28-12-2026 04:47–08:05 UTC (claude, nube) · Apps: reembolsos reales, dinero por devolver y venta que abre sola (público 1.7.1, equipo 1.6.0)

- **Pedido de Adam:** «Continúa con todo porfa a full cada cosita».
- Equipo (c7bba06c, 999d2551, 16b9ac2f): ficha del cliente con foto y color, Cortesías persona por persona, Canales y orden en un solo recibo. Reembolso con la regla de Adam: monto real de `refundOptions`, cargo que se queda y motivo; sin `refundOptions` no promete monto. Inicio avisa primero del dinero por devolver (`GET admin/platform/money-waiting`).
- Público (c7bba06c, 7b417598): los boletos de varios días ya no se van a «Pasados» el segundo día. La venta abre sola con la app abierta al llegar `sale.nextChangeAt` (`VigiaVenta.kt` / `.swift`), con la hora del servidor, y también al volver de segundo plano; con `queueEnabled`, «Pagar» forma.
- Revisado: pruebas unitarias y capturas de Android (normal, oscuro, chico, letra). En tableta el emulador se cayó en la última corrida del equipo; en 999d2551 sí se revisó.
- **Play pruebas internas:** público 1.7.1 y equipo 1.6.0 subidos (corridas 52247127451 y 52247130214). **TestFlight:** en fila en GitHub desde las 07:22 UTC (52247132874 y 52247135385); el Swift de 7b417598 y 16b9ac2f aún no se compila.
- Pendiente: ver «Apps» en Pendientes vivos.

## 28-12-2026 07:20–07:30 UTC (claude, nube + PC de Adam) · e5aa5dbd en producción y fila de la Feria encendida

- **Adam (07:20:33):** «Sí, sube API, panel, taquilla y tienda, versión e5aa5dbd, quita las copias de regreso anteriores y enciende la fila virtual de la Feria a 1,000 personas por minuto.»
- En vivo: API 07:25:20, panel 07:25:44, taquilla 07:26:03, tienda 07:26:23. Sin migraciones. Todo responde 200; 13.2 GB libres.
- Copia de regreso por parte: 40a3e02c. Base respaldada en `C:\dev\datos\respaldos-experiencebt\20261228-e5aa5dbd`.
- **Fila virtual de la Feria encendida** (1,000 por minuto, 10 minutos por turno); venta cerrada hasta el 15-01-2027 10:00. Se apaga en el panel (configuración del evento → Fila virtual). Estado anterior en `C:\dev\datos\respaldos-experiencebt\20261228-fila-virtual`.

## 28-12-2026 07:01–07:10 UTC (claude, nube) · La tienda abre sola, repetida con fila y 1,000 personas (ae8b856, sin desplegar)

- API real en local, pagos simulados y fila a 1,000 por minuto. Portada, `/boletos` y ficha ya abiertas cambiaron solas entre 1.7 y 3.9 s después de la hora, también con el reloj del teléfono 5 minutos atrasado o adelantado. Al tocarles el turno se llegó al pago.
- A la vez, 1,000 personas simuladas: todas pasaron por la fila y crearon su orden sin errores; orden 0.3 s de mediana, 1.2 s máximo. Las 950 que pagaron recibieron boletos.
- Solo Chromium con pantalla de teléfono; falta un teléfono real. La app nueva se prueba cuando esté en TestFlight y Play interna.

## 28-12-2026 06:55–07:10 UTC (claude, nube) · Anular ventas, cerrar turno y fila virtual en el panel (SIN desplegar)

- **Taquilla, anular:** dice cómo devolver el dinero, antes y después de anular: «Entrega $1,200.00 en efectivo» o «Devuelve $600.00 en la terminal a la tarjeta que termina en 4242 (autorización …)». Una compra en línea dice que se reembolsa desde el panel. Con el código del boleto ya sale la venta completa (antes no se podía anular desde ahí). Las búsquedas de taquilla devuelven medio de pago, canal y estado.
- **Taquilla, mapa:** al cambiar de evento con el mapa cargando, los asientos quedaban grises hasta 6 s; ahora medio segundo.
- **Panel, fila virtual:** Ventas → «Fila virtual» la enciende, la apaga y cambia el ritmo (`GET/PUT /events/manage/:id/queue`); queda en la auditoría y aplica en 15 s. Al apagarla conserva el ritmo. El promotor solo la ve.
- **Panel, cortesías por lista:** campos alineados y con aire.
- **Apertura del 15 de enero, límites por dirección de internet** (los teléfonos de una compañía comparten una): formarse en la fila de 120 a 600 por minuto y pagar de 60 a 600 (por persona siguen 20). La consulta pública de estado de venta comparte una lectura cada 2 s y abre en el segundo exacto; apartar y cobrar siempre leen la base.
- Probado en local: venta, anulación con PIN en efectivo y tarjeta, cierre con faltante de $70 (pide PIN). API 704 pruebas, panel 16, taquilla 9.
- **Fila de la Feria en producción:** preparada, sin encender; respaldo y consulta en `C:\dev\datos\respaldos-experiencebt\20261228-fila-virtual`. Falta que Adam lo escriba en el hilo del panel.

## 28-12-2026 06:41–07:00 UTC (claude, nube) · Ensayo del minuto de apertura del 15 de enero (40a3e02c, en local)

- Pagos simulados, sin carga contra producción ni cambios de precio. La venta abre sola a la hora y nada se aparta antes. 1,000 personas a la vez: sin errores ni códigos repetidos. 600 personas por los últimos 500 boletos: sin vender de más. Pagadas sin aviso: confirmadas por conciliación entre 8 y 19 s.
- Sin fila, con 1,000 personas, crear la orden tardó 9.9 s de mediana; con fila a 1,500 por minuto, 0.5 s. Tiempos de un contenedor de 4 núcleos, no de producción.
- **Falla:** la tienda ya abierta en el teléfono no cambia al dar la hora; hay que recargarla para comprar. Pasada al hilo de la tienda; la app del público, por revisar en su hilo.
- **Decisión de Adam (06:52 UTC, tarjeta):** encender la fila virtual de la Feria para el 15 de enero, hasta 1,000 personas por minuto; se puede apagar en cualquier momento.
- **Corrección:** en el ensayo de avisos de pago (962e2faf) la conciliación estaba apagada en mi equipo, así que «20 compras sin boletos a los 44 s» exageraba. El rechazo 429 sí era real y está corregido.

## 28-12-2026 06:52–07:00 UTC (claude, nube) · Tienda: la venta abre sola con la página abierta (sin desplegar)

- El ensayo de la Feria vio que quien ya tenía la tienda abierta a las 10:00 seguía viendo «La venta abre el…» hasta recargar. `components/AperturaVenta.tsx`: a la hora exacta (reloj del servidor, no el del teléfono) pregunta a la API y, si ya abrió, actualiza la página sin recargar; entre 0 y 6 s al azar por persona, con reintentos y al volver a la pestaña. Portada, boletos, ficha y rutas de los tres eventos, con cuenta regresiva.
- La portada de la Feria ya no usa la copia de 60 s del estado de venta: sale del mismo evento que el precio.
- Ensayo con hora simulada: 9 de 9 pantallas abrieron solas (2 a 7 s), incluso con el teléfono 3 minutos atrasado; compras simuladas sin errores; 13 de 13 pruebas. No probado con carga.
- Fila virtual en la tienda, probada con turnos simulados de la apertura al pago. Corregido: con el reloj del teléfono adelantado no se mandaba el turno y no se podía apartar; si el turno vence o ya se usó sale «Volver a formarme»; si hay demasiada gente formándose dice «Te estamos formando» y reintenta; el título de la pestaña avisa «¡Es tu turno!».
- **Debe estar en vivo antes del 15-01-2027, 10:00.**

## 28-12-2026 06:41–06:55 UTC (claude, nube) · Crear y mover eventos, usado de principio a fin (SIN desplegar)

- Adam (06:40): «Continúa trabajando, ¿qué te falta?»
- **Error corregido:** en Crear evento, el clic en «Continuar» del segundo paso creaba el evento sin pasar por la revisión.
- **Error corregido:** la descripción escrita se perdía; ahora se guarda.
- **Error corregido:** cambiar la fecha de una feria de varios días la recortaba a unas horas (y la puerta y la venta terminaban ese mismo día). Ahora conserva lo que dura. Tampoco deja una fecha que termine antes de abrir la venta.
- Se escribe «Empieza» y «Termina» (hasta 90 días) en vez de minutos, también en Fechas y precios. El cupo sale del recinto y el precio ya no trae $250 puesto. Si el recinto está ocupado, dice con qué y deja crearlo de todos modos.
- Un promotor que abre la dirección a mano ve que los eventos los da de alta ExperienceBT, no un formulario que falla al final.

## 28-12-2026 06:13–06:20 UTC (claude, nube) · Tienda 40a3e02c en vivo, revisada

- Adam autorizó API, panel, taquilla y tienda 40a3e02c (06:05 UTC). Tienda en vivo 06:13 UTC; copia de regreso f412604f; 13.3 GB libres. La subió el hilo del panel.
- Revisado desde fuera: 8 enlaces de la Feria en 390 y 1366 sin errores; una página de orden se guardó y abrió sin red en producción (con una orden inexistente, sin comprar). Falta verlo con un boleto real y en un iPhone.

## 28-12-2026 06:05–06:15 UTC (claude, nube + PC de Adam) · API, panel, taquilla y tienda 40a3e02c en producción

- Permiso de Adam (06:05:40): «Sí, sube API, panel, taquilla y tienda, versión 40a3e02c, y quita las copias de regreso anteriores.» En vivo: API 06:12:33, panel 06:12:58, taquilla 06:13:16, tienda 06:13:36. Sin migraciones ni fallas.
- Comprobado sin sesión: salud, los tres login, portada y `/boletos` dan 200; siete entradas seguidas ya no se bloquean. Falta verlo con sesión.
- Una copia de regreso por parte: f412604f (API, panel, tienda) y a6677bf5 (taquilla), también en `C:\dev\datos\respaldos-servidor`. Base: `C:\dev\datos\respaldos-experiencebt\20261228-40a3e02c`. 13.3 GB libres; la PC, 57 GB.
- En main para la siguiente: «fin de semana» de la cartelera se decide con la hora del evento.

## 28-12-2026 05:57–06:01 UTC (claude, nube) · La hora del evento, igual en todos lados (en vivo con 40a3e02c)

- **Error corregido:** el PDF de boletos (compras de taquilla) decía la hora en UTC, 6 horas de más, porque el servidor corre en UTC. Ahora usa la zona del evento. Lo mismo en el calendario del panel.
- **Error corregido:** el boleto impreso y las pantallas de taquilla usaban la zona de la computadora de la caja: una con otra zona, o sin actualizar desde que se quitó el horario de verano, imprimía otra hora. Ahora sale de `apps/taquilla/lib/event-time.ts` con la zona del evento.
- Tableta parada: la barra «Cobrar» se queda abajo. API 702 y taquilla 9 en verde.

## 28-12-2026 05:40–05:50 UTC (claude, nube) · Tienda f412604f en vivo y boletos que abren sin señal (69a3930, en vivo con 40a3e02c)

- Adam autorizó API, panel y tienda f412604f (05:30 UTC) y repitió el texto de la tienda (05:47 UTC). En vivo 05:47 UTC; única copia de regreso 8440abd5; 5133f37f quitada; 13.3 GB libres. La subió el hilo del panel. Revisada desde fuera: 8 enlaces de la Feria en 390 y 1366 sin errores.
- **La tienda prometía «funciona sin señal» y no era cierto:** los pases se guardaban en el teléfono, pero la página no abría sin red. Ahora `apps/web/public/pases-sw.js` guarda la página de la orden (solo `/orders/<id>` y sus archivos; compra y pago van siempre a la red). Probado con la tienda apagada: abre y el QR sigue cambiando.
- Con la API caída, a quien ya pagó se le decía «Orden no encontrada». Ahora ve sus pases guardados o «No pudimos abrir tu compra», y se reintenta solo.
- El comprador ya no ve «Internal server error», «Failed to fetch» ni «Too Many Requests»; si falla al pagar, dice que no se le cobró. El pago se recupera solo tras un corte de red. Pantalla de error general en español (`app/error.tsx`).
- 11 de 11 pruebas; compras simuladas en los tres eventos en 390 y 1366 sin errores. Sin probar en un iPhone real.
## 28-12-2026 05:48–05:57 UTC (claude, nube) · Entrar varios a la vez desde el mismo wifi (en vivo con 40a3e02c)

- **Error corregido:** un filtro general dejaba solo 5 entradas por minuto por dirección IP, así que varios cajeros en el wifi del recinto (o compradores de una red celular) quedaban bloqueados. Ahora son 60 por IP; adivinar la contraseña de una cuenta sigue frenado por correo (5 fallos). Crear cuenta: 20 por minuto. Recuperar contraseña: 3 por correo y 15 por IP cada 15 min.
- **Error corregido:** taquilla enseñaba «Rate limit exceeded» y otros mensajes en inglés; panel y taquilla ahora los detectan con `packages/shared/src/idioma-error.ts`.
- Lo mismo en otras rutas que el público o las cajas llaman desde una sola IP: PIN de gerente 60 por minuto (cada cajero sigue con 5 fallos), recuperar boletos 60 cada 15 min (por correo sigue 1 cada 15 min y 3 al día), marca 600, fotos 3,000, cartelera 600, avisos del teléfono 200, reclamar y recibir boletos 120.
- Panel revisado en 390 y 1440 px (33 páginas como plataforma, 20 como promotor): sin textos cortados, letra chica ni desbordes; se agrandaron dos enlaces para el dedo.

## 28-12-2026 05:41–05:50 UTC (claude, nube) · Ensayo de evento cancelado (9e949904, en vivo con 40a3e02c)

- Pagos simulados. En línea bien: 248 compras devueltas en grupo, sin duplicados con dos llamadas a la vez; parciales y pendientes previos llegan al 100 %; el cobro sin boleto entra completo.
- **Falla en taquilla:** con el evento cancelado no deja devolver ventas de turnos anteriores (`void-refund.service.ts` compara con el inicio del turno y la taquilla siempre manda su `sessionId`). Corregida en 1a5cfd2d y repetida: turnos anteriores, otro cajero y tarjeta se devuelven, y las cajas cuadran al cerrar. Menor: al volver a consultar un turno ya cerrado, el esperado baja si el mismo cajero devolvió después una de esas ventas; el corte guardado no cambia.
- Sin ver las pantallas. Una compra reembolsada sin el cargo antes de la cancelación no recibe el cargo después.

## 28-12-2026 05:30–05:45 UTC (claude, nube + PC de Adam) · API, panel y tienda f412604f en producción

- Permiso de Adam (05:30:30): «Si sube API panel y tienda versión f412604f y quita copias de regreso anteriores porfa». API 05:38:00, panel 05:38:25; tienda 05:47:10 (`/`, `/boletos` y `/login` dan 200). Taquilla sigue en a6677bf5. Sin migraciones.
- Copias de regreso: a6677bf5 en API y panel, 8440abd5 en la tienda (también en la PC: `C:\dev\datos\respaldos-servidor\imagenes-8440abd5-web`). Respaldo de la base: `C:\dev\datos\respaldos-experiencebt\20261228-f412604f`. 13.3 GB libres.

## 28-12-2026 05:30–05:40 UTC (claude, nube) · Evento cancelado: devolver todas las compras en línea de una vez (en vivo con 40a3e02c)

- Adam (05:30): aprobó subir API, panel y tienda f412604f (en curso) y pidió seguir con todo. Lo de abajo NO va en f412604f.
- Antes, al cancelar un evento había que abrir compra por compra. Ahora, Evento > Ventas enseña «Devoluciones por cancelación»: cuánto falta pedir, cuánto falta hacer en el banco, lo devuelto y lo que toca a taquilla; un botón pide todas (25 por llamada, con avance) y las del banco se descargan en una lista y se marcan como hechas varias a la vez.
- API: `GET/POST /admin/events/:id/refunds` y `POST …/refunds/complete` (`modules/admin/event-refunds.service.ts`), solo ADMIN y SUPER_ADMIN con `payment:refund`, y solo con el evento cancelado. Lo vendido en taquilla no entra: ese dinero se entrega en la mano.
- Dos clics a la vez ya no piden dos reembolsos de la misma compra. Un reembolso pedido antes de cancelar el evento deja pendiente el cargo por servicio, que ahora también se debe.
- Inicio enseña primero el dinero que espera a una persona: cobros sin boleto que entregar, eventos cancelados sin devolver y reembolsos por hacer en el banco (`GET /admin/platform/money-waiting`). Ventas filtra «Reembolso: por hacer en el banco».
- **Error corregido:** la cuenta de ExperienceBT veía en Ventas las compras de todos, pero al abrir (o reembolsar) la de otro cliente daba «sin acceso».
- **Error corregido:** una compra cobrada sin boletos se podía cancelar, y con eso perdía su reembolso. Ahora solo se reembolsa.
- Taquilla: con el evento cancelado, cualquier cajero devuelve (con PIN de gerente) y el corte de cada quien cuadra: el efectivo cuenta en la caja de donde salió.
- El ensayo de la Feria encontró que taquilla rechazaba ventas de turnos anteriores aun con el evento cancelado; corregido, con prueba (API 697). En línea pasó: 248 compras devueltas sin duplicados.
- Quien pidió su reembolso antes de que se cancelara el evento se queda sin el cargo por servicio (decisión de Claude; Adam puede cambiarla).
- El Resumen de un evento cancelado ya no habla de ritmo de venta ni de días que faltan.
- Pruebas: API 696 y panel 16 en verde; en local, 111 compras pedidas y 3 marcadas. Sin probar con el banco.
- CentumPay no devuelve por API: cada devolución se hace en su portal.

## 28-12-2026 04:46–05:20 UTC (claude, nube + PC de Adam) · API, panel y taquilla a6677bf5 en producción

- Aprobado por Adam a las 04:45:59 («Sí, sube API, panel y taquilla.»). Migración `20261228010000_printers` aplicada (era la única pendiente; `Printer` con 0 filas).
- En vivo: API 05:16, panel 05:17, taquilla 05:19. `/health` ya dice `CENTUMPAY` y `paymentsConfigured: true`; panel, taquilla y tienda responden 200. Sin ver con sesión.
- La taquilla falló el primer intento porque se revisó a los 5 s; regresó sola y el segundo intento salió bien. El guion ahora espera más.
- Respaldo de la base: `C:\dev\datos\respaldos-experiencebt\20261228-a6677bf5`. Copias de regreso: a3414815, una por parte. 13.3 GB libres.
- Siguiente versión compilada: f412604f (corrida 52228476527). Falta el sí de Adam para API, panel y tienda.

## 28-12-2026 04:57–05:05 UTC (claude, nube) · Ensayo de reembolsos (962e2faf) y límite que frena los avisos de pago

- Con CentumPay simulado y cargo de $5: cliente, sin boleto, evento cancelado, parcial y cobro sin boleto de punta a punta cumplen la regla de Adam. Boletos de vuelta a la venta, QR rechazado, correo y contabilidad cuadran. No es un cobro ni una devolución real.
- **Falla nueva:** `apps/api/src/common/anti-abuse.interceptor.ts` limita a 20 por minuto por IP también los avisos de CentumPay. De 40 compras pagadas, 20 avisos recibieron 429 y a los 44 s seguían sin boletos. Corregida en 806c4c88 y repetida a las 05:05 UTC: 200 avisos seguidos desde una misma dirección, 200 compras con boletos. Los reembolsos también se repitieron bien.
- La app del equipo todavía dice «reembolso completo»; pasado al hilo de apps.

## 28-12-2026 04:46–05:00 UTC (claude, nube) · Política de reembolsos (decisión de Adam; el código aún NO la cumple)

- **Decisión de Adam (28-12, 04:46 UTC):** «Reembolsos siempre es todo menos el cargo por servicio». Se toma como regla para todos los eventos: dice cuánto se devuelve, no que todo evento acepte devoluciones (`refundable` sigue mandando; la Feria está en false y con cargo $0).
- Leído en main c45f414, sin ejecutar: `createRefund` devuelve el total con el cargo incluido; devolver el total menos el cargo contaría hoy como parcial (boletos válidos y sin volver a la venta); Contabilidad suma el total de las órdenes reembolsadas; nadie llama a `enqueueRefundNotification`, así que no sale correo de reembolso.
- Los textos de tienda y corporativo no mencionan el cargo. Pasado a los hilos de API/panel y de tienda, para la ronda posterior a a6677bf5. Textos y cálculo deben publicarse juntos.
- **Decisión de Adam (28-12, 04:48 UTC, tarjeta):** si el evento se cancela o se cobró sin entregar boleto, se devuelve el 100 %, con el cargo. Según notas de prensa, Profeco pide devolver también los cargos si el evento se cancela.
- La anulación de una venta en taquilla devuelve el total; se propuso dejarla así.

## 28-12-2026 04:47–05:05 UTC (claude, nube) · Reembolsos: todo menos el cargo por servicio (SIN desplegar)

- **Regla de Adam (28-12):** «Rembolosos siempre es todo menos el cargo por servicio vale». Tarjeta (04:48): si el evento se cancela o se cobró sin entregar boleto, se devuelve el 100 %, también el cargo.
- La regla vive en `apps/api/src/common/refund-policy.ts`; el panel solo enseña lo que calcula la API (`refundOptions` en el detalle de la compra). El evento cancelado y el cobro sin boleto fuerzan la devolución completa. No se puede pedir un segundo reembolso con uno pendiente.
- Panel, Ventas > compra > Reembolsar: motivo, cuánto se devuelve, qué pasa con el cargo y nota. Un cobro sin boletos ya se puede devolver desde ahí y lo avisa arriba.
- Cuentas: lo devuelto sale primero de los boletos y el cargo se queda como ingreso (`client-money.ts`, `afterRefund`); igual en reportes, Contabilidad y métricas.
- El comprador recibe un correo con lo devuelto y el aviso de que sus boletos ya no sirven (no a ventas de mostrador sin correo).
- La anulación en taquilla no cambia: corrige una venta del turno y devuelve todo.
- Repaso del panel (después de 962e2faf, va en la imagen siguiente): la compra de mostrador ya no enseña un correo inventado (dice «Sin correo» y deja agregarlo), los eventos en las mismas fechas y recinto salen en una línea y Zonas de acceso lleva a los eventos.
- **Avisos de pago frenados (lo encontró el ensayo de la Feria):** `anti-abuse.interceptor.ts` limitaba a 20 por minuto por IP también los avisos de CentumPay; en una ráfaga, del 21 en adelante se rechazaban y esos boletos esperaban a la conciliación. Ahora avisos 1,200/min, cobros 60/min por IP y 20 por persona, reembolsos con sesión 120/min. **Debe estar en producción antes del 15-01.** Pruebas: API 681 en verde.
- El ensayo con CentumPay simulado (cargo de $5) cumplió la regla en los cuatro casos. A quien nunca recibió boletos, el correo ya no le dice que «ya no sirven».
- Además, Liquidaciones enseña todos los días del periodo (194618f9). Pruebas: API 679 en verde y un reembolso completo en el panel local ($104 cobrados, $100 devueltos, $4 de cargo). Sin probar: la devolución real con el banco.

## 28-12-2026 00:47–03:40 UTC (claude, nube) · Apps: entrada según quién entra, módulos nuevos y otra repasada (público 1.6.0, equipo 1.5.0)

- Adam aprobó la propuesta (`.ai/maquetas/maqueta-12-modulos.jpg`) y pidió que, con muchos eventos, esas zonas enseñen siempre **los más próximos**, con la marca de cada uno. Regla igual a la del panel (`apps/admin/lib/event-art.ts`).
- Equipo: Inicio y Módulos con favoritos por persona y búsqueda; el evento, la taquilla y la puerta tienen su propia portada. Nuevos: Mensajes, Cortesías y Lista de espera. Cada perfil ve solo lo que sus permisos abren.
- Público: comprador con pase del próximo evento, «Todo lo tuyo» y Guardados en la barra; quien no tiene boleto ve la cartelera.
- Escáner: «Aún no abren las puertas» en ámbar con el texto del servidor. Dominio con Ver página y Compartir; Roles dice los permisos en palabras; las alertas de Inicio abren su evento.
- Incluye la impresión por Wi-Fi. Capturas vistas en Android, iPhone y iPad (claro, oscuro, letra grande, teléfono chico).
- **Sin desplegar:** la API que manda la marca de cada cliente y el orden por fecha (`mobile.service.ts`, d8563a75), y la tabla `Printer`. Sin ella la app ordena por su cuenta, usa el color de siempre y solo imprime el comprobante propio.
- El emulador de tableta en GitHub se muere a ratos (una vez en oscuro y otra en claro, mismo código): es del emulador, no de la app.

## 28-12-2026 01:02–01:25 UTC (claude, nube) · Imprimir boletos desde el teléfono en térmicas de red (617f20b5, SIN desplegar)

- Pedido de Adam: imprimir desde el teléfono por Wi-Fi si falla la computadora. Todavía no tiene modelo de impresora: pidió un backend que se adapte a cualquiera.
- API `apps/api/src/modules/printing` (`/taquilla/printing`): arma el boleto en ESC/POS, Star, ZPL o TSPL; el teléfono lo entrega por TCP 9100. **Migración aditiva** `20261228010000_printers`. Cómo agregar un modelo: `docs/IMPRESORAS-TERMICAS.md`.
- Android y iPhone: Más > Impresora permite Wi-Fi o Bluetooth, buscar en la red, escribir la IP y avisa tapa abierta o falta de papel. Sin API, comprobante propio (solo ESC/POS). La taquilla web ya da de alta impresoras (4f1b768a, otro hilo).
- Pruebas: API 661 en verde, 7 de Android contra una impresora simulada y el servicio contra Postgres local. Compilan Android (equipo y público) y el iPhone del público, que lleva el mismo código, en cf34fcf9; la compilación propia del equipo en iPhone seguía en cola.
- Sin probar: papel real, ninguna marca; tampoco se ha visto la pantalla de Impresora en un teléfono.

## 28-12-2026 01:09–01:16 UTC (claude, nube) · Segundo ensayo de la apertura con 4f1b768a: las cuatro fallas ya no se repiten

- Mismo ensayo aparte, con CentumPay y Brevo simulados. Compra reciente pagada sin aviso, con 250 carritos pendientes: confirmada en 34 s; una de hace 2 h entre 150: 64 s; rechazada y luego aprobada: entrega boleto y correo. La lectura meses antes se rechaza y el boleto entra bien el día. 20 personas en la misma red entran a la fila sin 429.
- Taquilla, corte, entrega en línea, QR, 500 compras a la vez y últimos 100 boletos: igual de bien. 68 pruebas de pagos, acceso, fila e impresión en verde.
- **Quedan menores:** la conciliación revisa 60 cobros recientes cada 30 s, así que con 1,000 pendientes y sin avisos tardaría unos 8 min; `/health` sigue en `paymentsConfigured: false` si solo está la cuenta CentumPay del servidor (así se probó). Avisado al hilo de la API.
- **Sin desplegar:** 4f1b768a trae la migración `20261228010000_printers`; falta el permiso de Adam en el hilo de la API.

## 28-12-2026 00:47–01:00 UTC (claude, nube) · Ensayo de la apertura de la Feria, sin tocar producción

- Adam: «prepara la apertura de la feria». En la tarjeta del precio eligió «Falta confirmarlo con la Feria»: no se cambia nada.
- **Riesgo principal:** la Feria sigue a $1 con 20,000 boletos y CentumPay en vivo, y la venta abre sola el 15-01-2027 a las 10:00. Si nadie cambia el precio o la fecha, se venden entradas reales a $1.
- Ensayo en la nube con main 68fe451, base sembrada y CentumPay y Brevo simulados. Bien: venta cerrada (403 con la fecha), cambio de precio desde la cuenta de plataforma (el organizador no puede), aviso «el precio cambió», compra, correo con enlace, QR dinámico, taquilla (efectivo, tarjeta, cortesía con PIN, entrega de compra en línea, corte sin diferencia), puerta (captura vieja, repetido y reingreso rechazados; lectura sin señal aceptada), 500 compras a la vez sin error y 150 personas por los últimos 100 boletos sin sobreventa.
- En vivo, solo lectura: 7 páginas de la Feria en teléfono y computadora y la entrada de taquilla abren sin errores.
- **Fallas pasadas al hilo de la API, sin corregir:** (1) `reconcileCentumPay` solo mira los 50 cobros pendientes más viejos de 6 h y los carritos abandonados nunca salen de PENDING: con 55 abandonados, una compra pagada sin aviso no se confirma; (2) una orden FAILED que luego recibe «approved» se queda sin boletos ni alerta; (3) `/access/scan` acepta entradas meses antes del evento; (4) los topes por IP de la fila virtual son bajos para celulares que comparten IP; `/health` y `launch-readiness.cjs` siguen pensando en Mercado Pago.
- **Pasado al hilo de la tienda:** Ayuda ofrece transferir boletos y la Feria no lo permite; no hay contacto visible.
- Se agregó `taquilla.experiencebt.com.mx` a la red del entorno de la nube (Adam lo aprobó en la tarjeta).
- No probado: cobro real nuevo, impresora, cámara, sesión en vivo ni el flujo visual de pago.

## 28-12-2026 04:47–05:10 UTC (claude, nube) · Tienda: repaso de detalle de la compra (7d6e5c3, sin desplegar)

- Adam: «Continúa con todo porfa a full cada cosita».
- **Falla que habría salido en plena Feria:** la cuenta mandaba los boletos al Historial, sin QR, 6 horas después del inicio del evento; en la Feria (18 días) pasaba desde el segundo día. Ahora siguen vigentes hasta el último día.
- Pago, carrito, boleto, orden, cuenta y calendario dicen «22 abr — 9 may, 2027» en vez de «jueves 22 de abril, 10 a. m.».
- Reembolsos (regla de Adam, 04:46 y 04:48 UTC): se devuelve todo menos el cargo por servicio; 100 % si el evento se cancela o se cobró sin entregar boleto. Textos en Términos, ficha del evento, orden reembolsada y sitio corporativo (`apps/corporate`, se despliega aparte). **Publicar junto con el cálculo nuevo de la API.**
- Aviso flotante de boletos apartados rehecho (un toque para pagar; ya no tapa la compra), tiempo de apartado real del evento, ayudas y errores del pago a 14 px, pie alineado en la compra.
- Compras simuladas en los tres eventos en 390 y 1366 sin errores; 7 de 7 pruebas.

## 28-12-2026 01:12–01:40 UTC (claude, nube y PC de Adam) · Tienda 8440abd5 EN PRODUCCIÓN

- Adam (01:12 y 01:16 UTC): «Sube a producción la tienda nueva, versión 8440abd5, y quita del servidor la copia de regreso anterior.»
- En vivo desde 01:28 UTC, id `6b00edede268`, sana, 0 reinicios. Única copia de regreso: 5133f37f (`antes-8440abd5`, `79a84c7dec01`). Se quitó 991eb681 con copia verificada en la PC. 13.25 GB libres.
- Revisada la Feria en vivo desde fuera: ocho enlaces en 390 y 1366, sin errores.
- La PC de Adam se reinicia sola: falla del controlador de video de NVIDIA (0x116) a las 01:25 y 01:36 UTC. Mientras siga, cargas y cambios en el servidor van con nohup y registro. Ocurre con la pantalla bloqueada y en reposo. Con el «Sí, cambia ese tiempo a nunca» de Adam (01:47 UTC), la pantalla ya no se apaga al bloquear con corriente, en los cuatro planes; valores anteriores en `C:\dev\temporal\pantalla-al-bloquear-antes-2026-12-27.txt`. Falta probarlo con un bloqueo de 10 minutos; si se repite, revisar controlador NVIDIA y Armoury Crate.
- Foto de Noche: preparada, espera que Adam entre al panel en Chrome.

## 28-12-2026 00:44–00:55 UTC (claude, nube) · Tienda: otra repasada y foto de Noche

- Adam: «Si» (cambiar la foto de Noche con «MARSIN16») y «Sí, continúa con otra repasada».
- Repasadas 14 rutas por evento en celular. Commit 5c920901 y el siguiente («transferir»), sin desplegar: la portada dice cuándo abre la venta («A la venta el 15 de enero, 10 a. m.», sale de la fecha real de la API; también en eventos del panel); `/evento`, `/como-llegar` y `/preguntas` de la Feria llevan a su sección (daban 404) y `/orders` a `/recuperar`; datos de evento para buscadores en la Feria (sin precio hasta abrir la venta); sitemap y robots con el dominio de cada evento; Términos sin «panel admin» ni «pasarela».
- «Transferir» solo se ofrece si el evento lo permite (la Feria tiene `transferAllowed: false` y Ayuda lo prometía): Ayuda, Preguntas, compra y cuenta. Lo reportó el hilo de la apertura de la Feria.
- Falta contacto visible en la tienda (correo o teléfono): espera que Adam confirme qué buzón se atiende.
- Compras simuladas en los tres eventos sin errores, 5 de 5 pruebas.
- Foto de Noche: se cambia desde el panel, sin IA. Copia de la foto y de la página en la carpeta de archivos del proyecto (`tienda-peak/noche-foto/`) y en la PC (`C:\dev\temporal\noche-foto`). En curso.

## 2026-12-27 (tarde, segunda ronda) · Apps: fila virtual, entrar con correo y Fechas (público 1.5.5, equipo 1.4.2)

- Pedido de Adam: «Cómo vas continúa mejorando todo porfa».
- Confirmado en TestFlight: público 1.5.4 (1019) disponible; equipo 1.4.1 subió bien. La hoja de acceso en iPhone ya llega al borde de abajo.
- Público, iPhone y Android: la fila virtual y «Es tu turno» van sobre la foto del evento, siempre oscuras y con el color del cliente; «Entra con tu correo» lleva foto y hoja. En iPhone el organizador ya no se repite cuando se llama igual que el evento.
- Equipo: Fechas y funciones abre con los días que faltan, puertas, inicio y duración.
- Commit c66e6fd4. Android en verde y revisado en teléfono, teléfono chico y letra grande. Subidas de 1.5.5 y 1.4.2 completas en Play interno y TestFlight: público 1.5.5 (1020) y equipo 1.4.2 (10) disponibles según la API de Apple. En iPhone y iPad ya se revisaron la fila y Fechas; «Entra con tu correo» también se revisó en iPhone (captura agregada en 482fd097).

## 2026-12-27 (tarde) · Apps: otra ronda de pantallas (equipo 1.4.1, público 1.5.4)

- Pedido de Adam: «Si ya te lo mando y continúa con todo lo demás porfa».
- Confirmado por la API de Apple: equipo 1.4.0 (8) y público 1.5.3 (1018) disponibles en TestFlight interno. Adam tiene instalada la pública; la del equipo sigue como invitación sin aceptar. Consulta de solo lectura: `mobile-estado-testflight.yml`.
- Rediseño en iPhone y Android: acceso con foto y hoja, Zonas y aforo con gente dentro y barra por zona, Recintos con la foto de su evento, Taquillas con resumen de los últimos turnos, corte de turno con su cifra principal, Auditoría con la cara de quien hizo cada cambio.
- Commits cb75ca76, b5435bf7 y 4809c103. Android (equipo y público) y iOS equipo en verde en b5435bf7; recorridos sin pendientes.
- Subidas: Play interno equipo 1.4.1 y público 1.5.4 listas. TestFlight de las dos lanzado sobre 4809c103, en cola por falta de Mac libres en GitHub.
## 28-12-2026 01:10 UTC (claude, nube): módulos por perfil, próximo evento y cobros que se quedaban sin boletos (SIN desplegar)
- Adam (00:47 UTC): otra repasada, módulos «de entrada rápida», ni de más ni de menos y según el perfil. (00:57 UTC): donde haya muchos eventos, enseñar siempre el más próximo con su propio branding.
- Panel: un solo catálogo (`components/shell/nav-config.ts`) decide menú, barra del teléfono, buscador y la pantalla nueva `/modulos` (buscador de módulos, eventos, clientes y compras; favoritos; áreas). Cada perfil ve lo suyo; prueba en `app/(platform)/_lib/modulos.test.ts`. Con 8 módulos o menos no hay «Módulos» en el menú.
- Arriba de Módulos, el evento que sigue (`nextMilestone`, misma regla que las apps: apertura de venta, si no la fecha) con su cartel y colores.
- Un cliente ya no abre pantallas de la consola (Clientes, Recintos, Equipo): lo lleva a su inicio. Al entrar, cada quien llega a su inicio y no a Eventos. Liquidaciones más corta y sin tecnicismos.
- API, hallazgos del ensayo de apertura: la conciliación de CentumPay revisa por turnos y primero lo reciente (antes 50 carritos abandonados tapaban las compras pagadas); una orden rechazada y luego aprobada entrega boletos o queda «pagada sin boletos» con alerta; una lectura más de 24 h antes de abrir puertas ya no gasta el boleto; límites de la fila virtual para celulares que comparten IP; `/health` y `launch-readiness.cjs` cuentan las cuentas de cobro del panel.
- Taquilla: el teléfono tiene los mismos cinco destinos que la computadora (faltaba Entregar); Corte ofrece continuar el turno abierto en otro equipo.
- Taquilla, Ajustes: «Impresoras para el teléfono» da de alta las térmicas de red (rutas `taquilla/printing`); probado con dirección local, dirección inválida y quitar.
- Panel: los días que faltan se cuentan por calendario en México en todas las pantallas (`calendarDaysTo`); antes Módulos decía 3 y el evento 4.
- API: `/health` y `launch-readiness` también cuentan la CentumPay del servidor.
- API: con mucha venta la conciliación de CentumPay sigue revisando los cobros recientes hasta 25 s por vuelta (nunca más de 5 consultas a la vez; si CentumPay falla, espera a la siguiente). Prueba con 1,000 pendientes.
- Panel: Clientes enseña próximo evento, qué falta y cobrado; el avance cuenta pasos (3/9) y ya no dice «listo» junto a «33%»; Auditoría con nombres para impresoras y reventa y sin las consultas de liquidación; Equipo en teléfono en renglones.
- Taquilla: Corte sin turno explica qué hacer.
- Panel, Liquidaciones (en main después de a6677bf5, viaja en la siguiente imagen): la gráfica enseña todos los días del periodo y no solo los que tuvieron venta; en teléfono las cifras van en renglones.
- Pruebas: API 657, panel 15, taquilla 7; tipos limpios. Revisado con los seis perfiles en local.

## 27-12-2026 22:05–22:16 UTC (claude, nube y PC de Adam): API, panel y taquilla a3414815 EN PRODUCCIÓN
- Adam: «Si continúa» (22:01), «Sí, sube API, panel y taquilla.» (22:01 y 22:14 UTC). Primero subió 57a1a484 (API y panel) y luego a3414815 (las tres).
- Vivas: API `7f8b3690e5b7`, panel `477ec73fba06`, taquilla `3bcc8c2e6e6d`. Sanas, sin 5xx ni migraciones; `taquilla/session/mine` sin sesión da 401.
- **Regreso:** `antes-a3414815` (API 42e51a54dab4, panel 18032bf6f53d, taquilla d43129528b62), con copia en `C:\dev\datos\respaldos-servidor` (`imagenes-57a1a484`, `imagenes-3c53bb66`). **Espacio:** 13.26 GB libres.
- Falta ver las pantallas en vivo con sesión.

## 27-12-2026 21:28 UTC (claude, nube): compra, Reportes, Aforo y turno abierto en taquilla (a3414815)
- Adam (21:16 UTC): «Cómo vas continúa mejorando todocporfa». Se junta con 57a1a484 en una sola subida: API, panel y taquilla.
- Detalle de compra: un solo historial con nombre de quién hizo qué, quién vendió, asiento «fila B, asiento 9», sin claves internas ni Banorte. La API devuelve `cashierName` y `audit?entityId=`.
- Reportes: cifras a la derecha. Aforo: eventos del más próximo al más lejano y gente esperada por zona.
- Taquilla: si la persona dejó un turno abierto en otro equipo se le ofrece seguirlo (`GET taquilla/session/mine`); antes pedía un fondo nuevo y ese número se perdía. «Escenario» ya no queda pegado al borde del mapa.
- Pruebas: API 650, panel 7, taquilla 7; tipos limpios. Subir primero la API: panel y taquilla usan sus campos nuevos.

## 27-12-2026 21:18–21:21 UTC (claude, nube y PC de Adam): API y panel 9e7c5c49 EN PRODUCCIÓN
- Adam (21:18 UTC): «Sí, sube API y panel.» API `4351a87c16b7`, panel `4ff6c0810d3b`: reembolsos parciales. Sanos, sin 5xx ni migraciones; venta cerrada hasta el 15 de enero. La PC subió 9e7c5c49 y no 57a1a484: esas mejoras van en la siguiente subida.
- **Regreso:** `antes-9e7c5c49` (3c53bb66), con copia en `C:\dev\datos\respaldos-servidor\imagenes-3c53bb66`. **Espacio:** 13.49 GB libres.

## 27-12-2026 21:25 UTC (claude, nube): Ventas, Equipo y Salida del público (57a1a484)
- Ventas del promotor: vendido, boletos, parte en línea y compra promedio en vez de tasa de aprobación. Fechas «26 dic, 8:43 p.m.».
- «Egress y cumplimiento» ahora es «Salida del público», con estados y motivos en español claro. Equipo sin caja «Relacionado».
- El permiso anterior de Adam quedó en el hilo de la tienda; la PC solo acepta el que escribe en este hilo.

## 27-12-2026 22:23–22:27 UTC (claude-code, nube y PC de Adam): capataz de 5133f37f
- Entrar, carrito, pago y legales: Feria 9.7, Payasos 9.9, Noche 9.9. Principales: 8.0, 7.7 y 8.5 (bajaron de 8.9, 9.1 y 9.5) por `imagen-estirada`: el capataz lee el tamaño declarado en `sizes`, no el del archivo. Informes en la PC: `ebt-vivo-*\2026-12-27_1544` y `ebt-resto-*` 1551, 1602 y 1603.
- Algo era cierto: en celulares de 2x tres fotos quedaban en 1.4 veces. Corregido en a159a7d6: medido en 63 combinaciones, ninguna baja de 1.97. En pantallas de 3x sigue la versión ligera a propósito; el aviso del capataz ahí es falso.
- CLS con las letras retrasadas 1.5 s: máximo 0.028 en 24 vistas; el 0.105 de boletos de la Feria no se repitió.
- Sin subir a producción: va en la próxima subida.

## 27-12-2026 21:41–21:43 UTC (claude-code, nube y PC de Adam): tienda 5133f37f EN PRODUCCIÓN
- Adam (21:41:47 UTC): «Sube a producción la tienda nueva, versión 5133f37f, y quita del servidor la copia de regreso anterior.» Corrida 52175309234, imagen 79a84c7dec01.
- Lleva compra, cuenta, ayuda, velocidad en celular y vista de zona. Se quitó 759527d77764 (521e375e; copia en la PC). Regreso: `antes-5133f37f` de web (461c130d2278, la 991eb681). Solo se recreó web. Quedaron 13.49 GB.

## 27-12-2026 21:33–21:38 UTC (claude-code, nube): la tienda abre más rápido en celular
- Adam: «Bien continúa». No nombra la versión, así que 2d50f756 no se subió; la siguiente imagen ya la incluye.
- Medido en local con internet lento y teléfono modesto (foto principal lista): Payasos 5.5 → 3.2 s, El evento de Payasos 4.6 → 1.6 s, Feria 3.5 → 2.5 s, Noche 3.6 → 3.1 s.
- d6833560: fotos a unas 2.5 veces su tamaño en teléfono (`SIZES` en photo.ts, versiones de 1080 px en `public/feria`), letras sin precarga (las de la Feria bajaban en todos los eventos).
- «Ver desde aquí» llena la pantalla del teléfono: era un `footer` y heredaba el hueco de la barra de compra.
- tsc, jest 2/2, build y compras simuladas bien. Sin subir a producción: falta el sí de Adam.

## 27-12-2026 21:16–21:22 UTC (claude-code, nube): compra abierta, cuenta y ayuda pulidas
- Adam: «Cómo vas continúa mejorando todocporfa».
- Revisadas con venta simulada en los tres eventos (390 y 1366): elegir, pagar, errores, boleto con QR, pago pendiente, cuenta, recuperar boletos, ayuda, contraseña y página no encontrada.
- Errores del pago: en Noche casi no se leían (contraste 2.5); ahora el campo se marca en rojo y el aviso usa los colores del evento.
- «Pagar» mide 54 px como «Continuar» (tenía 42); todo botón y enlace responde al tocarlo (`:where(...):active` en globals.css).
- `--radio-boton`: la compra usa la forma de botón de la portada (Payasos 12 px, Noche 8 px, Feria cápsula). Fondo liso (`data-fondo-liso`) en vez de manchas de color. Margen de 20 px en teléfono en toda la compra.
- Hasta dc50104f, con los títulos en teléfono acostado (7055fc93). tsc, jest 2/2, build y compras simuladas bien. Sin subir a producción: falta el sí de Adam.

## 27-12-2026 21:15 UTC (claude, nube): reembolsos parciales en Contabilidad y Liquidaciones (en main, SIN subir)
- **Decisión de Adam (27-12, 21:05 UTC):** contar lo que queda pagado tras un reembolso parcial. Antes la compra completa desaparecía de las cifras.
- Regla en `apps/api/src/common/client-money.ts` (`afterRefund`, `partialRefunds`, `groupMoney`): boletos, cargo por servicio y comisión bajan en la misma proporción que lo devuelto. La usan Contabilidad, Liquidaciones, Ventas, reporte del evento, serie de ventas y las liquidaciones mensuales. Las cifras quedan iguales si no hay reembolsos parciales.
- Lo devuelto en parte también suma en «Reembolsos» y se lee en Movimientos. Sin cambiar: tarjetas de «cobrado hoy» y pronósticos, que siguen contando solo compras completas.

## 27-12-2026 20:16–20:24 UTC (claude, nube y PC de Adam): API, panel y taquilla ligeros 3c53bb66 EN PRODUCCIÓN
- Adam (20:16 UTC): «Sí, sube API, panel y taquilla.» Corrida 52165488213. API `6d6f2927b11c`, panel `24b673b585ec`, taquilla `d43129528b62`. Sanos, estilos y favicon en 200, sin 5xx ni migraciones; venta cerrada hasta el 15 de enero. **Sin revisar:** pantallas con sesión en vivo.
- Lleva las imágenes ligeras (e61dfa43) y Entregar boletos con la búsqueda sin acentos (3c53bb66).
- **Regreso:** `antes-3c53bb66` (bc05e5d6), con copia en `C:\dev\datos\respaldos-servidor\imagenes-bc05e5d6`. Se quitaron las de bf169762.
- **Espacio:** de 9.69 a **11.39 GB libres**; el punto más bajo fue 9.69.

## 27-12-2026 20:25 UTC (claude, nube): taquilla, Entregar boletos (en main, SIN subir)
- Buscar y Entregar encuentran nombres sin acentos («rodriguez» → «Rodríguez»), y Entregar ya acepta el folio con «RCP-» (antes decía que no había compras). Cambio en `apps/api/.../willcall.service.ts`: requiere subir la API.
- Entregar rediseñada: lista con renglones, detalle de una compra, botón «Entregar N boletos» y aviso si otra caja ya los entregó. Botones de Reimprimir/correo sin cajas grises.

## 27-12-2026 20:15 UTC (claude, nube): imágenes de panel y taquilla con salida única (en main, SIN subir)
- Mismo molde que la tienda (521e375e): `SALIDA_UNICA` en `apps/{admin,taquilla}/next.config.ts` y `docker/{admin,taquilla}.Dockerfile`. Probadas arrancando en local: páginas, estilos, iconos y favicon responden.
- **Al subir:** el servicio no debe tener un `command` que llame a `next start`; ahora arranca con `node apps/<app>/server.js`. Falta permiso de Adam.
- Corrida 52164559818 (e61dfa43), en verde. Tamaño comprimido: panel 376 → 80 MB, taquilla 256 → 76 MB.

## 27-12-2026 21:12–21:16 UTC (claude-code, nube y PC de Adam): capataz de 991eb681
- En vivo: páginas principales Feria 8.9, Payasos 9.1, Noche 9.5; entrar, carrito, pago y legales 9.2, 9.4 y 9.4.
- Corregido en 7055fc93: título de 30 px en todas las páginas con el teléfono acostado (carrito y pago tenían 32 contra 42). Va en la próxima subida; no amerita una sola.
- Servidor: 9.43 GB libres; Nexara compiló y dejó unos 3 GB de caché recuperable (no se toca).

## 27-12-2026 20:49–20:50 UTC (claude-code, nube y PC de Adam): tienda 991eb681 EN PRODUCCIÓN
- Adam (20:49:23 UTC): «Sube a producción la tienda nueva, versión 991eb681, y quita del servidor la copia de regreso anterior.» Corrida 52168206027, imagen 461c130d2278.
- Lleva las mejoras de entrar, carrito y pago (e2b41317). Se quitó bada58044576 (bc05e5d6; copia en la PC). Regreso: `antes-991eb681` de web (759527d77764, la 521e375e). Solo se recreó web. Quedaron 12.57 GB.

## 27-12-2026 20:24–20:50 UTC (claude-code, nube y PC de Adam): capataz de 521e375e y páginas que faltaban
- En vivo: Feria 8.9, Payasos 9.1, Noche 9.5. Páginas nunca medidas (entrar, carrito y pago vacíos, términos, privacidad): 7.5, 7.5 y 7.7. La cuenta por dentro sigue sin medir. Informes en la PC: `C:\dev\datos\capataz\ebt-resto-*\2026-12-27_1424`.
- Corregido en e2b41317: texto de 16 px, foto al lado en teléfono acostado para que se vea «Elegir boletos», respuesta al presionar y al pasar el mouse, y foto de entrar por el optimizador (en Payasos era el JPG original de 583 KB).
- Contraste de los textos sobre fotos medido en 27 vistas: todos pasan.
- Sin subir a producción: falta el sí de Adam.

## 27-12-2026 20:09–20:11 UTC (claude-code, nube y PC de Adam): tienda ligera 521e375e EN PRODUCCIÓN
- Adam (20:09:00 UTC): «Sube a producción la tienda nueva, versión 521e375e, y quita del servidor la copia de regreso anterior.» Corrida 52163960421, imagen 759527d77764.
- Primera con salida única de Next: portadas, estáticos, fotos WebP y AVIF, boletos, entrar y carrito bien; registros sin errores.
- Se quitó 6f5cfa75acbd (4dda8b6b; copia en la PC). Regreso: `antes-521e375e` de web (bada58044576, la bc05e5d6). Solo se recreó web.
- Mínimo en la carga 9.54 GB; quedaron 9.68.

## 27-12-2026 19:55–20:10 UTC (claude-code, nube y PC de Adam): capataz de bc05e5d6, pulido y tienda ligera (521e375e)
- Calificación en vivo: Feria 8.4, Payasos 8.7, Noche 9.0. La única grave es falsa (`imagen-estirada`). Informes en la PC: `C:\dev\datos\capataz\ebt-vivo-*\2026-12-27_1346`.
- a4259255: «Payasos Chispitas» junto en el título de El evento, párrafos de 58ch, tres grosores en boletos, un solo encabezado `header` en la portada de la Feria.
- 521e375e: imagen de la tienda con la salida única de Next (`SALIDA_UNICA=1` en `docker/web.Dockerfile`; arranca con `node apps/web/server.js`). Descomprimida baja de 1,051 a 289 MB. La corrida prueba /healthz y una foto achicada. El panel y la taquilla pueden hacer lo mismo.
- No se corrige: `ritmo-desparejo` (la separación ya es pareja: 104, 88 y 48 px), fotos sin 2x (las subidas llegan a 1920 px) y títulos grandes de portada (decisión de Adam).
- Corrección: el id de la imagen bc05e5d6 es bada58044576.
- Lista en la PC (corrida 52163960421, imagen 759527d77764), sin subir: falta el sí de Adam.

## 27-12-2026 19:42–19:53 UTC (claude, nube y PC de Adam): API, panel y taquilla bc05e5d6 EN PRODUCCIÓN
- Adam (19:42 UTC): «Sí, sube API, panel y taquilla.» Corrida 52158705372. API `fc44f2455f5d` (19:49), panel `cb540f233079` (19:51), taquilla `76584b905805` (19:52). Sanos, sin 5xx ni migraciones; la venta sigue cerrada hasta el 15 de enero. **Sin revisar:** pantallas con sesión en vivo.
- **Regreso:** `antes-bc05e5d6` (bf169762), con copia en `C:\dev\datos\respaldos-servidor\imagenes-bf169762`. Se quitaron las copias anteriores.
- **Espacio:** 8.50 GB libres al terminar. Nexara falla bajo 8.03 y compila en el mismo servidor. El archivo de la taquilla se cargó desde `/dev/shm` para no ocupar disco.

## 27-12-2026 18:56–19:05 UTC (claude, nube y PC de Adam): espacio liberado y el día ya empieza a medianoche de México (en main, SIN subir)
- Adam (18:56 UTC): «Sí, borra blackticket:8ac317ed y blackticket:cd87f4a4». Borradas solo esas dos: 8.92 → 10.58 GB. Black Ticket conserva `5549e2c3` (viva) y `40d5eee0`.
- **Error corregido (API):** el servidor corre en UTC, así que «Hoy», semana, mes, Liquidaciones, el turno por caja y las gráficas por día cortaban a las 6 p. m. de Puebla: lo vendido de noche salía al día siguiente. Ahora todo usa `common/mexico-time.ts` (4 pruebas). No cambia ningún cobro ni dato guardado.
- **Panel:** en las gráficas, el día de hoy va punteado y dice «Hoy»: con línea llena parecía que la venta se desplomaba.
- **Verificado:** 642 pruebas de la API, 7 del panel, compilación y capturas con datos de prueba.

## 27-12-2026 18:05–18:43 UTC (claude, nube y PC de Adam): API, panel y taquilla bf169762 EN PRODUCCIÓN
- Adam (18:05 UTC): «Sí, sube API, panel y taquilla.» Corrida 52149754500 (bf169762), archivos en `C:\dev\temporal\imagenes-bf169762`.
- **API** `996b5e590297` viva desde las 18:26, sana; regreso `antes-e2d5f745` (`b290cce77465`). Sin migraciones. **Panel** `9f87b99480ef` (18:40) y **taquilla** `e7b1efb18f58` (18:42), sanos; regreso `antes-e2d5f745` (fd829cb1). Sin 5xx; la venta sigue cerrada. Quedan 8.73 GB libres. Copias de regreso en `C:\dev\datos\respaldos-servidor\imagenes-fd829cb1` e `imagenes-87e9d30e`.
- Pedido a Adam: borrar `blackticket:8ac317ed` y `blackticket:cd87f4a4` (viejas, sin uso, unos 1.7 GB).
- **En main, sin subir:** Resumen del organizador con boletos vendidos por evento; `/channels` lleva a Reportes (su reparto por porcentajes no lo usaba la venta); taquilla con lo que ya se vende primero y fechas legibles en lo demás; la API avisa en español y no deja abrir la venta después de que termina el evento.

## 27-12-2026 06:34–08:45 UTC (claude-code, nube): la app del equipo rediseñada completa; equipo 1.4.0 y público 1.5.3 subiendo
- Adam mandó tres capturas de su TestFlight (Inicio, Reportes, Órdenes: «se ven muy equis») y, al ver la maqueta `.ai/maquetas/maqueta-11-equipo.jpg`, eligió «Sí, así en toda la app».
- **Estilo:** foto del evento con la cuenta regresiva, hoja blanca con lanzadores 3D, una sola tarjeta con color y su gráfica, cliente en una píldora, órdenes por día con los intentos repetidos juntos, ediciones en hoja inferior. Piezas en `PlatformPiezas` y `ListaOrdenes` (Swift y Kotlin). Commits c7e33a74 a 8002eed9.
- **Errores encontrados con las capturas y corregidos (544a5a87):** en Android la app se cerraba al editar precios, reglas, fechas de venta y reparto (scroll dentro de la hoja nueva; no llegó a publicarse, 1.3.2 no lo trae), y abrir desde una liga con la app cerrada llevaba a Inicio en vez de al evento. El recorrido de capturas ahora falla si la app se cierra.
- **Verificado:** compilan las dos apps en Android e iOS con 544a5a87; capturas revisadas en Android (normal, chico casi sin datos, letra grande, oscuro, tableta), iPhone y iPad. 8002eed9 son ajustes menores posteriores. **Sin probar:** teléfonos reales.
- **Subidas confirmadas de antes:** público 1.5.2 y equipo 1.3.2 en TestFlight y Play interno.
- **Subidas nuevas (sobre 8002eed9), las cuatro terminaron bien:** TestFlight equipo 52081153370 y público 52081182348; Play interno equipo 52081155338 y público 52081184403.
- **Para la API (sin tocar):** el ritmo de venta dice «en ritmo» sin ventas; las órdenes pendientes nunca vencen (la app dice «No terminó de pagar» a las 6 h); los días se cortan en UTC (la app agrupa por hora de México).

## 27-12-2026 07:09–07:38 UTC (claude, PC de Adam): panel y taquilla fd829cb1 EN PRODUCCIÓN
- Adam (06:36 UTC): «Sí, sube panel y taquilla.» Panel `bc659c7c3bee` (07:09), taquilla `ff0ec591d800` (07:38). Los ocho contenedores y Nexara sanos, sin 5xx; la venta de la Feria sigue cerrada hasta el 15 de enero. **Sin revisar:** pantallas con sesión en vivo.
- **Regreso:** `antes-fd829cb1` (panel `5b83cbbfa93f`, taquilla `e4c26c3cf21d`, versión 87e9d30e), con copia en `C:\dev\datos\respaldos-servidor\imagenes-87e9d30e`. Se quitaron las copias viejas (aaba1ca).
- **Espacio:** bajó a 7.46 GB a las 07:12 porque Nexara compila en el mismo servidor; la taquilla esperó. Quedó en 10.35 GB. Medir siempre antes de cargar.

## 27-12-2026 19:42–19:46 UTC (claude-code, nube y PC de Adam): tienda bc05e5d6 EN PRODUCCIÓN
- Adam (19:42:39 UTC): «Sube a producción la tienda nueva, versión bc05e5d6, y quita del servidor la copia de regreso anterior.» Corrida 52158705372, imagen bada58044577.
- Lleva las correcciones del capataz (53de1c2b). Se quitó 826e5337a37c (e2d5f745; copia en la PC). Regreso: `antes-bc05e5d6` de web (6f5cfa75acbd, la 4dda8b6b). Solo se recreó web.
- Mínimo en la carga 8.65 GB; quedaron 9.17.

## 27-12-2026 19:05–19:30 UTC (claude-code, nube): capataz de 4dda8b6b y sus correcciones
- Calificación en vivo: Feria 4.5 → 6.5, Payasos 2.8 → 7.3, Noche 1.6 → 7.6. Sin fallas que bloqueen. Informes en la PC: `C:\dev\datos\capataz\ebt-vivo-*\2026-12-27_1303`.
- Corregido en 53de1c2b: texto de 16 px en la portada de la Feria y en boletos; «Ver boletos» de la entrada en contorno desde tableta (el lleno es el de la portada); logotipo de la Feria a 24 px en teléfono; título de boletos de 30 px con el teléfono acostado; tres zonas en un renglón desde 700 px; línea de orilla encima de la sombra en las fotos con texto.
- Falsos positivos: `imagen-estirada` de la Feria a 430 y `contenido-chico-en-monitor`.
- tsc, jest 2/2, build y compra simulada en los tres eventos (390 y 1366) bien. Sin subir a producción: falta el sí de Adam.

## 27-12-2026 18:38–19:00 UTC (claude-code, nube y PC de Adam): tienda 4dda8b6b EN PRODUCCIÓN
- Adam (18:38:14 UTC): «Sube a producción la tienda nueva, versión 4dda8b6b, y quita del servidor la copia de regreso anterior.» Corrida 52152613087, imagen 6f5cfa75acbd.
- Lleva las fotos sin repetir entre páginas y la foto del evento en boletos, entrar, carrito y pago vacíos.
- Se quitó 051e633ed403 (e9169305; copia en la PC). Regreso: `antes-4dda8b6b` de web (826e5337a37c, la e2d5f745). Solo se recreó web.
- Se esperó a panel y taquilla, y a que Adam aprobara borrar dos imágenes viejas de Black Ticket. Mínimo en la carga 8.66 GB; quedaron 9.18.

## 27-12-2026 18:05–18:25 UTC (claude-code, nube y PC de Adam): tienda e2d5f745 EN PRODUCCIÓN (menú de Payasos en celular)
- Adam (18:05:46 UTC): «Sube a producción la tienda nueva, versión e2d5f745, y quita del servidor la copia de regreso anterior.» Corrida 52077045370, imagen 826e5337a37c.
- Se quitó 4c8dc4742fba (56a1ea5e; copia en la PC). Regreso: `antes-e2d5f745` de web (051e633ed403, la e9169305). Solo se recreó web.
- Se pausó 15 minutos en la parte 8 de 21 porque Nexara compilaba; mínimo durante la carga 9.78 GB, quedaron 10.29.

## 27-12-2026 18:06–18:20 UTC (claude-code, nube): fotos sin repetir y foto en boletos y entrar, en main SIN subir
- Adam (18:06 UTC): «Si ya te lo mando y continúa con todo lo demás porfa». Va en la versión que siga a e2d5f745.
- El evento, Cómo llegar y Preguntas enseñaban todas las fotos (unas 8 cada una). Ahora se reparten: cada una abre con la suya y no repite las de las otras dos (`components/auto/Rutas.tsx`). La portada las sigue enseñando todas.
- Boletos lleva la foto del evento junto al título en computadora (en celular no, para que los precios queden arriba) y Entrar de Noche ya trae foto.
- Verificado: tsc, build, 2 pruebas; cinco páginas de Payasos y Noche y boletos de la Feria a 390 y 1366 px sin desborde ni errores.
- Carrito y pago vacíos llevan la foto del evento (`components/storefront/FotoEvento.tsx`). Compra simulada hasta el QR en los tres eventos a 390 y 1366 px, sin errores.
- **Pendiente (panel, con permiso de Adam):** la foto de Noche con el letrero inventado («MARSIN…») es una foto subida al evento; hay que cambiarla ahí.

## 27-12-2026 07:50 UTC (claude-code, nube): menú del celular en blanco en Payasos, corregido en main SIN subir
- **Defecto en vivo (viene desde 56a1ea5e o antes):** en Payasos, el menú del celular de portada, evento, cómo llegar y preguntas abre con letras blancas sobre fondo blanco. Feria y Noche se ven bien.
- Causa: la hoja del menú heredaba la letra blanca de la barra con el fondo claro de la página. Ahora usa el color hondo de la barra (`components/auto/Barra.module.scss`). También se agregó «Entrar», como en las demás páginas.
- Verificado: tsc, build y capturas del menú abierto en Payasos y Noche a 390 px. Falta el sí escrito de Adam.

## 27-12-2026 07:08–07:43 UTC (claude-code, nube y PC de Adam): tienda e9169305 EN PRODUCCIÓN
- Adam (07:08:46 UTC): «Sube a producción la tienda nueva, versión e9169305, y quita del servidor la copia de regreso anterior.» Corrida 52072394711, imagen 051e633ed403.
- Lleva el encabezado único, mi cuenta, ayuda, entrar, carrito y página no encontrada.
- Se quitó `antes-56a1ea5e` (b289b3e5b945; copia en la PC). Regreso: `antes-e9169305` (4c8dc4742fba, la 56a1ea5e). Solo se recreó web.
- Se esperó media hora: Nexara compilaba en el servidor y el espacio bajó a 7.59 GB. Se cargó con 10.35; punto más bajo 8.43; quedaron 8.95 GB. **Otra carga no cabe sin liberar antes** (la tienda necesita empezar con 10.0).
- Verificado en vivo: 60 vistas de los tres eventos a 390 y 1366 px responden bien y la ruta inexistente da 404 en español. **No probado:** cobro real ni capataz.

## 27-12-2026 07:00–07:20 UTC (claude-code, nube): el mismo encabezado en toda la tienda, en main SIN subir
- Sigue «Y continúa mejorando todo va» (06:36 UTC). Sale de la revisión en vivo de 56a1ea5e.
- **Encabezado:** boletos, ayuda, cuenta y compra usan el alto, márgenes, letra y botón «Boletos» de la portada de cada evento; en celular todas dicen «Menú». La portada de la Feria ya usa el mismo componente (`SiteHeader`) y por fin tiene menú en celular. «Entrar» pasó al menú del celular; en computadora se entra por «Mi cuenta» del pie.
- **Boletos:** el contenido arranca en la misma línea que el logotipo; antes de la venta el precio va grande en su talón.
- «Muy pronto a la venta» es un aviso y el botón dice «Ver precios». Títulos de la Feria sin negrita falsa.
- **Verificado:** tsc, build y 2 pruebas; 320 a 2560 px sin desborde ni errores de JavaScript, con y sin sesión; compra simulada hasta el QR en los tres eventos a 390 y 1366. **Sin probar:** cobro real y capataz.
- **Pendiente (datos del evento, desde el panel):** Payasos y Noche repiten fotos entre páginas, y una foto de Noche trae un letrero inventado («MARSIN16»).

## 27-12-2026 06:36–06:56 UTC (claude-code, nube y PC de Adam): tienda 56a1ea5e EN PRODUCCIÓN
- Adam (06:35:53 UTC): «Sube a producción la tienda nueva, versión 56a1ea5e, y quita del servidor la copia de regreso anterior.» Corrida 52061328489, imagen 4c8dc4742fba.
- Lleva la página de boletos igual a la portada (967fa2d), las correcciones del capataz (80d1ab7) y la compra completa (56a1ea5).
- Se quitó `antes-9910006e` (3927de433339, tres etiquetas; copia en la PC). Regreso: `antes-56a1ea5e` (b289b3e5b945). Solo se recreó web.
- La primera carga por SSH se cortó (el servidor cerró la conexión) sin afectar lo que estaba en vivo; entró por partes verificadas de 24 MB. Espacio: 9.39 GB libres, punto más bajo 8.88.
- Verificado en vivo: 42 vistas de los tres eventos a 390 y 1366 px en 200, sin errores de JavaScript, desborde ni fotos rotas. **No probado:** un cobro real.

## 27-12-2026 06:34 UTC (claude-code, nube): mi cuenta, ayuda, entrar, carrito y página no encontrada, en main SIN subir
- Adam (06:34 y 06:36 UTC): «Continúa mejorando todo va» y «Y continúa mejorando todo va». Va en la versión que siga a 56a1ea5e.
- **Mi cuenta:** en eventos oscuros «Ver QR» salía blanco sobre blanco; corregido. Las cuatro pestañas caben desde 360 px, un boleto recibido se acepta con un botón (antes: copiar el código), «General» ya no se repite por boleto y se quitaron las fichas de confianza.
- **Página no encontrada** propia en español (antes la de Next, en inglés y sin menú). Ayuda en cuatro tarjetas con su acción; enlaces subrayados del color del texto; Términos con el logo del evento.
- Entrar: un botón lleno, Google con contorno y lo demás como enlace. Carrito vacío en un solo mensaje. Títulos de pestaña propios. Inicial de la cuenta legible en el encabezado.
- Mi cuenta ya no brinca al cargar (el salto medido bajó de 0.20–0.39 a 0) y el celular no descarga la foto de «Entrar» que va oculta (hasta 237 KB en Payasos).
- **Verificado:** tsc, build y 2 pruebas; diez rutas y las cuatro pestañas de la cuenta (con datos simulados) en los tres eventos a 390 y 1366 px, y la cuenta también a 360 px, sin desborde ni errores de JavaScript. **Sin probar:** transferir y aceptar un boleto contra la API real.
## 27-12-2026 06:36–07:02 UTC (claude, nube y PC de Adam): panel y taquilla fd829cb1 aprobados y listos en la PC; ronda siguiente en main SIN subir
- Adam (06:36 UTC): «Sí, sube panel y taquilla.» Imágenes de la corrida 52069682919 (fd829cb1) verificadas en `C:\dev\temporal\imagenes-fd829cb1`; copia de lo que está en vivo en `C:\dev\datos\respaldos-servidor\imagenes-87e9d30e`. Se suben al terminar la tienda. Al subir se quitan las copias viejas de panel (cdc190f0452d) y taquilla (11e6c0ea5b3c).
- Adam (06:36 UTC): «Y continúa mejorando después». Lo que sigue NO va en esa subida:
- **API (dinero):** el reporte del evento, Contabilidad y el reporte de ventas contaban las cortesías como dinero por pagar al cliente. Corregido (`paidTickets`), con 2 pruebas nuevas; 28/28 del módulo.
- **Panel:** rehechas Dispositivos y Zonas de acceso; Ventas con la misma franja de indicadores; «Taquilla» y «Comp · house» ya se leen «Venta en mostrador» y «Cortesía»; una caja sin uso en un día ya no sale «Lista» en verde; fuera los «0.0% vs. periodo anterior».
- **Taquilla:** Buscar muestra las últimas ventas y se abren con un toque.
- **Verificado:** tipos, pruebas y compilación de panel y taquilla; capturas en computadora, celular y oscuro. **Sin ver con datos:** Zonas de acceso.
- **Liquidaciones = Contabilidad** (Adam, 06:52 UTC, tarjeta «Igual que Contabilidad»): lo del cliente sale del precio del boleto, sin nuestro cargo, menos la comisión guardada (`common/client-money.ts`, 3 pruebas). Antes salía del total con cargo y restaba dos veces los reembolsos. Con los datos de prueba las dos dan $5,770. Liquidaciones queda más limpia; canales en español.
- **Errores y direcciones que no existen:** panel y taquilla mostraban la página en inglés de Next, sin menú. Ahora avisan en español, con su menú y con salida; la taquilla recuerda revisar si la venta quedó antes de volver a cobrar.
- **Hallazgo sin corregir:** una compra con reembolso parcial (`PARTIALLY_REFUNDED`) no suma en Contabilidad ni en Liquidaciones, así que lo que quedó pagado no aparece como debido al cliente.

## 27-12-2026 05:08–06:05 UTC (claude, nube): otra ronda de las apps (a258e489, 8a92a12f), público 1.5.2 y equipo 1.3.2 en camino
- Adam (05:08 UTC): «Continúa mejorando».
- **Boletos:** la ficha dice cuándo abre la venta, los eventos sin foto llevan su inicial y Comprar abre con foto, fecha y lugar.
- **Equipo:** módulos del evento por grupo, orden como recibo, una liquidación o zona por renglón, folio corto, «Venta el 15 ene».
- La foto chica de la lista se ve mientras carga la grande (las dos apps).
- **Verificado:** pruebas y compilación de Android; capturas de Android en teléfono y tableta. **Sin ver:** capturas de iPhone (Mac en fila).
- **Medido en el emulador:** arranque igual o algo mejor; abrir un evento NO mejoró (público 48–53 → 57–85 ms por cuadro, equipo 200 → 200–250 ms, pocos cuadros). Falta medir en un teléfono real.
- Equipo 1.3.1 sí llegó a TestFlight. Subidas pedidas: TestFlight 52066238983 (público) y 52066242492 (equipo); Play interna 52066244379 y 52066249164. Resultado pendiente.

## 27-12-2026 05:08–05:36 UTC (claude, nube): otra ronda de panel y taquilla, en main (6f029dd1) SIN subir
- Adam (05:08 UTC): «Continúa mejorando». No nombró subida: falta su visto bueno por escrito.
- **Panel:** rehechas ficha del cliente, resumen/mensajes/configuración/fechas del evento, nuevo cliente, compra, escáner, Aforo, Acceso en vivo y mapa del recinto: secciones con línea en vez de cajas, mismos botones y pestañas, foto o iniciales con color (`packages/ui` EventThumb). `/tenants`, `/themes`, `/domains` y `/billing` repetían otras pantallas y no estaban en el menú: ahora redirigen a Clientes y Contabilidad.
- La ficha del cliente decía «A la venta» en eventos que abren después; ya dice «Venta abre 15 ene».
- Auditoría: abrir Liquidaciones salía como «Generó una liquidación»; solo la consultaba. Corregido el texto.
- **Taquilla, probada con datos de prueba en un evento de 270 asientos:** tarjeta, efectivo y cortesía cobraron bien. Corregido: el cobro decía «General» con asientos VIP (el total sí era correcto) y ahora lista zona y asientos; el error de PIN se borraba solo; cerrar la pestaña dejaba el asiento apartado 5 minutos; en celular el primer toque acerca el mapa.
- **Verificado:** tipos de panel, taquilla y tienda; pruebas 6/6 y 7/7; compilan panel y taquilla; capturas en computadora, celular y oscuro. **Sin probar:** terminal bancaria e impresora reales.
- Sin cambios de API ni migraciones. Capturas en `panel-ronda-nueva/` de los archivos del proyecto.
- **Pendiente:** visto bueno para subir panel y taquilla; antes, liberar espacio (8.8 GB; Nexara falla bajo unos 8.03).

## 27-12-2026 05:13 UTC (claude-code, nube): la compra completa (boletos, pago y orden) rehecha en main SIN subir
- Adam (05:08 UTC): «Continúa mejorando». Se recorrió por primera vez la compra hasta el QR, con API simulada, en los tres eventos.
- Pago: en el teléfono el formulario sube (resumen compacto, título en un renglón), sin menú que distraiga, y «Cambiar» suelta los boletos y regresa a elegir en un paso (antes pasaba por el carrito). Orden: pases a la izquierda y compra y ayuda al lado en computadora; fuera migas y fichas repetidas. Pasos de la compra con nombre siempre visible.
- Horas como en los carteles («3 p. m.», `lib/format.ts`), títulos con la letra del evento en todas las pantallas, verdes y ayudas legibles sobre fondo oscuro, «¿Buscas otro evento?» después de los boletos, pie de la Feria sin renglones partidos.
- Revisado: tsc, build y 2 pruebas; 360, 390, 820, 1024 y 1366 px sin desborde ni errores de JavaScript; «Cambiar» libera cada apartado. **No probado:** cobro real con CentumPay ni capataz.
- Espacio del servidor (03:48 UTC): 9.41 GB libres (límite de Nexara 8.03). La tienda cabe si primero se quita `antes-9910006e` (3927de433339, tres etiquetas; copia verificada en la PC): punto más bajo unos 9.4 GB.

## 27-12-2026 03:43–03:46 UTC (claude, nube y PC de Adam): API, panel y taquilla 87e9d30e EN PRODUCCIÓN (diseño nuevo)
- Adam (02:50 UTC): «Si», a «Escribe aquí «sí, súbelo» y lo pongo en vivo». Corrida 52046616161. La tienda no se tocó.
- **En vivo:** API `b290cce77465` (03:43), panel `5b83cbbfa93f` (03:45), taquilla `e4c26c3cf21d` (03:46). Sanos, sin 5xx, Nexara sana, venta cerrada hasta el 15 de enero.
- **Regreso:** `antes-87e9d30e` (aaba1ca: API `56e6f49bef83`, panel `cdc190f0452d`, taquilla `11e6c0ea5b3c`), única copia por parte. Copia en `C:\dev\datos\respaldos-servidor\imagenes-aaba1ca`.
- **8.8 GB libres.** Nexara falla bajo unos 8.03 y la tienda cargada ocupa 1.6 a 1.9 GB: hay que liberar antes de subirla.
- El primer `docker load` por ssh se trabó 40 min; sirvió subir el archivo con scp y cargarlo en el servidor (temporales borrados).
- **Sin revisar en vivo:** pantallas con sesión del panel y la taquilla.

## 27-12-2026 02:40–03:50 UTC (claude, nube): apps, fotos en el equipo; público 1.5.1 en TestFlight y Play de prueba, equipo 1.3.1 en Play
- Adam (02:40 UTC, con captura de su iPhone): «No se ven las fotos en la app».
- **Causa:** `GET /mobile/bootstrap` solo daba el cartel propio del evento; la Feria y «Prueba de pago» usan la foto de la página de su cliente (`heredarArte`), que solo aplicaba la cartelera pública. Las capturas no lo mostraban porque la API de prueba sí mandaba foto; ya imita a producción.
- **Corregido en las apps** (04e5bac4, 82993cd5): completan foto y venta con `marketplace/events`; sin foto queda la inicial sobre un color propio del evento; «Venta el 15 ene» en vez de «A la venta»; órdenes con nombre del evento y folio de 8 caracteres; las pestañas de la barra ya no llevan flecha e Inicio dice «Mis eventos».
- **API, en main SIN desplegar:** `/mobile/bootstrap` hereda la foto y agrega `sale` y `salesStartAt` (sin migraciones); y el límite de escaneos por wifi 60 → 600. Las apps funcionan sin esperar esa subida.
- **Velocidad** (`mobile-rendimiento.yml`, versión como la publicada, por turnos en la misma máquina, 30d2742 contra 82993cd5; emulador, solo comparación): arranque público 1676–2111 → 1603–1673 ms, equipo 2282–3033 → 2104–2181 ms; sin caídas. Abrir un evento quedó más pesado: cuadro mediano equipo 69–77 → 200 ms, público 53–73 → 101–109 ms.
- Corridas: TestFlight público 52049722621, Play público 52049726628, Play equipo 52049728371 (verdes); TestFlight equipo 52049724562 en fila al escribir esto.
- **Pendiente:** aligerar la apertura del evento; confirmar TestFlight del equipo y sus capturas de iPhone; revisión de Adam.

## 27-12-2026 03:22 UTC (claude-code, nube): tienda, lo que restó el capataz corregido en main SIN subir
- Medición en vivo del 26-12: Feria 4.5, Payasos 2.8, Noche 1.6. Los dos bloqueos eran lecturas de caja o de fondo: a la vista no había encime ni mal contraste; el del título de Noche se separó de todos modos.
- Corregido: un solo botón lleno por pantalla (el «Boletos» del menú va con borde), letra de lectura a 16 px en todas las rutas, títulos interiores de 34 a 44 px como `/boletos`, segundo renglón del título de Noche más grande, nombre de Payasos sin renglón suelto en monitores, cuatro pasos y tres zonas sin tarjeta huérfana en tableta, orilla en las fotos sobre fondo oscuro, respuesta al tocar en enlaces y tarjetas, botón visible con el teléfono acostado, fotos de la Feria más nítidas (`sizes`), nombre accesible del logo y un solo `<header>` en `/boletos`.
- Revisado en local: tsc, build y 2 pruebas; tres eventos de 360 a 2560 px sin desborde ni errores. **Sin volver a medir con el capataz** y sin subir.
- La subida de 04e5bac4 (página de boletos) sigue esperando un mensaje escrito de Adam que nombre la tienda: la PC no acepta el toque de una tarjeta.

## 27-12-2026 02:22–02:55 UTC (claude, nube): panel y taquilla con el diseño aprobado en todas las pantallas; SIN desplegar
- Adam (27-12 01:41 UTC): «no me convence que no se ven tan profesionales como deberían». Se le enseñó la propuesta de Inicio, Eventos y Taquilla; respondió «Sí, aplícalo a todo» (tarjeta, 02:22) y «Continúa mejorando todo se que se puede más». La tarjeta dice que se le enseña antes de subirlo.
- **Sistema:** lienzo blanco, menú claro, íconos en mosaico plano de color (se quitaron los 3D del panel y la taquilla), secciones con líneas en vez de cajas, esquinas de 8 y 10 px, un azul para datos y elección, acción principal negra en el panel y azul en la taquilla. Radios de `packages/ui` por variable (`--bl-radius-*`): la tienda conserva los suyos.
- **Panel:** Inicio con cifras, gráfica contra el periodo anterior (`SalesTrend`) y tareas; Eventos con resumen a un lado (`EventPreview`); Clientes en lista; promotor con el mismo encabezado de evento; Equipo, Fechas y precios y Reportes sin cajas.
- **Taquilla en una pantalla:** barra fija (`TopBar`), eventos a la izquierda (`EventRail`) y cobro a la derecha (`Mostrador`). Con turno abierto entra directo a cobrar. Teclas nuevas: 1 a 9 en Venta ponen la cantidad; F1, F3, F4 y F12 sirven en todas. Al cobrar dice cuánto cambio dar. Mientras se cobra no se puede cambiar de evento.
- **Falla corregida en la API:** el reporte de ventas agrupaba por día UTC y lo vendido después de las 6 p.m. salía al día siguiente (Inicio y Reportes).
- **Falla encontrada, sin tocar:** la cuenta de plataforma ve en la taquilla eventos de todos los clientes, pero el cobro solo acepta los del cliente de la terminal (`requireEvent` con la organización de la terminal); da «No encontramos ese evento».
- Pruebas: API 633, taquilla 7, panel 6; compilan panel y taquilla. Venta en efectivo completa en local con cambio. Mapa de asientos visto con datos simulados; tarjeta y cortesía no se cobraron de verdad.
- **Pendiente:** que Adam lo vea y diga sí; subir API, panel y taquilla. Capturas en `/mnt/project-files/panel-nuevo/`.

## 27-12-2026 02:40 UTC (claude-code, nube): `/boletos` igualada a la portada, en main (967fa2d) SIN subir
- Mismo menú que la portada (con «Mis boletos»), la rueda de la Feria en su menú, botón «Comprar» con los colores del evento y precios a todo el ancho cuando la venta aún no abre. `SiteHeader.tsx`, `boletos/page.tsx`, `FeriaRueda.tsx` (la rueda salió de `FeriaArt.tsx`), `auto-brand-css.ts`. El menú ya recibe el evento desde el servidor (antes la Feria cambiaba de marca al cargar).
- Revisado en local: tsc y build limpios, 2 pruebas en verde, `/boletos` y `/recuperar` de los tres eventos de 360 a 2560 px sin desborde ni errores; con venta simulada, Payasos y Noche llegan a «Continuar · 1 boleto». Sin capataz ni pago.
- **Pendiente:** el sí de Adam para subir solo la tienda. Imágenes en `/mnt/project-files/tienda-peak/boletos-*.jpg`.

## 27-12-2026 02:40 UTC (claude-code, nube y PC de Adam): tienda 9910006e EN PRODUCCIÓN (tres detalles visuales)
- Adam (01:41 UTC): «Sí, sube los 3 detalles visuales…». Solo la tienda; API, panel y taquilla siguen en aaba1ca. Venta cerrada, sin cobros de prueba.
- **En vivo:** `b289b3e5b945` (02:33 UTC), corrida 52039554369. **Regreso:** `antes-9910006e` (`3927de433339`, aaba1ca), la única de la tienda. Se quitó `antes-aaba1ca` (8819322); copia comprobada en `C:\dev\datos\respaldos-servidor\imagenes-antes-aaba1ca`.
- 12.04 GB libres. A las 02:21 había otra carga en el servidor (Black Ticket `40d5eee0`): se esperó y no se tocó. Nexara sana.
- Revisado: portada y `/boletos` de Feria, Payasos y Noche a 390 y 1366, 12 vistas sin fallas. Capturas en `C:\dev\temporal\ebt-revision-9910006e`. Sin capataz.
- **Pendiente en `/boletos`:** igualar el menú al de la portada (enlaces, «Mis boletos», rueda de la Feria) y llenar mejor el ancho en computadora.

## 26-12-2026 20:40 a 27-12 01:05 UTC (claude, nube): apps móviles rediseñadas y con menos pasos (público y equipo, iPhone y Android)
- Adam (26-12 20:39 UTC): «Todo está aún muy feo y poco ineficiente, entonces trata de llevarlo a su peak.» Guía `.ai/drafts/apps-peak-diseno.md`; maqueta 10 en `.ai/maquetas/`. Hecho con cuatro capataces.
- **Diseño:** fondo blanco, líneas en vez de tarjetas con sombra, foto a sangre, un color de acción por pantalla, íconos 3D solo en categorías y lanzadores, barra con pastilla de cromo.
- **Público:** los boletos se eligen en el evento y admisión general pasa directo a Pagar; lugares numerados en una pantalla con los mejores juntos ya elegidos; precio con cargos por `calculate-cart`; QR a la vista en Mis boletos; imágenes al tamaño de su caja; sin esperas fijas.
- **Equipo:** escáner a pantalla completa que no deja de leer (`ScanGate` en Android, regla pura en iPhone, con pruebas); taquilla en una pantalla; menú y resumen del evento juntos.
- **Fallas viejas corregidas:** en iPhone cada reintento de cobro llevaba `clientSaleId` nuevo (riesgo de doble cobro). Los apartados previos de taquilla siempre daban 400 por falta de `terminalId` y `sessionId`; se quitó esa llamada en las dos apps porque el cobro ya aparta en el servidor.
- Commits: 549f820, ccf9ca2, 52d34c7 (público Android); bc66cb0, fedf80b, 6e87553 (público iPhone); d1d7256, d240dd1, 6f7f2e1 (equipo Android); 67e675a, b8cdfd0, 198a439, e12a54b (equipo iPhone); a78f06a (letras de fila y capturas del rechazo). Corridas en verde hasta 6e87553.
- **Publicado en prueba interna (27-12 02:20 UTC):** público 1.5.0 y equipo 1.3.0, en TestFlight y Play, con los envíos de GitHub en verde. Sin cambios de API ni despliegue al servidor.
- 6d57cbb: el veredicto de la puerta en Android lleva palomita o tache además del color. Entró en equipo 1.3.0 de Play; el módulo de puerta dentro de la app del público lo recibe en la siguiente versión. Al cerrar, las corridas de iPhone de ese commit seguían en fila (no cambia código de iPhone).
- **Pendiente:** probar en teléfonos reales (lectura, linterna, sonido, fluidez y una compra completa); nada de la velocidad se midió. El límite de escaneo es de 60 por minuto por IP (`THROTTLE_SCAN_LIMIT_PER_MIN`): varias puertas en el mismo wifi pueden toparlo; subirlo antes de un evento.

## 26-12-2026 22:15 UTC (claude-code, nube y PC de Adam): tienda aaba1ca revisada en vivo; tres detalles corregidos SIN subir
- Adam eligió en la tarjeta «Sí, sube y quita las de regreso» (21:10 UTC). La subió el hilo del panel (entrada de las 21:53).
- En vivo a 390 y 1366: Feria (/, /boletos, /recuperar), Payasos y Noche (/, /evento, /como-llegar, /preguntas, /boletos). 200, sin fotos rotas, desborde ni errores. Portada de la Feria: 1.0 s, CLS 0. Capturas en `C:\dev\temporal\ebt-revision-aaba1ca`.
- Corregido en 48662d3, solo tienda: el menú fijo tapaba «Elige tu boleto» al tocar «Ver precios» en computadora; `/boletos` de Payasos lleva el menú vino y el encabezado crema de su portada; el logotipo ya no llena el alto del menú.
- **Pendientes:** subir 48662d3 con el sí de Adam (puede ir con el siguiente cambio), fotos y rearmado de Payasos y Noche con la IA, capataz.

## 26-12-2026 21:53–22:00 UTC (claude-code, nube + PC de Adam): tienda aaba1ca EN PRODUCCIÓN; las cuatro partes en el mismo commit
- Adam (21:53 UTC): «Si quita API copia y su imagen y sube la tienda».
- **En vivo:** tienda `3927de433339` (21:56). Con API `56e6f49bef83`, panel `cdc190f0452d` y taquilla `11e6c0ea5b3c`, todo es aaba1ca. Sanos, sin 5xx, Nexara sana, venta cerrada. 200 en feriapuebla, /boletos, pruebapayasos, prueba-noche, experiencebt.com.mx, panel y taquilla.
- **Quitado:** contenedor `ebt-api-copia` e imagen `experiencebt-api:6bd3bd6`. Se revisó que ningún dominio ni servicio lo usaba y que su único montaje era una carpeta temporal en memoria; **no se corrió `docker diff`**, así que no consta si tenía archivos propios. `ebt-copia-db`, `ebt-copia-redis` y los volúmenes siguen ahí.
- **Regreso:** `antes-aaba1ca`, una sola copia por parte. 9.4 GB libres.

## 26-12-2026 21:43–21:55 UTC (claude-code, nube + PC de Adam): API, panel y taquilla aaba1ca EN PRODUCCIÓN; la tienda no cupo
- Adam (21:43 UTC): «Sí, por favor. Igual ya limpié Docker por si ocupas espacio.»
- **En vivo:** API `56e6f49bef83` (21:47), panel `cdc190f0452d` (21:49), taquilla `11e6c0ea5b3c` (21:50). Tienda sin cambio: `ad726cf13e5f` (8819322). Sanos, sin 5xx, Nexara sana, «avisos registrados» a los 15 s, venta cerrada.
- **Volver atrás:** etiqueta `antes-aaba1ca` en las cuatro (única copia por parte) y `remote-recreate.sh`. Si regresa la API, regresa también el panel.
- **Quitado del servidor:** `antes-8819322` de API, panel y tienda (dos etiquetas cada una). Copia comprobada en `C:\dev\datos\respaldos-servidor\imagenes-antes-8819322`.
- **Tienda aaba1ca detenida:** cargada ocupa 1.6 a 1.9 GB y dejaría unos 8.0 GB de los 9.9 libres; Nexara falla bajo unos 8.03. Falta liberar 1 GB: se le pidió a Adam quitar `ebt-api-copia` y su imagen `experiencebt-api:6bd3bd6` (copia de prueba, pendiente de su respuesta desde el 24-12).
- La dirección de Payasos es `pruebapayasos.experiencebt.com.mx`; `payasos.` no existe en el DNS.

## 26-12-2026 21:40 UTC (claude-code, nube): regla de copias en el servidor y subida aaba1ca en espera
- **Regla de Adam (21:37 UTC):** «Igual asegúrate que cada que hagas una copia en el server elimine la anterior para no hacer espacio a lo menso.» Queda una sola copia de regreso por parte; sustituye al máximo de 2 del 13-12. Pasos en `docs/DEPLOY-ITERATE.md`.
- **Subida aaba1ca (API, panel, taquilla, tienda; corrida 52008608555, caduca el 27-12 a las 21:07 UTC):** producción sin cambios. Adam la aprobó en dos tarjetas (21:10 UTC), pero la sesión de su PC pide su sí escrito en el hilo.
- Listo: `antes-8819322` de API, panel y tienda copiadas y comprobadas en `C:\dev\datos\respaldos-servidor\imagenes-antes-8819322`; lo que corre quedó como `antes-aaba1ca`; las cuatro imágenes nuevas están en la PC con su sha256 bien. 8.5 GB libres.

## 26-12-2026 21:05 UTC (claude-code, nube): panel y taquilla rehechos en diseño y pasos; EN MAIN, SIN DESPLEGAR
- Adam (26-12 20:39 UTC): «Todo está aún muy feo y poco ineficiente, entonces trata de llevarlo a su peak.»
- **Panel, base:** oscuro en grafito con superficies que se distinguen, claro con botón principal negro, esquinas de 14 px, sin degradados en cifras ni textos en mayúsculas, dato en azul (`--ebt-data`). Todo en `apps/admin/app/globals.scss`.
- **Inicio (ExperienceBT):** cobrado de hoy y del periodo, margen, por liquidar, gráfica por día, «Por resolver», próximos eventos con su venta y últimas compras.
- **Eventos:** lista con vendido, cobrado y atajos a Ventas y Precios; «Carteles» sigue como segunda vista. **Ficha:** encabezado de un renglón con «Copiar enlace» y «Ver página» en lugar de la portada de 300 px.
- **Ventas:** entra al menú de ExperienceBT; una sola tabla (`OrdersTable`) para todas las compras y para las del evento. La del evento ya busca en el servidor (antes solo en las 200 más recientes). Se quitaron las donas.
- **Arreglos:** la comisión del evento mostraba la tasa del contrato y no la real; hora de México en Contabilidad; los errores técnicos en inglés ya no llegan a pantalla.
- **Taquilla:** misma letra y colores que el panel; vender desde el inicio con un toque o las teclas 1 a 5; el turno se abre ahí mismo (antes había que cerrar sesión); si la venta no ha abierto, la lista dice cuándo; después de «Exacto», Enter ya cobra.
- **API, aditivo y sin migración:** la lista de eventos del panel trae `sold` (`apps/api/src/modules/admin/admin.service.ts`). `packages/ui`: KpiCard, FilterBar y SearchInput, solo estilos.
- Pruebas: API admin y taquilla-pos 33 bien, pruebas de panel y taquilla bien, compilación de ambas bien, venta completa en efectivo en local. Sin capataz.
- **Pendiente:** subir API, panel y taquilla con el sí de Adam (API primero). Producción ya está en 8819322 (taquilla en ab24e766), regreso `antes-8819322`, 9.09 GB libres.

## 26-12-2026 20:45–21:05 UTC (claude-code, PC de Adam): API, panel y tienda 8819322 EN PRODUCCIÓN
- Adam: tarjeta «Sí, sube y quita las de regreso» (20:33 UTC) y «súbelo y continúa, por favor» (20:38 UTC). Excepción al 10, sin migraciones, sin abrir ventas. Taquilla, Traefik y DNS sin tocar.
- **En vivo:** API `ba1fdccaa276` (20:51), panel `2534397f41c3` (20:57), tienda `ad726cf13e5f` (20:58); taquilla sigue en `44e375fd4889` (ab24e766). Sanos, sin reinicios.
- **Volver atrás:** `docker tag experiencebt-<api|admin|feria-web>:antes-8819322 experiencebt-<...>:latest` y `bash scripts/remote-recreate.sh <api|manager|web>` en `/opt/experiencebt`. Si regresa la API, regresa también el panel. La taquilla no tiene versión anterior en el servidor.
- **Versiones de antes (0fdd6f52; taquilla 55d4a817):** ya no están en el servidor. Única copia, comprobada (sha256 de cada capa e índice igual al del servidor), en `C:\dev\datos\respaldos-servidor\imagenes-antes-ab24e766` con `VERIFICACION.txt`. Para usarlas: `docker load` por SSH.
- **Disco:** 8.38 GB libres antes, 12.40 al quitar las de regreso, **9.09 al final**. Nexara falla bajo unos 8.03. Cada versión tiene dos etiquetas (`antes-…` y la del commit): hay que quitar las dos o no se libera nada.
- **Pagos:** 20 s después de arrancar salió «CentumPay del servidor: avisos registrados en https://admin.experiencebt.com.mx». No se probó un cobro.
- Revisado en vivo a 390 y 1366 px: portada y `/boletos` de Feria, Payasos y Noche. 200, sin fotos rotas, sin desborde ni errores de JavaScript, venta cerrada. Capturas en `C:\dev\temporal\ebt-revision-8819322`. No se midió con el capataz.
- Visto y sin corregir: `/boletos` de la Feria enseña el nombre en texto y no el logotipo de su portada; en teléfono, su barra de abajo tapa el precio (d4e0571 ya quita el aviso, sin subir).
- La carpeta `C:\dev\apps\EXPERIENCEBT-app` está más de 744 commits atrás, con 68 archivos sin commitear; no se tocó. Esta entrada salió de un clon limpio.

## 26-12-2026 21:00 UTC (claude-code, nube): tienda rehecha de fondo, Payasos, Noche y Feria (SIN subir)
- Adam (20:39 UTC): «Todo está aún muy feo y poco ineficiente, entonces trata de llevarlo a su peak». Reparto: este hilo la tienda; otros dos hilos, panel/taquilla y apps.
- adf9d75: portada y rutas de los eventos armados (`apps/web/components/auto/{Portada,Rutas}`). Un solo fondo, fotos completas, boletos justo después de la portada, el botón cabe en la primera pantalla. Antes de abrir la venta los botones dicen «Ver precios» y `/boletos` enseña los precios. La compra usa el mismo fondo oscuro de la portada.
- d4e0571: portada de la Feria (`apps/web/components/feria`) con foto real en vez de la rueda dibujada; sin cuenta regresiva ni las 18 fechas vacías (la cartelera sale sola al llenar `FERIA_2027_TEATRO`). Con un solo boleto ya viene puesto en 1 y se va el aviso que tapaba el precio en teléfono.
- El título de la Feria pasa de 34/44 px (escala del 20-12) a 52 en teléfono y hasta 104 en computadora.
- Comprobado en local con datos públicos de producción: tipos, build, 2 pruebas de la tienda, 360 a 2560 px sin desborde. Feria con venta abierta simulada: portada, boletos con 1 puesto y botón «Continuar»; no se hizo el pago. Sin medir con el capataz (pide Docker) y sin probar un evento con mapa ni Payasos/Noche con venta abierta.
- **Pendientes:** el sí de Adam para subir esta tienda (va después de 8819322, con imagen nueva desde main); que las portadas con mapa se revisen antes. La subida de 8819322, que Adam aprobó a las 20:33 y 20:38 UTC, corre en su PC; su resultado va en otra entrada.

## 2026-12-26 (05:45 UTC) — Páginas de evento: la cabecera de las rutas ya no abre con una foto sin describir

- La tienda ab24e766 está en vivo; Payasos y Noche de Rock revisadas en Chrome (portada, /evento, /como-llegar, /preguntas).
- Falla: /evento de Noche abría con mariachis y /como-llegar con un puesto de tacos. `fotosDeRuta` ponía de cabecera las fotos del cliente que la página no usó, y de esas no hay descripción.
- Arreglo general en `apps/web/components/auto/Rutas.tsx`: abre una foto descrita del cliente que no sea comida, boletos ni filas; si no alcanzan, el banco del tema; solo sin banco, una sin describir. Las sin describir quedan para la galería.
- Tipos, eslint, build y capturas a 1367 px bien. SIN desplegar ni medir con el capataz: va en la siguiente subida de la tienda, con el sí de Adam.
- Fotos grandes: Adam eligió las que no tienen caras claras y luego dijo «Tu elige todo porfa». Las de PxHere piden captcha para bajar el original, así que se cambiaron por CC0 de Wikimedia Commons con autor: rock (Daniel Robert; Yvette de Wit, dos) y circo (Fabiocrotti67, carpa de noche; Syced, pista). Se descartó «Spectacle clown à IFC» porque se reconocen los artistas.
- Panel: las fotos de la página se guardan hasta 3840 px (antes 1920), sin los datos del archivo original (traían GPS), y caben 12 por cliente (antes 8).
- API: al publicar se guardan las fotos de ese momento; subir o quitar una ya no cambia la página en vivo, y al quitar una el borrador y las versiones siguen a su foto. Sin migraciones. API y panel suben juntos.
- Después de subir: poner las 5 fotos desde el panel, rearmar las dos páginas con la IA y publicarlas con el sí de Adam.


## 26-12-2026 08:10 UTC (claude-code, nube): ENTREGA, subida 8819322 lista y EN PAUSA (producción sin cambios)
- Adam (08:05 UTC) pidió la entrega para su otra cuenta. La subida **no se hizo**: falta su sí escrito, que nombre subir a producción y quitar del servidor las versiones de regreso. «Como has despliega» (08:03) no bastó.
- **En vivo:** API `c4051819489d`, panel `3e3a4c9af5ae`, taquilla `44e375fd4889`, tienda `77b14c00a36d` (todo ab24e766). Regreso en el servidor: etiqueta `antes-ab24e766` (API, panel y tienda 0fdd6f52; taquilla 55d4a817, `0620ea0af16a`).
- **Por subir, ya en main y sin migraciones (API, panel y tienda; la taquilla no cambia):**
  - 5dac717: aviso de pagos de CentumPay (`apps/api/src/modules/payment/payment-gateway.service.ts`). Necesario antes de vender.
  - 7a2d8ca y 26206c9: páginas de evento y fotos de hasta 3840 px (`apps/web/components/auto`, `apps/admin/components/{ai-studio,storefront}`, `apps/api/src/modules/{ai-studio/page,tenant}`). API y panel suben juntos.
  - 8819322: logotipo y menú en toda la compra, precio final al elegir asiento (`apps/web/components/{SiteLogo,SiteBrand,SiteHeader,SeatMapViewer}.tsx`, `apps/web/app/{boletos,events/[slug]}`).
- Pruebas: API 633 bien, panel 7 bien, compra completa en local. Capataz local: Payasos 7.0, Noche 5.8 (excepción al 10).
- **Imágenes:** corrida 51903997660 de `imagenes-servidor.yml`; caduca el 27-12 a las 05:40 UTC. Después, volver a correr el workflow desde main (4 minutos).
- **Pasos:** 1) el sí de Adam; 2) copiar a la PC las imágenes de regreso y comprobarlas; 3) quitarlas del servidor sin `-f` (8.63 GB libres; Nexara falla bajo unos 8.03); 4) etiquetar lo vivo `antes-8819322`; 5) `docker load` por SSH y `remote-recreate.sh` en orden api, manager, web, con salud y dominio en cada uno; 6) ver en el registro de la API «avisos registrados» unos 20 s después de arrancar; 7) revisar /boletos y portadas a 390 y 1366; 8) poner las cinco fotos desde el panel, rearmar Payasos y Noche con la IA, publicar y medir.
- **Falta decidir o hacer después:** abrir la venta de Payasos y Noche (lo decide Adam), capataz de las pantallas nuevas (Docker de la PC lo cerró Adam: pedir permiso), Inicio del panel en teléfono (tarjetas largas) y revisar el formulario «Nuevo cliente».

## 26-12-2026 03:20–05:35 UTC (claude-code, nube): apps, «Todos los clientes» y venta sin salir de la app (PUBLICADO en prueba interna)
- Adam (26-12 03:19 UTC): en su iPhone, Reportes con «Todos» decía «organizationId es requerido…». Causa: metrics, payouts y el detalle o reembolso de una orden exigen cliente al superadministrador. Las apps ahora preguntan por cada cliente y suman (sin cambio de API). También fallaba en iPhone al abrir o reembolsar una orden dentro de un evento.
- Nuevo en Android, iPhone y iPad: precios (normal y en efectivo), reglas de compra, fechas de venta, reparto por canal, ventas a Excel, página pública dentro de la app, órdenes con búsqueda y filtro, cobro de taquilla en una pantalla.
- `capturas/api-falsa.mjs` ya responde 400 sin cliente, como producción, y escribe «SIN CLIENTE» en el registro: revisarlo en cada corrida.
- Publicado desde 30d2742 a TestFlight y Play interno: público 1.4.0 y EBT Equipo 1.2.0. Visto en capturas; sin probar en aparatos reales.

## 26-12-2026 05:30–06:10 UTC (claude-code, nube): logotipo y menú en toda la compra, precio final en elegir asiento (SIN subir)
- Adam (05:28 UTC): «Tu elige todo porfa»: el diseño lo elige Claude; subir y borrar sigue pidiendo su sí escrito en el hilo.
- `/boletos` lleva logotipo y menú arriba en vez de «Volver al inicio». Carrito, pago, orden y cuenta usan el mismo logotipo de la portada (`SiteLogo.tsx`), no solo el nombre. En el menú, la página actual salía blanca sobre blanco: corregido.
- **Elegir asiento (`/events/<evento>`):** los precios eran los base y el cargo aparecía hasta el pago; ahora son finales desde el inicio, iguales a `/boletos` y al cobro, con centavos. Probado con cargo de $25 más 10 %: $1,210.20 en la zona, la barra y el pago.
- Lo elegido y el botón de comprar salían tres y dos veces; quedan una sola. Tope de boletos del evento también en el mapa.
- Solo tienda, sin migración.

## 26-12-2026 05:13–05:30 UTC (claude-code, nube y PC de Adam): API, panel, taquilla y tienda ab24e766 EN PRODUCCIÓN
- Adam: tarjeta «Subir todo junto» (03:53 UTC) y «Sube a producción y borra versión anterior va» (05:13 UTC). Excepción al 10, sin migraciones, sin abrir ventas.
- En vivo: API `c4051819489d` (05:15), panel `3e3a4c9af5ae` (05:18), taquilla `44e375fd4889` (05:19), tienda `77b14c00a36d` (05:23). Sanos, igual que Nexara. Boletos atorados: 0.
- **Volver atrás:** etiqueta `antes-ab24e766` en cada imagen y `remote-recreate.sh`. Si regresa la API, regresa también el panel.
- **Disco: 8.95 GB libres.** Nexara falla bajo unos 8.03: antes de otra subida hay que quitar las `antes-ab24e766`, con el sí de Adam.
- **CentumPay (5dac717, SIN subir):** la API registraba el aviso de pago antes de abrir su puerto; CentumPay probaba la dirección, nadie contestaba y el arranque tardaba más de un minuto. Ahora se registra 20 s después de arrancar, con tres reintentos. Al subirla, confirmar en el registro «avisos registrados» antes de vender.
- Revisado en vivo a 1366 y 390: portada, /evento, /como-llegar, /preguntas y /boletos de Payasos y Noche, y portada y /boletos de la Feria. Falta: /evento de Noche abre con una foto de mariachis.

## 26-12-2026 03:15–04:05 UTC (claude-code, nube): compra con mucha gente a la vez, asiento perdido y panel en teléfono (SIN subir)
- Adam (26-12 03:15 UTC): «Continúa subiendo de nivel todo porfa».
- **Compra simultánea (API, sin migración).** Con 30 personas pidiendo la misma zona a la vez solo entraban de 1 a 4; las demás veían «el asiento A-150 lo está apartando otra persona» sin haberlo elegido. Ahora «lo mejor disponible» busca otro lugar (hasta 8 intentos) y la entrada general salta los boletos que otra compra está tomando (`take-ga-ticket.ts`, SKIP LOCKED). Lo mismo al confirmar el pago y al soltar apartados: antes, si muchos vencían juntos, quedaban boletos apartados para siempre (165 en la prueba local). Medido en local: 150 apartados de 3 generales y 100 de 4 asientos, todos bien; 40 compras completas a la vez, 80 boletos vendidos.
- **Al subir:** revisar en producción, solo lectura, si hay boletos sin asiento en HELD sin apartado ACTIVE; esos no se liberan solos.
- **Asiento perdido:** si otra caja o la página se lleva un asiento elegido, se quita solo ese y se dice cuál (taquilla y tienda).
- **Elegir asiento (`/events/<evento>`):** página clara, botones de 44 px y sin palabras técnicas. Un asiento reembolsado o revendido se pintaba libre y al comprar fallaba; ya sale vendido.
- **Panel en teléfono:** Contabilidad con nombre y cobrado arriba y el apoyo a todo el ancho; en la ficha de cliente cada función va plegada; Inicio sin hueco en «Próximo evento».
- Pruebas: API 631 bien, panel 7 bien. Sin nota nueva del capataz (Docker de la PC sigue cerrado).

## 26-12-2026 (claude-code, nube): páginas con IA más cortas en teléfono, sin quitar contenido (SIN subir)
- Adam (26-12 03:15 UTC): «Continúa subiendo de nivel todo porfa». Solo plantilla general, nada por evento.
- Teléfono: letra y aire propios, zonas de boletos en un renglón con su botón, datos en una línea y fotos de 240 a 260 px. Con fichas iguales a las reales, a 390 px: Payasos de 8.9 a 7.7 pantallas y Noche de 9.9 a 8.1; a 360x640, de 12.1 a 10.3 y de 13.2 a 10.7.
- La barra de compra se esconde al llegar al cierre (repetía el mismo botón) y ya no deja un hueco antes del pie.
- Escritorio: el texto del bloque con foto va centrado y la franja del collage tiene más aire.
- Capataz local de 8da1579 (la misma medición de 0fdd6f52 da lo de producción): Payasos 5.0 y Noche 3.9, por preguntas pegadas y letra de 16 px en teléfono; /como-llegar y /preguntas suben a 7.6. Corregido en el commit siguiente: letra de 18 px, preguntas separadas, título sobre la foto en teléfono y tableta, galerías de cuatro fotos, mapa en /evento y /preguntas, foto entre listas, aire de 88 px y medidas en múltiplos de 4.
- Capataz local de b166860: Payasos 6.9 y Noche 5.8 (en vivo 6.5 y 5.7); rutas interiores de 8.2 a 9.1. Después se corrigió la franja junto a la foto de «Llega a…» entre 390 y 999 px, la portada con una a tres fotos del cliente completa su galería con el banco (y lo dice) y el nombre de la sede va sobre la foto de un lugar, no de caras.
- Adam (03:53 UTC) eligió «Subir todo junto»: lo sube el hilo «Llevar todo el sistema a 10».
- Medir otro commit (unos 15 min): `node C:\dev\temporal\ebt-medir-local\medir.mjs <commit>`.
- Pendiente: medir con el capataz junto con 90333fe y subir una sola vez, con un sí nuevo de Adam.

## 26-12-2026 01:33 UTC (claude-code, PC de Adam): 2.6 GB liberados en el servidor sin borrar datos
- Con el sí de Adam: reserva de ext4 en `/dev/sda1` de 4 % a 1 % (volver: `tune2fs -r 808307 /dev/sda1`) y caché de apt. De 8.29 a 10.91 GB libres (87 %). Nada se reinició.
- La imagen `go2rtc` 1.9.7 NO se quitó: la usa Acrobat.
- **Antes de la próxima subida** (3.3 GB) hay que quitar las `antes-0fdd6f52` con el sí de Adam; si no, NEXARA vuelve a marcar falla (límite de unos 8.03 GB). La versión en vivo queda como la de regreso.
- Se consultó ampliar: volumen de Hetzner de 50 GB por unos €3 al mes (precio de terceros, por confirmar). Cambiar de plan aplica precios nuevos.

## 26-12-2026 01:17 UTC (claude-code, PC de Adam): respaldos viejos pasados del servidor a la PC
- Con el sí de Adam (01:13 UTC): 8 respaldos previos a subidas de NEXARA y la copia de correo del 7-12 están en `C:\dev\datos\respaldos-servidor\20261226` (sha256 iguales) y ya no en el servidor. Es su única copia. Se quedó el de NEXARA del 25-12 23:20.
- Servidor: 8.29 GB libres (90 %). La salud de NEXARA volvió a 200, pero falla si baja de unos 8.03 GB. Subir API, panel y tienda ocupa unos 3 GB: **antes de otra subida hay que liberar más o ampliar el disco**.

## 26-12-2026 01:02 UTC (claude-code, PC de Adam): versiones viejas borradas del servidor
- **Adam** eligió «Borrar las versiones viejas». Solo había una sin uso: la tienda `441ca7098157` (`antes-78ce13bd`, `55d4a817`). De 94 % a 92 % (6.53 GB libres). `antes-1225` ya no existía; la API `6bd3bd6` la usa `ebt-api-copia`.
- Se conservan las tres `antes-0fdd6f52`. Nada se reinició; API, panel, tienda y taquilla sanos.
- La revisión de salud de NEXARA sigue en 503 hasta bajar de 90 % (faltan 1.5 GB). Se pidió a Adam permiso para pasar a su PC 8 respaldos viejos de la base de NEXARA y la copia de la base de correo del 7-12.

## 26-12-2026 00:20–00:55 UTC (claude-code, nube): apps a prueba interna con los módulos por puesto
- Play interno ARRIBA: público 1.3.0 y equipo 1.1.0 (a4c87e4). TestFlight ARRIBA con las mismas versiones (9ee548f, público a las 01:49 UTC): corridas 51870926394 y 51870928484. Se apoya en el «Publicar para probar» de Adam (25-12); las tiendas públicas NO están aprobadas.
- Recinto 3D en iPhone se quedaba «Armando el recinto»: se quitó el fondo opaco de la espera y ya abre en iPhone y iPad (capturas). El registro `recinto3d` queda en mobile-ios.yml.
- Vistos en captura en iPhone y iPad: módulos por puesto, altas con arte e IA, cuentas por cliente y evento. Falta probar en aparatos reales.

## 2026-12-26 · Páginas de evento, segunda vuelta de la medición en vivo
- Tienda 0fdd6f52 medida, 5 anchos: Payasos 6.5 (antes 6.1), Noche 5.7 (igual). Lo que topa la nota: pocas fotos en /como-llegar y /preguntas.
- En main, SIN desplegar ni medir: esas dos rutas cierran con galería; en tableta el recuadro de «Cómo llegar» ya no tapa la foto; un show de payasos no lleva fotos de trapecio del banco; «la explanada» baja completa de renglón.
- Sigue: portada larga en teléfono (Adam pidió más contenido), fotos de doble resolución, espacios a 1920.

## 26-12-2026 00:20–00:35 UTC (claude, nube): arte con IA probado con la IA real; tres arreglos SIN desplegar
- Probado en el panel en vivo (0fdd6f52) con la sesión de Adam, sin crear nada ni dejar borradores: cartel con logotipo, cartel en PDF y dos logos sin datos. De 4 a 7 s por lectura.
  Leyó bien nombre, fecha, horas, recinto, dirección, precios, correo y tipo de archivo; no inventó nada cuando el arte no traía datos. Los carteles eran inventados y limpios:
  falta uno real, con foto de fondo o tomado con el teléfono.
- Arreglos en main (solo API, mismo formato de respuesta, sin migración): si el cartel trae varias fechas lo avisa (antes llenaba la primera y callaba); si no trae datos lo dice;
  al dar de alta un cliente, el nombre en pantalla y el logotipo toman el de quien presenta y no el del evento.
- **Pendiente:** subir la API con el sí de Adam.

## 26-12-2026 00:10–00:16 UTC (claude-code, nube y PC de Adam): API, panel y tienda EN PRODUCCIÓN (0fdd6f52)
- **Adam** (00:02 UTC): «Va si continuar», a la tarjeta de subir panel y tienda como excepción al 10. Sin migración ni respaldos; taquilla, worker, corporate y `.env` sin tocar.
- En vivo: API 00:10 (`7c52ed6d203c`), panel 00:14 (`5efa559c5264`), tienda 00:14 (`0a197f0b7f4b`). Imágenes de la corrida 51868149774, sha256 comprobados.
- Incluye: Contabilidad por cliente y evento, arte adjunto con IA en altas, barra de abajo, logotipo automático y correcciones de las páginas de evento.
- **Volver atrás:** etiqueta `antes-0fdd6f52` en cada imagen y `remote-recreate.sh`. Si regresa la API, regresa también el panel: la Contabilidad nueva se cae con la API anterior.
- **Comprobado:** pruebas de API, panel y tienda en verde; salud y entradas en 200; contabilidad y arte sin sesión dan 401; Feria, Payasos y Noche en 200 a 1536 y 390, sin fotos rotas ni desborde.
- **Sin comprobar (piden sesión):** Contabilidad con datos reales, arte con la IA real, barra de abajo en teléfono. Capataz no corrido.
- **Avisos:** la API tardó hasta minuto y medio en atender porque espera a CentumPay, que volvió a agotar el tiempo al registrar el aviso de pago. Servidor al 94 % (5.14 GB libres): `app.nexara.com.mx/api/health` da 503 por pasar de 90 %, aunque NEXARA funciona. El logotipo automático se creó en Noche de Rock y en `prueba-ia` (a este, familiar, le tocó una púa de guitarra).

## 2026-12-25 · Medición en vivo de Payasos y Noche, y correcciones de la plantilla
- Payasos publicada con el sí de Adam (tienda 78ce13b). Capataz en vivo, 5 anchos: Payasos 6.1, Noche 5.7; por página 6.5 a 7.6. Parte de los avisos va contra la maqueta aprobada (títulos grandes).
- Corregido en main, SIN desplegar: botones en un renglón, «3 y 4 p. m.» sin partirse, una sola foto lleva el título encima (Noche tenía un bloque rojo vacío), «De qué se trata» toma foto del banco si sobra, «Cómo llegar» no repite la hora de llegada.
- Sigue: portadas largas en teléfono (Adam pidió más contenido, no se quitó nada), fotos de doble resolución, espacios a 1920.

## 25-12-2026 23:09–23:20 UTC (claude-code, PC de Adam): tienda 78ce13bd en producción

- Adam escogió «Subir y publicar Payasos» en la tarjeta (23:08 UTC). Solo se cambió `ebt-web`; API, panel, taquilla, worker, base y `.env` sin tocar, sin respaldos.
- En vivo 23:17 UTC: `25da7cb2e3de` (corrida 51862080060 de GitHub, sha256 comprobado). Regreso: `experiencebt-feria-web:antes-78ce13bd` (`441ca7098157`); **no borrarla**.
- **Comprobado:** contenedor sano, `/healthz` 200, 200 en Feria, Payasos y Noche (portada y `/boletos`), sin errores en el registro, sin fotos rotas ni desborde a 1536 y 390. Payasos y Noche dicen «Muy pronto a la venta». El «Ver boletos» que queda en Noche es del evento «Prueba de pago de $1».
- No se corrió el capataz antes de subir; la última nota de estas páginas está en la entrada de 13:10. Servidor: 8.2 GB libres (89 %).
- **Falta:** publicar Payasos desde el panel (lo hace el hilo del proyecto).

## 25-12-2026 22:45 UTC (claude-code, nube): apps con los módulos de cada puesto, altas con IA y barra sin «Más» de sobra; sin publicar
- **Adam** (22:09 a 22:19 UTC): el administrador veía «Mis boletos»; faltaban el arte con IA, las cuentas por evento y los recintos dentro de la app; «Más» repetía módulos que ya cabían abajo.
- App del público: una cuenta de trabajo abre sus módulos (el código de `apps/mobile-native`, compilado dentro). Con un solo evento entra directo a ellos. La sesión la renueva solo la app del público y la presta (`EquipoPuente`).
- Las dos apps: Recintos en 3D, Cuentas por cliente y evento, «Nuevo cliente» y «Nuevo evento» con hasta 4 imágenes o PDF que lee la IA (`ArteIa`, `AltaPiezas`, `PlatformNew*`). La IA solo llena lo vacío, dice qué llenó y se deshace; el cupo nunca lo pone.
- Barra de abajo: van los módulos que caben; «Más» solo existe si algo no cupo. La cuenta está en el círculo de arriba.
- **Sin probar:** aparatos reales y la IA real. **Orden para publicar:** API de main, luego las apps a prueba interna.

## 25-12-2026 22:15 UTC en adelante (claude, nube): arte adjunto con IA al crear cliente y evento; SIN desplegar
- **Adam** (22:11 UTC): al crear promotor o evento debe poder adjuntar archivos y que la IA genere el branding, en web, web móvil y app. Antes solo existía en el paso 2 de «Nuevo cliente»; en eventos no había nada.
- Panel: bloque «Empieza con su arte» al inicio de «Nuevo cliente», «Nuevo evento» y «Crear evento» del promotor. Hasta 4 archivos (imágenes, SVG o PDF). La IA llena
  lo que esté vacío, dice qué llenó y se puede deshacer; nunca pisa lo escrito. El arte del cliente pasa solo al evento. Piezas: `components/ai-studio/{ArteConIa,use-arte-ia,lib-pdf}`.
  El PDF se convierte en imagen en el navegador con pdf.js (`public/pdfjs`, 1.9 MB, solo se baja al adjuntar un PDF).
- API: `POST /ai-studio/arte/interpretar` (una sola llamada, no guarda nada) y `POST /ai-studio/arte/evento` (pone la imagen del evento). Código en `ai-studio/alta/`.
  Lectura con Haiku (`ART_AI_MODEL` la cambia); la marca usa el modelo de siempre. Sin migración.
- Probado: 131 pruebas de ai-studio, tipos y compilación del panel; recorrido en navegador con API simulada a 393, 820 y 1440, claro y oscuro, imagen, PDF y falla de la IA.
- **Sin probar:** lectura con la IA real, API y base reales, capataz y teléfono real.
- **Pendiente:** «súbelo» de Adam (API primero, luego panel). Las pantallas de alta dentro de la app del equipo las hace el hilo de las apps con estas rutas.

## 25-12-2026 22:35 UTC (claude-code, nube): Contabilidad por cliente y, dentro, por evento; sin desplegar
- **Adam** (22:11 UTC): «en cuentas, la contabilidad no se separa por clientes y por eventos de cada cliente».
- Panel: `/accounting` lista cada cliente con sus eventos; `/accounting/{cliente}` y `/accounting/{cliente}/{evento}` abren su propia cuenta con
  cobrado, margen, neto, reembolsos y cobros. Periodo en la URL (`?dias=7|90|todo`), con «Todo» nuevo.
- API: `GET admin/platform/ledger` acepta `organizationId` y `eventId`; cada cliente trae `events`. Sin migración. Sigue siendo solo SUPER_ADMIN (ADMIN y PROMOTER: 403).
- El saldo por liquidar y lo pagado solo existen por cliente: `PromoterPayout` no guarda el evento.
- Probado con API y base locales (314 compras de prueba; totales iguales a SQL) y capturas de 360 a 1440. Sin capataz.
- **Pendiente:** subir API antes que panel, con el sí de Adam; la pantalla de las apps (`PlatformAccountingScreen`).
## 2026-12-25 · El logotipo automático se guarda como logo del cliente
- Al publicar una página de un cliente sin logotipo, la API guarda el mismo que pinta la tienda, con sus mismos colores (`asegurarLogotipo` en `storefront-page.service.ts`; receta y colores salen de `identidadDeTienda` en shared, que ahora usan tienda y API). Así sale en panel, apps y correos.
- Uno subido o escogido no se toca. El automático (`settings.logotipo.auto`) se rehace al volver a publicar si cambió el evento.
- Al arrancar, la API completa las páginas ya publicadas sin logotipo (Noche de Rock).
- SIN desplegar: necesita subir la API (sin migraciones). La tienda puede subir antes o después.
## 25-12-2026 22:30 UTC (claude-code, nube): barra de abajo del panel según los módulos de cada perfil; sin desplegar
- **Adam (22:19 UTC):** si todos los módulos caben abajo, no debe salir «Más»; y «Más» lleva solo los que no cupieron.
- Regla (`components/shell/bottom-bar-fit.ts`, con prueba): cada módulo ocupa 58 px más 8 de separación. 5 en un teléfono normal, 6 en uno de 430 px,
  todos en tableta. Si no caben, «Más» toma el último lugar y abre solo los que faltan.
- La cuenta (tema, cerrar sesión, configuración) pasó a la barra de arriba en teléfono y tableta: antes solo se llegaba por «Más».
- Inicio: lista de clientes compacta, con una flecha para abrir su página. Un logotipo muy ancho ya no se corta en el círculo: salen las iniciales (`ClientMark`).
- Probado a 360, 390 y 820 con administración, cliente y promotor, y puerta a 390. Va en la siguiente subida del panel.

## 25-12-2026 21:50 UTC (claude-code, nube): las dos apps en prueba interna (iPhone, iPad y Android)
- **Adam** eligió «Publicar para probar» (17:59 UTC) y «Sí, hazlo tú» (19:33 UTC). Solo pruebas internas: nada publicado en las tiendas públicas.
- App del público 1.2.0: TestFlight (1012, visible en el grupo «Equipo interno») y Play interno (envío de GitHub en verde).
- App del equipo 1.0.0 («EBT Equipo»): TestFlight (2, grupo «Equipo ExperienceBT» con distribución automática, solo Adam) y Play interno
  (102, lista «Equipo ExperienceBT», solo Adam). Liga: https://play.google.com/apps/internaltest/4701052698094623899
- **Pendiente:** probar en aparatos reales. En el servidor faltan las variables de las ligas a la app (`apps/web/lib/app-links.ts`):
  sin ellas los correos abren la página y no la app; ponerlas necesita el sí de Adam.

## 2026-12-25 · Páginas con IA: foto chica al lado del texto, «Muy pronto» en eventos en borrador y logotipos por evento
- Noche de Rock rehecha con la IA de la plataforma y publicada en producción (15:16, hora de México). El logotipo sale solo, del evento.
- Payasos rehecha, en borrador y SIN publicar: el diseño en producción amplía una foto de 954 px a todo lo ancho y sale borrosa.
- Arreglo en main, SIN desplegar: una foto que no pasa `aTodoLoAncho` va siempre al lado del texto (`data-chica`, máximo 960 px), en portada y en /evento.
- Evento en borrador: los botones dicen «Muy pronto a la venta» en vez de «Ver boletos» (`storeSale` en `lib/sales.ts`, `sf.pronto`). La liga «Comprar boletos» del pie sigue igual.
- API: las propuestas de logotipo toman también los títulos de los eventos, no solo el nombre del cliente.
- Pendiente: subir tienda y API con el sí de Adam, y después publicar Payasos.

## 25-12-2026 21:00–21:15 UTC (claude-code, nube y PC): rediseño, precios y páginas EN PRODUCCIÓN (55d4a817)
- **Adam** eligió «Subir y rehacer dos páginas» (20:47 UTC): API, panel, taquilla y tienda, sin respaldo nuevo, como excepción al 10.
- En vivo: migración `20261225110000_offer_cash_price` y API 21:00 (`3c998e9dadd3`), panel 21:04 (`c95e2b7da17a`), taquilla 21:05 (`0620ea0af16a`),
  tienda 21:07 (`441ca7098157`). Worker y corporate sin cambio.
- **Volver atrás:** cada imagen anterior tiene la etiqueta `antes-1225`; `docker tag <imagen>:antes-1225 <imagen>:latest` y `remote-recreate.sh`. La columna se queda.
- **Imágenes sin Docker en la PC:** `.github/workflows/imagenes-servidor.yml` (a mano) las arma en GitHub en unos 4 minutos; se bajan con `gh run download`
  y se cargan por SSH con `docker load`. Panel se arma con `https://admin.experiencebt.com.mx/api/v1` y taquilla con `/api/v1`: `rebuild-and-push.ps1` trae otras.
- Comprobado en vivo a 390 y 1366, solo mirando: Feria, Payasos y Noche (portada, /boletos, carrito) y entradas de panel y taquilla. Sin iniciar sesión ni comprar.
- **Pendiente:** Payasos y Noche siguen en borrador: la portada ofrece boletos y /boletos dice «Muy pronto a la venta». Al arrancar, el registro del aviso de pago en
  CentumPay agotó el tiempo (solo se intenta al arrancar; la revisión periódica respalda): confirmarlo antes de vender. Disco del servidor: 3.9 GB libres,
  liberar antes de otra subida.

## 25-12-2026 20:40 UTC (claude-code, nube): última revisión y petición de subida; sin desplegar
- Capataz sobre 699a15b, solo 360 a 1180 px (se cerró Docker en la PC): Órdenes, /boletos, carrito, pago y orden con asientos 10; Eventos 9.9,
  Contabilidad 9.7, Inicio 9.6. La portada corregida no tiene nota nueva.
- Revisado en la nube, sin nota: portada en 11 anchos con y sin fotos propias; panel de 1366 a 3440; taquilla y compra hasta 2560. Nada se corta ni se sale.
- Se pidió a Adam el sí para subir todo junto (precios, rediseño, páginas) como excepción al 10. Orden: API con migración, panel, taquilla, tienda, apps.

## 25-12-2026 18:50 UTC (claude-code, nube): correcciones de la sexta medición; sin desplegar
- Sexta medición: panel 9.5 a 10 y tienda 9.2 a 9.9 en 11 anchos. Portada 7.2 con fotos propias y página publicada, 4.8 sin publicar,
  2.7 con datos de prueba (la corrige el hilo de páginas de evento).
- Tarjetas de evento con el cartel completo sobre su propio fondo difuminado (antes recortaban el título). Pase de 385 px a 360 y
  número de orden sin salirse en computadora. Carrito, pago, orden y pie comparten columna. Contabilidad sin «−$0.00» en gratuitos.

## 25-12-2026 19:10 UTC (claude-code, nube): portada, segunda tanda de correcciones de la medición; sin desplegar
- Sin página publicada la portada abre con la primera foto del cliente que aguanta ir a todo lo ancho (`basicPage`); antes solo miraba `cover`.
- Títulos medidos contando el ancho de M y W (`largoDe` en `arte.ts`): «Casa de Muñecas» y «Mamma Mia» caben en las 5 letras a 360 y 430 px;
  se salían hasta 33 %.
- Recinto: la escena termina 24 px antes del panel de zonas en todos los anchos; nada se lee detrás de los precios.
- Fotos del cliente que nadie usa: salen de 1 a 6 en el collage (antes tres o ninguna). Fotos a sangre con tope de 1800 px desde 2100.
- `inferScene` recibe la sede: si el evento no dice nada y es en un teatro u ópera, la escena es «teatro». Subir API y tienda juntas (shared).
- Pendiente: la vista general del 3D empieza junto a un muro (cámara de `venue-stage`), sin tocar.

## 25-12-2026 17:59–19:46 UTC (claude, nube): app del equipo dada de alta en las dos tiendas; sin publicar

- Adam eligió «Publicar para probar» (las dos apps, después de subir el servidor) y «Sí, hazlo tú» para el alta.
- **Creada** «ExperienceBT Equipo» en Play Console (`mx.experiencebt.mobile`) y en App Store Connect (`mx.experiencebt.mobile.ExperienceBTApp`, app 6852210594). En el teléfono se llama «EBT Equipo».
- **Flujos:** `mobile-ios-testflight.yml` (firma manual, como la pública) y `mobile-native-play.yml` (nuevo). Ensayo sin subir: pasó en los dos (59b4200).
- **Falta:** el «súbelo» del servidor (lo lleva el hilo de panel y tienda); luego lanzar los cuatro flujos de tienda y agregar probadores de la app del equipo.

## 25-12-2026 17:55 UTC (claude-code, nube): correcciones de la quinta medición (11 anchos); sin desplegar
- Tienda: títulos de carrito y pago iguales a Boletos (32/40/44 px), pie con tope de 1440 px y sin tamaños de letra de más,
  pase de 393 px en un teléfono de 360, asientos de la orden en orden numérico (3 antes que 4 y que 10).
- Panel: en tema claro las tarjetas de evento son claras (el cartel del cliente conserva sus colores); Inicio en tableta acomoda
  cuatro carteles de dos en dos; Ventas sin cuatro ligas iguales a Reportes; Contabilidad sin «–$0.00» ni «p. m.» suelto.
- La portada (2.7 con el cliente de prueba, sin fotos propias) la corrige el hilo de páginas de evento.

## 2026-12-25 · Portada de las páginas con IA: pulido con lo que midió el capataz (sin desplegar)
- Una sola escala de letra (`--f1` a `--f7` en `Portada.module.scss`): 7 a 10 tamaños por pantalla (había hasta 19) y pesos 400/500/800 más el de la letra de títulos.
- Contenido con tope de 1440 px; fotos y colores siguen de orilla a orilla. El título grande queda como en la maqueta aprobada.
- Mismo aire arriba y abajo en todas las secciones: 48 px en teléfono, 101 a 1440, 112 desde 1600.
- Teléfono acostado sin foto o con cartel: nombre a la izquierda y compra a la derecha, el botón entra en la primera pantalla (254 y 296 px de 390).
- Dos colores de acción: el tercero era la liga oculta «Saltar al contenido». Títulos sin palabra suelta al final, «p. m.» no se parte y «Metropolitano» cabe en teléfono.
- El collage crece si el título lo pide; antes lo cortaba en monitor ancho.
- Pendiente: Payasos y Noche siguen en ~10 pantallas a 360 px; quitar secciones iría contra «muy poco contenido» de Adam.

## 25-12-2026 17:04 UTC (claude-code, nube): portada sin el mapa de asientos; sin desplegar
- La portada de eventos con recinto pide `?lite=1`; el mapa (0.7 a 2.6 MB) lo baja el navegador una sola vez, a 600 px de la
  sección. HTML de 44–46 KB con 25 mil lugares. La API manda `saleZones` (zona, boleto, nombre, color, tipo): la lista de zonas,
  precios y «Comprar» salen con la página. Orden de subida: API antes que tienda (con la API vieja saldrían los boletos sin recinto).
- Si el mapa no baja: aviso con «Reintentar» y la lista sigue vendiendo. «Ver desde…» sale apagado hasta que llega la escena; la
  página ya no brinca (salto acumulado 0.001 a 1440 px). El plano ya no se dibuja escondido debajo del 3D.
- Probado con la tienda compilada y API de muestra a 1440 y 390 px; pruebas de discovery (27) en verde. Sin probar con la API real,
  sin capataz.
- «Clásico Nacional — Azteca» enseña un teatro por su dato de prueba: `seed-lib/mega-stadium.ts` pone un escenario (no `field`) y
  encima las tribunas. Los estadios que arma la plataforma (plantilla `estadio`) sí salen con cancha. No se tocó el sembrador.

## 25-12-2026 16:35 UTC (claude-code, nube): la tienda aguanta muchas visitas; sin desplegar
- Falla vista en local: el servidor de la tienda consulta la API desde una sola IP y `tenant/storefront-page` admite 600 por
  minuto; con unas 85 visitas a la portada por minuto la API respondía 429 y la tienda perdía marca y boletos. El compose de
  producción usa la misma ruta interna, así que le aplica (no se probó en producción).
- `apps/web/lib/memoria-corta.ts`: ficha del cliente con memoria de 5 s, una sola consulta para visitas simultáneas y respaldo
  de 10 min si la API falla. `buyerIpHeaders` en `lib/api.ts`: la API cuenta el límite por comprador (solo la última IP de
  X-Forwarded-For). No usarlo en lecturas con caché.
- `/boletos` pasó de 3.2 MB a 29 KB en un recinto de 25 mil: pide el evento con `?lite=1` y baja el mapa solo al tocar «Ver desde
  aquí». La API agrega `mapZones` y con `lite` ya no lee los asientos de la base. Subir API antes que tienda.
- Prueba local, 12 a la vez, una IP por visita: 1,500 visitas sin 429 ni páginas sin boletos; mediana de 1.4 s a 0.4 s con lo ligero.
- Pendiente: la portada también manda el mapa completo (hilo de páginas de evento); la app Android puede pedir `?lite=1`.

## 25-12-2026 15:49 UTC (claude-code, nube): otros eventos en la portada; sin desplegar
- La portada de un cliente con varios eventos lleva, antes del cierre, la sección «Otros eventos» (hasta cuatro, con su próxima
  fecha y sede) ligada a `/boletos?evento=<slug>`. Con un solo evento no cambia nada. Cierra el pendiente del repaso de compra.
- Probado con la tienda compilada y datos de muestra (sin otro evento, con uno y con cinco) a 1440, 820, 390 y 320 px.
  Sin medir en el capataz ni con la API real.

## 25-12-2026 15:55 UTC (claude-code, nube): detalles del repaso de compra; sin desplegar
- Medición 390/1440 sobre 19452aa: compra de dos eventos del mismo cliente y de asientos numerados terminan bien.
- Orden terminada: el calendario y los metadatos usan el nombre del cliente que vende (antes el de la compilación);
  igual en categoría, ciudades y recintos. «Comprar más boletos» abre el evento de esa orden.
- API discovery: zonas siempre de la más barata a la más cara (antes cambiaban de lugar tras cada venta).
- Pase con QR en teléfono: 401 px con título de dos renglones y 421 con tres (QR de 200 px). Pestaña elegida responde al cursor.
- Pendiente: la portada de un cliente con varios eventos solo presenta uno (components/auto, hilo de páginas de evento).

## 25-12-2026 13:10–15:31 UTC (claude-code, PC de Adam): páginas de evento, segunda vuelta; sin desplegar

- **Encargo** (nota del hilo del proyecto, no aprobación de Adam): segunda vuelta de páginas, sin IA, sin token y sin publicar. Código en 19452aa2. La subida la lleva otro hilo, junto con precios.
- **Páginas:** tarjetas de «Tu entrada» con lo que incluyen; azul fuerte junto a rojo pasa al azul verdoso de la escena (circo, feria, sabor); rutas interiores con 6 secciones; fotos con tope en 2560 y 3440; carrera sin fotos de cancha ni verde neón; logotipo del menú legible a 390 con nombre completo.
- **Textos:** el generador y `sinNegar()` quitan «No es un evento infantil…»; las restricciones reales (edad, reembolsos) se quedan.
- **Varios días:** ya no se anuncia la hora del primer día como si fuera la de todos.
- **Comprobado:** 196 pruebas de shared, tipos de web y API, lint; API jest 604 pasan y 2 omitidas (antes de los últimos ajustes, que no tocan la API); recinto 3D junto a «Elige tu zona» con el evento inventado; pantalla de Logotipo del panel sobre c3c0cc3.
- **Capataz, 11 anchos y 4 rutas (Payasos / Noche / Teatro / Torneo):** informe 2.8 / 5.2 / 4.6 / 2.3. Sin títulos grandes ni contenido ancho: 4.6 / 5.5 / 5.5 / 4.1. Sin todo lo que atribuí a la maqueta y sin los avisos de contraste falsos: 7.9 en las cuatro. El calificador no se tocó. **Ninguna llega a 10.**
- **Qué topa en 7.9:** 4 fotos en «Cómo llegar» y «Preguntas» (pide 5) y falta de cartelera o galería. Menores: títulos con palabra sola, algunas medidas fuera de la rejilla, imágenes sin versión 2×, tarjetas con mucho texto (Payasos), secciones parecidas.
- **Decisión pendiente de Adam:** el 10 automático choca con la maqueta aprobada; o acepta esas excepciones o se cambia el diseño.
- **Conocido:** `tsc` completo de la API falla en `map-studio.spec.ts` y `page-studio.spec.ts` (de antes). Disco C: 30 GB libres.
- **Capturas:** `.ai/maquetas/paginas-ia-nuevo-1225/construido/`.

## 25-12-2026 14:15–15:45 UTC (claude, nube): quinta ronda, los 11 anchos; sin desplegar

- **Medición a 11 anchos (c3c0cc3):** 15 de 41 pantallas en 10 en todos (16 sin falsos positivos); 13 bajo 9.5. Las fallas estaban en 360, 820–1180 y 1366–1536 px.
- **Corregido:** escáner (brinco de 62 px, nota bajo la barra, campos de 44 px), Ventas del evento a 360 (estado encima de la fecha), selector de pasarela a 360, cifras de ocho dígitos en Reportes, tablas que tapaban la barra inferior (`isolation` en DataTable), Contabilidad (cuatro cifras en 4 o 2+2, movimientos a todo el ancho), campos de Fechas y Precios en tableta, brinco de Venta por zona, pie de la compra en monitores grandes.
- Falta volver a medir estos cambios (reporte ebt-medir-1225d y siguiente).

## 25-12-2026 13:40–14:15 UTC (claude, nube): cuarta ronda de panel y compra; sin desplegar

- **Tercera medición (c3c0cc3, 390 y 1440):** 25 de 48 pantallas en 10 (antes 16), sin bloqueos. La medición a 11 anchos sigue corriendo en la PC de Adam.
- **Error de venta corregido:** `/boletos` apartaba con `inventory/holds` por cantidad, que solo ve boletos sin asiento. En zonas con asiento numerado respondía «Ya no quedan tantos boletos» teniendo cupo. Ahora usa `holds/best-available` (hasta 12) y el carrito dice fila y asiento. Probado en local de punta a punta con un estadio numerado y pago de prueba.
- **Clientes con varios eventos:** la tienda mezclaba fechas de obras distintas y ponía el nombre del evento principal en todo. Ahora `/boletos?evento=<slug>` compra ese evento, los demás salen en «¿Buscas otro evento?», y encabezado y pie llevan el nombre del cliente (`severalEvents` en `tenant/storefront-page`; la tienda aguanta una API anterior).
- **Correos:** las ligas de transferencia y lista de espera usan la tienda del cliente (`common/store-url.ts`), no `WEB_URL`. La de restablecer contraseña sigue en `WEB_URL`.
- También: precios con centavos completos, precio final con cargos al elegir fecha, aviso de cuándo abre la venta, agotados legibles, un solo botón sólido, pase más bajo, cifras del Inicio en renglones en teléfono.
- **Pendiente de Adam:** aceptar los carteles oscuros en el tema claro (el capataz los cuenta como mezcla de temas).

## 25-12-2026 10:18–13:40 UTC (claude, nube): las dos apps rediseñadas en teléfono y tableta; sin publicar

- Adam: «Continúa mejorando todo el sistema hasta que llegue a diez ahorita está como en 4/10». Este hilo lleva la app del público y la del equipo.
- **App del equipo (Android, iPhone, iPad):** una cifra principal por pantalla, gráficas en vez de tablas (`EbtGraficas.kt`, `EbtGraficas.swift`), foto del evento, íconos de color, textos sin palabras técnicas, cortes con «Cuadrado / Faltan / Sobran». **App del público:** asientos, evento y búsqueda.
- **API:** auditoría manda `userName` y cortes `cashierName`. ORDEN: API y panel primero, apps al final (junto con la subida de precios y rediseño).
- **Comprobado:** 88f43e0 (equipo) y f013790 (público) compilan en GitHub; capturas vistas en Android, iPhone y iPad, claro y oscuro. Después se cambiaron solo la etiqueta del corte en Caja y un ícono en «Escanear» (iPhone): falta su compilación. No se ha probado en aparatos reales.
- **Láminas:** `maquetas-apps/diez-1225/` en archivos del proyecto.
- **Pendiente:** el «súbelo» de Adam. La app del equipo nunca se ha publicado y en Android no tiene flujo de tienda.

## 25-12-2026 10:26 UTC en adelante (claude-code, PC de Adam): páginas y logotipos nuevos según la maqueta; sin desplegar

- Adam, al ver la maqueta y la lámina de logotipos: «Sí, exactamente. Bueno, continúa.» Antes: «ahorita está como en 4/10» y «el del payaso está horrible».
- **Páginas:** dos composiciones, «cartel» y «escenario», que se escogen por tipo de evento y foto (`components/auto/Portada.tsx`). Colores sacados de las fotos del cliente con contraste revisado (`shared/src/paleta-evento.ts`), fotos sin lavado,
  franjas de color, bloques partidos y collage. Las fotos de banco que no dicen nada del evento ya no salen. Rutas `/evento`, `/como-llegar` y `/preguntas` con el mismo lenguaje (`Rutas.tsx`).
- **Logotipos:** 28 símbolos en SVG dibujados por nosotros (`shared/src/logotipo-simbolos.ts`) y armador con catálogo cerrado (`logotipo.ts`): la IA solo elige, el servidor valida. Nunca se propone el balón de otro deporte.
  En el panel, Clientes → cliente → Marca → Logotipo (y al crear cliente): tres opciones o subir el propio. El recorte del cartel ya no se usa como logo; el logo subido por el cliente no se toca.
- Se quitaron los componentes viejos (AutoHome, AutoPages, AutoExtras, AutoScenes, AutoContenido y sus estilos); siguen en el historial de Git.
- **Pruebas:** API 604 pasan y 2 omitidas; paquete común completo; tipos de API, panel y tienda; tienda compilada y vista a 1536, 1366, 1024, 844, 820 y 390.
- **Capataz:** esta forma saca notas bajas (medición final, 12:44–13:10 UTC: Payasos 1.6, Noche 3.0, teatro 2.5, torneo 1.9; las páginas anteriores tenían 9.2 a 9.7). Pide título de 96 px o menos, contenido con tope de ancho,
  diez tamaños de letra como máximo y foto en cada bloque de preguntas; la maqueta aprobada va al revés. No se cambió el calificador. Lo que sí eran fallas (texto encimado, foto angosta en tableta, botón fuera de pantalla) se corrigió. Quedan dos bloqueos: rutas interiores con 5 secciones (pide 6) y un contraste en teléfono horizontal que es falso (se revisó: texto oscuro sobre blanco).
- **Pendiente:** el «súbelo» de Adam (API, panel y tienda). Los clientes que ya guardaron un recorte como logo, como Payasos en vivo, lo conservan hasta que alguien elija uno nuevo en el panel. Gala y feria no se vieron a ojo.
  Apps: no aplica, solo cambian páginas web de la tienda y el panel.

## 25-12-2026 11:35–12:40 UTC (claude, nube): lo que bajó de 10 en el capataz, corregido; sin desplegar

- Nota del capataz sobre f95bd7b (PC de Adam, 390 y 1440 px): taquilla 10 en Eventos, Buscar y Ajustes, Corte 6.1; compra Boletos 5.0, resto 8.2 a 9.4; panel de 1.6 (Configuración del evento en teléfono) a 9.9. Lo que más bajaba: botones de menos de 44 px, campos con borde muy tenue, controles pegados y demasiados tamaños de letra. Reporte: `C:\dev\datos\capataz\ebt-medir-1225-REPORTE.md`.
- Corregido en e47abd2 a 65f54ac: `--bl-field-border` para todo campo del panel, 44 px y 8 px de separación en teléfono, escalas de letra cortas, errores de la API en español (`common/mensajes-es.ts`), aviso de carrito dentro de `/boletos`.
- **Fallas encontradas:** desde ExperienceBT, «Zonas y mapa» de un evento ajeno decía «Todavía no hay zonas» (pedía las del cliente de quien mira); el mapa 3D quedaba en negro si fallaba un CDN de fuentes (ahora usa la fuente propia en `/fonts/escena`).
- **Segunda medición (f7f0fff, 390 y 1440 px):** 16 de 48 pantallas en 10 automático (antes ninguna); lo más bajo, sin falsos positivos: Orden terminada 6.9, Zonas/Fechas/Precios 7.5 a 7.7, Venta por zona 8.0. Reporte `ebt-medir-1225b-REPORTE.md`.
- **Tercera ronda (13:20 UTC):** título de 26 px en todas las pantallas del evento, zonas en lista en teléfono, rejilla de 4 px en los controles de `packages/ui`, mapa 3D con letra de 12 px o más, cifras de Contabilidad con enlace, formas de pago en renglones en taquilla, orden terminada sin brinco del pie y destello del QR más tenue para que lea bien.
- La subida puede juntar también las páginas de evento y logotipos del otro hilo (b8da1cd, 6441588): avisarle antes de armar imágenes.
- Pendiente: tercera medición (11 anchos) y luego su «súbelo» (junto con los precios).

## 25-12-2026 10:20–11:35 UTC (claude, nube): panel, taquilla y compra rehechos por rondas; sin desplegar, midiendo con el capataz

- Adam: «Continúa mejorando todo el sistema hasta que llegue a diez ahorita está como en 4/10». Este hilo lleva panel, taquilla y recorrido de compra; páginas con IA, apps y precios van en sus hilos.
- **Panel:** fechas, zonas y precios en un solo lugar del evento (`/hub`, tres pestañas); Configuración con un solo menú (Organización, Equipo, Marca, Cobros, Auditoría); `/staff` y `/audit` ya solo redirigen.
  Auditoría en palabras claras por día, con avisos y descarga. Menús «Ventas» y «Mensajes»; en pantalla se dice «compras», no «órdenes». Logo en el teléfono.
- **Panel, fallas corregidas:** la cuenta de administración no podía abrir eventos de otros clientes; un evento que ya vendía decía «Programado» (ahora `listEvents` manda `sale`); el inicio en teléfono escondía el nombre
  de los eventos; las cajas salían como «POS-Mozilla» (`taquilla-pos/terminal-name.ts`); el cliente veía el total cobrado con nuestro cargo en Ventas.
- **Taquilla:** se elige evento, luego zona o asientos y al final el cobro; corte por billete y moneda; inicio sin cifras repetidas. **Compra:** carrito, pago y orden terminada sin pasos ni textos repetidos.
- Commits: 6f793d3, d44067b, f43e79d, 9aa36e9, c11171e, b4d6279, 8733d72, f95bd7b. Pruebas de la API 598 de 598 (2 omitidas), panel 4 de 4; pantallas vistas en local a 390 y 1440 px con cada tipo de cuenta.
- **Adam eligió (11:30):** los precios suben junto con este rediseño, en una sola subida. ORDEN: API con `prisma migrate deploy`, luego panel, taquilla y tienda; al final las apps. Eso no aprueba todavía el rediseño: falta su «súbelo».
- Pendiente: nota del capataz (pedida en su PC). Pendiente de decidir: logo y menú arriba en `/boletos`. Abierto: la API confía en el `cashierId` que manda la caja, y el porcentaje por canal no se aplica al vender.
- Capturas de antes y después en archivos del proyecto `sistema-a-10/`. Referencias: panel y taquilla actuales. Apps: no aplica.

## 25-12-2026 10:26–11:10 UTC (claude, nube): el precio que se ve es el que se cobra, y precio en efectivo; sin desplegar

- Adam: «asegúrate que cambias precios en el admin, se vean reflejados y que de verdad se cobre con el nuevo precio en todos lados… y que puedas tener precio dependiendo si es tarjeta o efectivo».
- **Una sola cuenta del precio:** `apps/api/src/modules/pricing/unit-price.ts`. La usan el cobro, la cartelera, el detalle, la página del cliente, el asistente, la taquilla y el hub (`offers[].posPrices` para la app del equipo).
  No volver a mostrar `offer.basePrice` crudo en una pantalla de venta.
- **Precio en efectivo:** `Offer.cashPrice` (vacío = el normal). Solo aplica en TAQUILLA con CASH; en línea siempre se cobra `basePrice`. Se edita en Configuración → Ventas y en el centro de mando (mismo editor).
  Es un descuento por pagar en efectivo, no un cargo por tarjeta: el cargo extra por tarjeta está señalado por Profeco.
- **Fallas corregidas:** (1) el superadmin no podía guardar precios de un cliente («Evento no encontrado»); (2) el descuento de una fase se capturaba y nunca se cobraba; (3) con precio dinámico, el piso salía del
  evento y una General de $50 se cobraba a $260; (4) volver a publicar el mapa borraba el precio de las zonas; (5) la tienda servía el precio viejo al primer visitante; (6) la taquilla abierta no se enteraba del
  cambio; (7) la app del equipo no mandaba el tipo de boleto y la API rechazaba (400) toda venta con conexión; (8) el detalle público devolvía el código de las preventas.
- **Precio que cambia a media compra:** tienda, taquilla y app mandan `expectedTotal`; si ya no coincide, 409 `PRICE_CHANGED`, no se vende y se muestra el total nuevo. Las ventas sin señal se registran como se cobraron.
- **Para subirlo:** migración aditiva `20261225110000_offer_cash_price` y ORDEN: API, luego panel, taquilla y tienda, y al final las apps (la API anterior rechaza `expectedTotal`).
- Probado en local con base real: cambios de precio de punta a punta, cobro en taquilla y en línea, y las pantallas en navegador. Sin probar: apps en un teléfono real ni cobro con la pasarela.
- Referencias: ninguna aplica. Web, taquilla, panel y API: hecho. Android e iOS del equipo: hecho, sin publicar. Apps del público: no necesitan cambio (leen el precio de la API).

## 25-12-2026 05:14–10:20 UTC (claude, nube): las dos apps hechas para tableta; sin publicar

- Adam: «armarla también para tabletas… que la UX esté súper homologada y estandarizada… como se ve en escritorio» y capturas. Ícono negro que llena la burbuja: aprobado, sale con la siguiente versión.
- **App del público y del equipo, Android e iPad:** menú lateral (con nombre desde 960), cuadrícula y dos columnas; el teléfono queda igual. La del equipo sigue el tema claro u oscuro del aparato.
- **Fallas encontradas con las capturas y corregidas:** en una tableta Android acostada la app del público se abría como franja de teléfono (`screenOrientation` del manifiesto; ahora se decide en `MainActivity`);
  el botón del plano quedaba debajo de la hoja de zonas; el resumen ejecutivo de la app del equipo en iPhone salía sin cifras (la API las manda en `kpis.<nombre>.value`); la salida del menú se iba al bajar.
- **Capturas (borrador «capturas-app»):** público `android-tableta` (el emulador solo aguanta con `swangle_indirect`), `android-tableta-b` (pixel_tablet, comprueba que llena la pantalla), `ipad` (gira con `CapturasUITests/Girar.swift`);
  equipo `equipo-ipad` y `equipo-iphone` (`CapturasUITests/Capturas.swift`, `EBT_TEMA=oscuro` solo en Debug).
- Láminas en archivos del proyecto `maquetas-apps/tableta-1225/`. Sin probar en tableta real. Falta: ver la del equipo en iPad en oscuro y de pie (2a040cf) y el «súbelo» de Adam para publicar.
- Referencias: panel de escritorio. Web: solo íconos. API: no aplica. Android e iOS: hecho, sin publicar.

## 25-12-2026 07:55–09:06 UTC (claude-code, PC de Adam): tercera ronda de las páginas, 9.2 a 9.7; sin desplegar

- Encargo del asistente del proyecto (no de Adam), sobre «trata de llegar a 10…» y «Sí, muy poco contenido» de Adam: tercera ronda, sin desplegar y sin cuarta.
- **Nota de lo que queda en main:** Payasos 9.7, Noche 9.5, payasos-1/2 9.7, noche-1 9.5, noche-2 9.6, teatro-1/2 9.2, torneo-1 9.7, torneo-2 9.5. Sin bloqueos ni graves.
- **Resta en todas:** resolución de fotos (1920 o 3200 px frente a unos 3750–3840). En Noche y teatro, aire desparejo entre secciones. En teatro (sin fotos del cliente), dos secciones
  sin foto en teléfono, porque el banco ya no tiene más de su tema, y una foto pesada en monitores grandes. En torneo-2 y teatro-1, un título que deja una palabra sola.
- **Fecha:** Noche es una sola función (17-09-2027, 8 p. m. a 2 a. m.). `eventDays`: una función de hasta 14 horas que cruza la medianoche es del día en que empieza. `sinDiasDeMas` quita de
  la página lo que diga «dos días» si la base tiene uno; ya no depende de volver a armarla. La vista previa con «17–18 sep» era de la tienda en vivo (`35a9b972`).
- **Rutas interiores:** las 30 (3 por página) tienen más palabras que antes del cambio de contenido. «El evento» recupera todos sus párrafos y suma hora, tipos de boleto y quién organiza.
  La portada queda en 338–461 palabras (Payasos 424, Noche 391).
- **Teatro y torneo:** los topaban secciones sin foto en teléfono, tarjetas de ícono sin foto y el recorte de una foto del banco. El aviso de contraste de torneo-1 no se reprodujo.
- Pruebas: compartidas 182 de 182; páginas de la API 33 de 33; tipos y estilo bien; la tienda compila. Sin probar: textos nuevos escritos por la IA y un teléfono real.
- **Espacio para subir `29cbab36` en capa delgada sobre `35a9b972` (medido en la PC, sin subir):** API 1 MB, tienda 187 MB. Sin migraciones. La tienda lleva también los íconos
  nuevos de otra sesión. Imágenes locales `:29cbab36-medida` y `-completa`: son de medición, no para producción (la medida no trae HEALTHCHECK).
- Capataz: 9.2 a 9.7 (ronda 3), sin desplegar. Referencias: ninguna aplica (plantilla propia). Web: hecho. API: hecho (reglas compartidas). Android e iOS: no aplica (páginas públicas web).

## 25-12-2026 05:05–07:50 UTC (claude-code, PC de Adam): portadas con más contenido; sin desplegar, falta volver a medir

- Adam: «trata de llegar a 10 y hacerlas más profesionales, porque están muy chiquitas»; preguntado si era poco contenido o piezas chicas: «Sí, muy poco contenido.»
  Solo plantilla general y reglas del generador. Sin IA de páginas, sin token, sin editar fichas, sin tocar el capataz ni la Feria, sin desplegar.
- **Portada nueva** (cada bloque solo si hay datos): historia, funciones o programa con horario, boletos comparados con lo que incluye cada uno y compra en tres pasos,
  avisos importantes, sede con mapa y hasta 8 preguntas. Lo que el cliente no dio (duración, edad, estacionamiento, elenco) sale en «Revisar antes de publicar».
- **Tamaño en computadora, antes y después:** Payasos 8 secciones y 288 palabras → 11 y 460; Noche 6 y 240 → 9 y 452. Las 10 páginas: 6–10 y 209–330 → 9–12 y 338–475.
  Teléfono de 360: ninguna pasa de 7.8 pantallas; ahí se guardan secciones de apoyo y los avisos van plegados.
- **Topes:** 8 pantallas y 700 palabras visibles son del capataz (no se tocaron). Nuestros: palabras visibles de portada, preguntas, historia y el cálculo de alto (`phoneHeight`).
- **Capataz, 2 rondas (tope del encargo):** la 1 dio 2.8–3.7. La 2: Payasos 8.6, Noche 8.6, payasos-1/2 y noche-1/2 8.6, teatro 5.8, torneo 6.9 y 8.0. Antes de este cambio
  Payasos y Noche estaban en 9.7. Después de la ronda 2 se corrigió lo marcado (fotos muy bajas en teléfono, fotos que faltaban en teatro, tamaños de letra, ritmo, avisos),
  revisado solo con un guion propio en 4 páginas: **la nota de lo que quedó en main no está medida.** No subir a producción sin otra ronda.
- **Ampliar fotos de clientes (Real-ESRGAN, 8 copias locales):** no sirve como paso general. En la foto vieja de Payasos deja la piel como de cera e inventa trama en la tela; en las de Noche no se nota.
- **Noche de Rock:** el borrador todavía dice «dos días de concierto» (es una noche). La regla que lo causaba ya está corregida, pero el texto solo cambia al volver a armarla con la IA.
- Pruebas: compartidas 181 de 181; páginas de la API 33 de 33; tipos y estilo bien; la tienda compila. Dos pruebas viejas se cambiaron porque cambió la regla: lo de apoyo ya no se
  borra, se guarda en teléfono; y la portada admite más de 3 preguntas. Sin probar: textos nuevos escritos por la IA de verdad y un teléfono real.
- Subir solo la tienda pediría unos 185 MB (medido con `9c4579e6`).
- Capataz: 8.6 en Payasos y Noche (ronda 2), sin desplegar. Referencias: ninguna aplica (plantilla propia). Web: hecho. API: hecho (generador). Android e iOS: no aplica (páginas públicas web).

## 25-12-2026 06:18–07:10 UTC (claude-code, nube): instalador de Windows rediseñado y Administración ya no se cae al reabrir; sin publicar

- **Adam:** le faltaba verse «mucho más bonito, mucho más estético cada paso, cada cosa». Primero se le enseñan capturas de cada paso; se publica con su sí.
- **Ventana propia** en `escritorio/instalador/` (WPF, no pide nada extra en Windows 10 y 11): bienvenida, opciones, avance, listo, errores y quitar, en claro y oscuro según
  Windows. El boleto de la marca sale de una impresora al ritmo real de la instalación y se corta al terminar. Por debajo corre el paquete NSIS en silencio, que sigue siendo
  el que bajan las actualizaciones. `npm run instalador` arma todo (`armar.js`; necesita el SDK de .NET). Versión 1.1.0.
- **Falla encontrada y corregida:** Administración 1.0.0 se quedaba cargando sin fin desde la segunda vez que se abría. Chromium 156 cerraba la página al buscar en la copia sin
  conexión del panel (`sw.js`). Las dos aplicaciones ya no la usan: además tapaba el aviso de «sin internet». Quien tenga la 1.0.0 debe instalar la 1.1.0 encima.
- **Probado en Windows limpio de GitHub:** instalar desde cero (Taquilla), pasar de 1.0.0 a 1.1.0 (Administración), actualización automática a una versión más nueva y quitar sin
  dejar archivos. **Sin probar:** «Todos los usuarios», impresora real, sesión iniciada y cámara. La causa exacta dentro de Chromium no se aisló.
- **Pendiente de Adam:** visto bueno para publicar y certificado de firma. Web, API, Android e iOS: sin cambio.

## 25-12-2026 05:14–06:00 UTC (claude-code, nube): instaladores de Windows de Taquilla y Administración; sin publicar

- **Adam:** quiere instaladores «como cuando son sistemas empresariales muy profesionales» para taquilla y admin. Tiendas de Mac y Microsoft, fuera por ahora.
- **Qué hay:** `escritorio/` (Electron, un código y dos aplicaciones; detalles en su README). Abren producción en ventana propia. Traen adentro el
  programa de impresión, aviso sin internet con regreso solo, arranque con Windows, pantalla completa y actualizaciones que esperan a la persona.
- **`tools/print-bridge/server.mjs` 0.4.0:** `POST /print` ya imprime en térmicas instaladas en Windows (`raw-print.ps1`), acepta taquilla y panel (antes solo
  panel. y demo.) y rechaza cualquier otra página. `agent.ps1`: misma lista de páginas; el agente ya instalado en una PC no cambia hasta reinstalarlo.
- **Probado en Windows limpio de GitHub** (`escritorio.yml`): asistente completo, entrada de las dos, boleto que llega intacto a una impresora simulada, corte de
  internet y desinstalación. **Sin probar:** impresora real, sesión iniciada, cámara y actualización de una versión a otra.
- Capturas e instaladores: borrador de release «escritorio-borrador». Íconos: fondo negro y logo grande, con línea de color por aplicación.
- **Pendiente de Adam:** publicar (enciende descarga y actualizaciones) y certificado de firma, para que Windows no avise al instalar.
- Capataz: no aplica (las páginas son las mismas de producción). Web, API, Android e iOS: sin cambio.

## 25-12-2026 04:21–05:05 UTC (claude-code, PC de Adam): foto con su atracción, rueda sobre el recinto 3D y tarjetas parejas; sin desplegar

- Encargo: tres notas del asistente del proyecto (no de Adam). Sin IA de páginas, sin token, sin editar fichas y sin desplegar. Código en `9c4579e6`.
- **Borradores del 24-12 medidos tal cual** con la tienda 35a9b972 (4 rutas × 11 anchos): Noche 9.7, Payasos 9.4, sin bloqueos. Payasos ya lo publicó el
  asistente desde el panel; Noche sigue sin publicar hasta que este arreglo esté en vivo.
- **Payasos en vivo:** la pasada dio 6.9 por una petición cortada por red («Preguntas» a 2560); sin ella, 9.4 y los mismos 8 avisos. Repetida esa ruta en los 11
  anchos: sin bloqueos; 30 de 30 peticiones bien; tienda sin reinicios.
- **Foto cambiada:** `atraccionDe` pasó a `packages/shared/src/foto-atraccion.ts`: empareja por tema (comida, escenario, música, público, llegada, deporte, magia,
  circo, danza, teatro, feria, charla, arte) y por palabras. Una atracción de otro tema nunca se queda con la foto. Sin coincidencia la foto queda junto a la
  lista, bajo el título de la sección (como tarjeta, el título saldría dos veces seguidas). Pruebas con el caso de los tacos y las 8 fichas guardadas.
  No se agregó un campo nuevo a la ficha: la regla resuelve los casos vistos y un cambio del generador no se podía probar sin la IA.
- **Rueda sobre el recinto 3D:** en la portada baja la página; acercar es con + y −, Ctrl + rueda o dos dedos. A pantalla completa sigue igual. Vive en
  `SeatMapSection.tsx`: el motor `venue-stage` y el panel no cambiaron. Probado con un evento inventado (los dos dedos no se probaron en un teléfono real).
- **Aire desparejo:** la tarjeta junto a la foto ancha mide lo que la foto (título arriba, datos abajo). **«Para quién»:** tope de 23 palabras en el generador (con
  su rótulo, 25); una ficha vieja más larga enseña las frases completas que caben.
- **Medición con los arreglos:** Noche 9.7, Payasos 9.7. Lo único que resta en las dos es la resolución de fotos (1920 o 3200 px frente a 3840).
- Pruebas: compartidas 176 de 176; tipos y estilo de la tienda bien; API compila y pasan sus pruebas de páginas. Las 4 suites de mapas de `ai-studio` no arrancan
  en este clon (falta compilar `@boletera/venue-engine`); no se tocaron.
- Capataz: 9.7 (ronda única); no se despliega. Referencias: ninguna aplica (arreglos puntuales). Web y API: en main, sin desplegar. Android e iOS: no aplica
  (la página armada es de la tienda web).

## 25-12-2026 03:39–04:20 UTC (claude-code, PC de Adam): API y tienda 35a9b972 en producción

- **Adam:** eligió «Subir y publicar» en la tarjeta de las 03:38 UTC, sabiendo que las páginas quedan debajo de 10. Cubre API y tienda, sin respaldo nuevo.
  No se tocó panel, taquilla, worker, apps, migraciones ni se borró nada. No se generaron ni publicaron páginas.
- **En vivo:** API `experiencebt-api:35a9b972` (`0ea7deb07787`), sana desde 04:01:18. Tienda `experiencebt-feria-web:35a9b972` (`123c63347b15`), sana
  desde 04:12:35. Ambas salen de una copia limpia de main 35a9b972.
- **Tienda en capa delgada:** el servidor traía 4.8 GB libres (otro proyecto subió su imagen a las 03:43) y la imagen completa rompía el piso de 3 GB. Se
  armó sobre `45c0fb8` solo con lo que cambia (245 MB en vez de 947): 25,165 archivos idénticos uno por uno a la completa, misma configuración.
  Receta en `C:\dev\temporal\ebt-1224-logs\sube\delgada`.
- **Volver atrás:** `docker tag experiencebt-feria-web:45c0fb8 experiencebt-feria-web:latest` y `bash scripts/remote-recreate.sh web`;
  `docker tag experiencebt-api:0d5067a experiencebt-api:latest` y `bash scripts/remote-recreate.sh api`. No borrar esas dos imágenes: la tienda nueva
  además usa las capas de `45c0fb8`.
- **Comprobado antes, en local:** API nueva contra la vieja con base desechable: 7 rutas iguales. Tienda: 44 vistas; Feria (portada, boletos, recuperar)
  igual en alto, texto y fotos a 390, 768, 1024 y 1366. Visor 3D dentro de la tienda con un evento inventado (auditorio): abre a 1366, 768 y 390,
  gira y sienta en la zona, sin errores. Ningún evento en vivo tiene mapa publicado: en producción el visor aún no se ve.
- **Comprobado en vivo:** mismas 44 vistas, Feria 12 de 12 igual; Payasos y Noche con la plantilla nueva, sin fotos rotas ni errores. La primera visita a una
  foto nueva tarda mientras se convierte; después, menos de 0.5 s. `/marketplace/events` trae los mismos 2 eventos; en Noche y Payasos la liga
  de cada foto suma su tamaño y el de la cara (`px`, `cara`), que las apps ignoran (visto en código, no probado en teléfono).
- **`/healthz`:** «Tenant not found» salía cada 30 s; cero desde el cambio. Los 404 que quedan son los eventos de prueba en borrador, igual que antes.
- **Espacio:** 3.6 GB libres (96 %). No alcanza para otra imagen completa sin bajar de 3 GB: hay que liberar antes de la próxima subida.
- Capataz: 9.0 a 9.7 en local (ronda 5), menor a 10 y aceptado por Adam; falta pasarlo en vivo cuando se publiquen las páginas. Referencias: ninguna
  aplica (despliegue). Web y API: en producción. Android e iOS: sin cambio.

## 24-12-2026 21:58–22:40 UTC (claude-code, PC de Adam): detalles finales de las páginas con IA; de 9.0 a 9.7, sin desplegar

- Encargo: nota del asistente del proyecto (no de Adam). Solo plantilla y una foto; sin la IA de páginas, sin token y sin desplegar.
- **«Quién lo presenta»:** el texto va centrado con la foto. La foto del banco ya no lleva detrás su copia difuminada, que sobresalía del marco: por eso
  el calificador no contaba la foto y medía 311 px de aire.
- **Telón (`escena-4`):** aclarado desde el original, contraste de luz de 0.094 a 0.140. Copia anterior en `C:\dev\temporal\ebt-1224-logs\fotos\descartadas`.
- **Tres funciones junto a la foto:** la última ocupa el renglón completo.
- **Portada sin fotos del cliente, en teléfono (hasta 639 px):** no salen la frase con foto ni la foto de las funciones, y «Conoce más» queda en tres
  renglones. De 8.3–9.1 pantallas a 7.98 como máximo a 360 (780 de alto) y 7.80 a 390. Con fotos del cliente nada cambia.
- **/preguntas a 360 px:** no era carga diferida. La foto con su aviso quedaba de 88 px de alto y el calificador pide 90; era una rendija de verdad.
  Ahora mide 120. También corrige «Así va el día» y «Elige tu boleto» de /evento.

| Evento | 07aab1ae | Ahora (16:06 / 16:19 hora local) | Sin contar resolución |
|---|---|---|---|
| Payasos | 9.7 / 9.7 | 9.7 / 9.7 | 10 / 10 |
| Noche de Rock | 9.7 / 9.7 | 9.7 / 9.7 | 9.7 / 10 |
| Teatro, sin fotos | 8.4 / 8.1 | 9.3 / 9.0 | 9.6 / 9.3 |
| Voleibol, sin fotos | 9.0 / 9.0 | 9.7 / 9.5 | 9.7 / 9.7 |

- Sin avisos graves ni de aire disparejo. **Quedan menores:** telón más pesado (415 KB en monitores de 2560 y 3440, efecto de aclararlo), programa y
  «Conoce más» sin foto, títulos con una palabra sola, una pantalla de puro texto en /evento de teatro 2, y fotos sin versión 2× en monitores. En
  Noche 1, «Sobre tu compra» salió sin foto a 360 en una de las dos corridas. Nada se tocó después de la pasada.
- Pruebas: shared 168, tipos, lint y build de la web bien. Feria local contra producción: mismo alto, mismo texto y 0 fotos rotas en 1366 y 390 (solo
  portada). La API no cambió en este bloque y no se volvió a probar.
- **En vivo (solo lectura, 21:59 UTC):** API `0d5067a` (`16c9133185d1`), tienda `45c0fb8` (`b923968f0dac`), panel `122a87b1fed2` (0d5067a + recintos 3D).
  Disco 6.7 GB libres (91 %). Migraciones: main no trae nuevas y la última del repo (`20261220190000_push_devices`) ya está aplicada.
- **Si se sube main:** la API solo suma el generador de páginas; la tienda suma además los recintos 3D (cb6496e2, otra sesión) y `/healthz` (27f373b5, va
  en la imagen). La etiqueta `experiencebt-feria-web:rollback-20261224` ya no está en el servidor: el regreso de la tienda sería `45c0fb8`; el de la API, `0d5067a`.
- Capataz: de 9.0 a 9.7 (una pasada, 4 rutas × 11 anchos); no llega a 10 y no se desplegó. Referencias: ninguna aplica (reglas propias). Web: en main, sin
  desplegar. API: sin cambio. Android e iOS: no aplica (la tienda generada es web).

## 24-12-2026 20:26–22:05 UTC (claude-code, PC de Adam): cuarta ronda de las páginas con IA, 38 fotos nuevas y huecos parejos; sin desplegar

- Encargo: cuarta ronda en la plantilla general y el banco, sin la IA de páginas, sin token y sin desplegar, sobre las mismas 8 fichas guardadas.
- **Pasada de confirmación de `7a1afa38` (20:00–20:25 UTC):** Payasos 9.6 / 9.6, Noche 9.6 / 9.6, teatro 6.9 / 6.9, voleibol 6.9 / 6.9. Ningún letrero
  encimado. Una corrida (voleibol 2) tuvo una falla suelta de carga del navegador de prueba.
- **Banco:** 38 fotos nuevas hechas en local (ComfyUI + Z-Image, US$0; 3200×1792, menos de 450 KB cada una): voleibol 5, basquetbol 4, box y lucha 5,
  gimnasio 5, teatro sin ballet 9, magia 4 y 6 para cualquier deporte. Revisadas a ojo; se descartaron las de manos, redes, naipes, aros o letras mal
  hechas. A dos balones se les borró una letrita. Total: 82 fotos, 14,513,440 bytes (antes 44 y 6.2 MB). Declaradas en `banco-fotos.ts`.
- **Real-ESRGAN: la NVIDIA hoy es `gpuid=0`** (antes 1). Con el índice malo no se detiene y entrega imágenes vacías de 10 KB; `sube.py` ya lo revisa.
- **Eventos sin fotos:** 12 fotos distintas en la portada, 9 en /evento y 8 en las otras dos, galería «Ambiente» con «Imágenes ilustrativas: no son del
  lugar ni de quienes participan», y aviso visible en cada foto del banco, también cuando el cliente trae algunas propias.
- **Huecos:** con mi medidor, /evento pasó de 65 de 88 mediciones disparejas a 0, y portada + /evento quedaron en 0 de 176.

| Evento | Ronda 3 | Confirmación | Ronda 4 (15:28 / 15:42 hora local) | Sin contar resolución |
|---|---|---|---|---|
| Payasos | 6.9 / 6.9 | 9.6 / 9.6 | 9.7 / 9.7 | 9.7 / 9.7 |
| Noche de Rock | 9.6 / 9.6 | 9.6 / 9.6 | 9.7 / 9.7 | 10 / 10 |
| Teatro, sin fotos | 6.5 / 6.5 | 6.9 / 6.9 | 8.4 / 8.1 | 8.8 / 8.5 |
| Voleibol, sin fotos | 5.8 / 6.3 | 6.9 / 6.9 | 9.0 / 9.0 | 9.0 / 9.0 |

- **Queda (nada se tocó después de la pasada):**
  - El capataz todavía marca aire disparejo en /evento de teatro y voleibol, en 9 de 11 tamaños: antes de «Quién lo presenta». En teléfono ese tramo
    lleva una foto; en computadora el texto queda abajo, junto a la foto, y sí se ve aire encima. Mi medidor cuenta la foto y por eso daba 0.
  - Teatro: la foto del telón (`escena-4`) marcada dos veces por poco contraste, tres funciones en dos columnas en la portada de
    computadora y una palabra sola en un título.
  - Portada sin fotos algo larga en teléfono (8.3 a 9.1 pantallas; el máximo es 8) y programa sin foto.
  - En 360 marca secciones «sin foto» de /preguntas; en su propia captura de teatro las fotos sí salen. No se investigó la causa.
  - Fotos propias que faltan en el banco: lucha libre, beisbol, futbol americano, natación y otros deportes de campo.
- Pruebas: shared 168, API (página e inquilino) 38, tipos, lint y build de la web bien. Feria local contra producción: mismo alto, mismo texto y 0 fotos
  rotas en 1366 y 390 (solo portada).
- Láminas: `.ai/maquetas/banco-fotos-nuevas-1224.jpg`, `ia-1224-ronda4-computadora.jpg`, `ia-1224-ronda4-telefono.jpg`.
- Capataz: de 8.1 a 9.7 (una pasada, 4 rutas × 11 anchos); no llega a 10 y no se desplegó. Referencias: ninguna aplica (reglas propias). Web: en main, sin
  desplegar. API: solo cambia el paquete compartido, sin desplegar. Android e iOS: no aplica (la tienda generada es web).
## 2026-12-24 · Recintos 3D nítidos (motor nuevo)

Pedido de Adam (19:43 UTC): «Deja todos los recintos que tenemos súper nítidos y renderizados perfectamente».
- Sombras reales en todas las plantillas (`Recinto3D.tsx`, `luzConSombra`): se calculan una sola vez, en un cuadro. De día y al aire libre también dan sombra árboles, escenario y fachadas; bajo techo o de noche, solo lo que está a ras de piso. `userData.sinSombra` la quita.
- Gente: cinco niveles de detalle (3272, ~1050, 238, ~120 y 34 triángulos), sin cuerpos facetados; hasta 9,500 de pie en compu y 5,900 en teléfono.
- Resolución: la de la pantalla hasta 3x y 2x en monitores comunes (tope 9 MP). `Ritmo` baja primero a 1.5, luego el detalle de la gente lejana y solo al final más resolución.
- Cielo con estrellas y cerros de geometría, pastos y arena de 2048, follaje con hojas, pantallas laterales fuera de las bocinas, muro del teatro sin parpadeo, candil junto a la cámara oculto, nombre completo en teatros y foros chicos.
- Los 79 se volvieron a dibujar y se vieron uno por uno. Sin medir en teléfono real ni con tarjeta gráfica (la nube no tiene).
- Es solo dibujo: no cambia datos, API ni costo de IA. La tienda y las apps lo toman en su siguiente versión.
- **En producción (~20:55 UTC, con el «Si» de Adam):** panel = `experiencebt-admin:0d5067a` más solo `recinto3d.html` de cb6496e2 (imagen 122a87b1fed2; regreso: la etiqueta `0d5067a`). API sin cambios (0d5067a ya traía el chat 3D). Sin respaldos.
- Guardadas las 79 «Vista 3D» del catálogo (apagadas, sobre el plano vigente, sin gastar IA); los 79 planos activos quedaron igual. Guion en project-files `mapas-3d/produccion/guardar-79.cjs`; correrlo otra vez no duplica.

## 24-12-2026 19:15–19:50 UTC (claude-code, PC de Adam): tercera ronda de las páginas con IA, fotos del banco que no contradicen; sin desplegar

- Encargo: tercera ronda en el generador y la plantilla general, sin IA, sin token y sin desplegar, sobre las mismas 8 fichas guardadas. Parte del
  pedido de Adam: «Revisa que las páginas suban de calificación pero se hayan hecho con el sistema de ia interior de la plataforma vale».
- **Fotos:** `packages/shared/src/banco-fotos.ts` (`bancoPara`) dice qué enseña cada foto y con qué eventos queda. Voleibol, basquetbol, box y lucha
  no llevan futbol; un drama no lleva ballet; una sinfónica no lleva público de rock. Si no hay, fotos neutras; si se acaban, dibujo.
  Cuatro recortes neutros de fotos propias: `publico-1..4.webp`. No se descargó nada.
- **Sin fotos del cliente:** portada a sangre con foto del banco, «Imagen ilustrativa» visible, y ninguna foto repetida en una misma página.
- **Contraste:** 4,761 pares de colores de marca por tema en `banco-fotos.test.cjs`, mínimo 4.5. Encontró y se corrigió el acento sobre fondo
  suave en tema oscuro (llegaba a 4.41).
- **Corrección a la entrada de abajo:** no había tarjeta con letra blanca sobre verde lima. Era la barra fija de compra del teléfono tapando la primera
  tarjeta. Ahora el botón va en la portada y la barra sale cuando ese botón deja de verse (con mapa de asientos sigue igual).
- **Espacios y repetidas:** «Para quién» al final, texto y foto a la misma altura, tercera función a renglón completo, ids únicos en /evento y las
  atracciones que solo hablan del boleto se quitan de la lista secundaria cuando ya las cuenta la sección de boletos.

| Evento | Ronda 2 (corrida 1 / 2) | Ronda 3 medida | Sin contar resolución |
|---|---|---|---|
| Payasos | 6.9 / 9.6 | 6.9 / 6.9 | 6.9 / 6.9 |
| Noche de Rock | 9.4 / 9.6 | 9.6 / 9.6 | 9.9 / 9.9 |
| Teatro, sin fotos | 4.1 / 5.5 | 6.5 / 6.5 | 6.9 / 6.8 |
| Voleibol, sin fotos | 4.4 / 5.5 | 5.8 / 6.3 | 6.3 / 6.8 |

- **Payasos 2 bajó de 9.6 a 6.9 por un defecto de esta ronda:** el letrero «Imagen ilustrativa» iba encima de la foto. Después de la pasada se movió
  debajo, y se corrigió la foto de gradas borrosa en el teléfono y el título demasiado grande. **Eso no está calificado** (el encargo era una sola pasada).
  Quitando de las cuentas el letrero y la foto borrosa saldría Payasos 9.6 / 9.6, Noche 9.6 / 9.6 y 6.9 los otros cuatro: es estimación, no medición.
- **Tope de teatro y voleibol (6.9):** el banco no alcanza. Quedan secciones con dibujo o sin foto; el cierre de la portada del voleibol va sin foto.
  Convendría agregar: voleibol, basquetbol, box o lucha, gradas y duela de gimnasio, ensayo, camerino y vestíbulo de teatro sin ballet, y magia.
- Pruebas: shared 155, API (página e inquilino) 38, tipos, lint y build de la web bien. Feria local contra producción: mismo alto, mismo texto y 0 fotos
  rotas en 1366 y 390 (solo portada). 0 fotos e ids repetidos en 8 fichas × 4 rutas (a 390).
- Láminas: `.ai/maquetas/ia-1224-ronda3-computadora.jpg` y `ia-1224-ronda3-telefono.jpg`. Informes: `C:\dev\datos\capataz\ebt-ia-<evento>-<corrida>`.
- Capataz: de 5.8 a 9.6 (una pasada, 4 rutas × 11 anchos); no se desplegó. Referencias: ninguna aplica (reglas propias). Web: en main, sin desplegar.
  API: solo cambia el paquete compartido, sin desplegar. Android e iOS: no aplica (la tienda generada es web).

## 24-12-2026 18:10–19:15 UTC (claude-code, PC de Adam): páginas armadas por la IA real, calificadas; ninguna llega a 10, sin desplegar

- Adam: «Revisa que las páginas suban de calificación pero se hayan hecho con el sistema de ia interior de la plataforma vale» y «Sí,
  autorizo que el programa de prueba use el token de ExperienceBT solo para esta prueba, con tope de US$1.» El permiso termina con esta prueba.
- Se armaron 4 eventos, 2 veces cada uno, con el generador real y sin editar ninguna ficha. Gasto total: US$0.16.

| Evento | Antes | Corrida 1 | Corrida 2 | Costo por página (US$) |
|---|---|---|---|---|
| Payasos | 9.4 | 6.9 | 9.6 | 0.0160 / 0.0095 |
| Noche de Rock | 9.6 | 9.4 | 9.6 | 0.0126 (más ~0.045 de intentos cortados) / 0.0196 |
| Teatro inventado, sin fotos | — | 4.1 | 5.5 | 0.0085 / 0.0112 |
| Torneo inventado, sin fotos | — | 4.4 | 5.5 | 0.0105 / 0.0101 |

- Corregido en el generador: si la IA agota su espacio (la puerta corta en 16,000 tokens) repite con menos esfuerzo y se cobran las dos; el
  calendario usa la hora de México (los eventos de noche perdían el primer día); «¿cuántos días dura?» ya no sale como pendiente.
- Corregido en la plantilla: foto de «Quién lo presenta» con tope de 600 px y sin hueco; «Sigue por aquí» en /como-llegar.
- **Qué impide el 10, generador y plantilla:** (1) sin fotos del cliente la portada usa cartel dibujado y varias secciones van sin foto: bloqueo
  y graves en teatro y torneo; (2) letra blanca sobre el verde lima de la tarjeta principal en el teléfono, contraste 1.8–1.95: bloqueo de
  Payasos 1; (3) aire desigual en /evento, de 49 a 142 px; (4) cierre sin foto; (5) «Elige tu zona» repite las atracciones en Noche 1;
  (6) `programa-h` duplicado en /evento del torneo; (7) tercera función sola en su renglón en tableta y títulos con una palabra sola.
- **Qué depende de las fotos:** `imagen-sin-2x`: las del cliente miden 1920 px y las del banco 3200; se piden hasta 3840. En Noche 2 es lo único
  además del aire desigual. El banco de deporte solo trae futbol y atletismo: al torneo de voleibol le salen fotos de futbol.
- Se paró tras la segunda tanda de arreglos, como pedía el encargo. No se tocó el calificador.
- Pruebas: shared 138, API (página e inquilino) 38, tipos, lint y build de la web bien. Las 4 pruebas de planos siguen sin correr en este clon.
  Feria local contra producción: mismo alto, mismo texto y 0 fotos rotas en 1366 y 390 (portada).
- Láminas: `.ai/maquetas/ia-1224-payasos.jpg`, `ia-1224-noche.jpg`, `ia-1224-sin-fotos.jpg`. Informes: `C:\dev\datos\capataz\ebt-ia-<evento>-<corrida>`.
- Capataz: de 4.1 a 9.6 (una ronda, 4 rutas × 11 anchos); por eso no se desplegó. Referencias: ninguna aplica (ajuste de reglas propias).
  Web y API: en main, sin desplegar. Android e iOS: no aplica (la tienda generada es web).

## 24-12-2026 17:46–18:10 UTC (claude-code, PC de Adam): reglas generales del generador de páginas y de la plantilla, en main sin desplegar

- Encargo: subir la nota de las páginas que arma la IA de la plataforma, sin arreglos a mano ni por slug. Todo sale de `page-prompt.ts`,
  `page-studio.service.ts`, el validador de `packages/shared` y la plantilla general.
- Textos: `fitWords` cierra en frase o idea completa; si no puede, deja el texto entero y pide a la IA reescribirlo (`texto-largo`).
- Relleno: se quita lo que manda a la persona a averiguar. Reglas, servicios y consejos sin fuente pasan a «pendientes».
- Portada: con foto chica (escala > 1.25 en 1536×864) o cara muy cerca (> 60 % del alto) va enmarcada. La IA recibe tamaño y tipo de cada foto.
- Repeticiones: preguntas repartidas entre portada y /preguntas, atracciones y horario una sola vez, sede y formas de llegar juntas si dicen lo mismo.
- Pruebas: shared 136, API (página e inquilino) 37, tipos y lint de la web y build bien. Las 4 pruebas de planos no corren en este clon
  (falta `@boletera/venue-engine`); no se tocaron. Feria local contra producción: mismo alto y mismo texto en 1366 y 390.
- Ensayo del generador completo con respuestas guardadas, sin IA: `C:\dev\temporal\ebt-1224-logs\ia`. No mide calidad.
- **Pendiente:** armar 4 eventos dos veces con la IA real (espera el sí de Adam para el token, tope US$1), capataz, láminas y revisión a ojo.
  Las notas en producción siguen siendo 9.4 (payasos) y 9.6 (noche). Las fotos sin versión 2× en monitores piden originales de hasta
  3840 px; hoy miden 1920 o menos, y no se inflan.
- Capataz: sin correr en este bloque. Referencias: ninguna aplica (ajuste de reglas propias). Web y API: hecho, sin desplegar.
  Android e iOS: no aplica (la tienda generada es web; las apps ignoran los datos nuevos de la foto).

## 24-12-2026 16:55–17:50 UTC (claude-code, PC de Adam): escáner sin señal en producción (API y panel 0d5067a)

- Adam: tarjeta «Subir servidor y panel» (16:48 UTC) y «deja de hacer respaldos por el momento» (16:58 UTC): sin respaldo de base ni
  etiquetas nuevas. No se borró ninguna imagen ni respaldo. Sin migraciones: contra 45b98cd solo cambia el escáner.
- Prueba local con las imágenes que se subieron (Postgres y Redis desechables): QR leído y enviado 75 s después con `offlineScannedAt`
  entra una vez, el reenvío no suma y otra clave se rechaza; sin el campo todo igual que en 45b98cd. Panel en navegador, con sesión y
  sin red: 2 lecturas en cola, 2 entradas al volver la red. Guion: `C:\dev\temporal\ebt-1224-logs\escaner-prueba.cjs`.
- API en vivo 17:14:55–17:15:08 UTC, imagen `16c9133185d1`; panel 17:16:57–17:17:09 UTC, imagen `028fdd71cbcf`. Las dos sanas, sin
  reinicios. Mínimo libre 3.68 GB; 3.98 GB a las 17:45.
- Regreso: `docker tag experiencebt-{admin,api}:45b98cd …:latest` y `bash scripts/remote-recreate.sh manager`, luego `api`
  (`692117f19574` y `873598cf8402`). Ojo: `rollback-20261224` de la API es fd93fde, más vieja.
- Revisado en vivo: salud 200, `/marketplace/events` con 2 eventos, Feria y sitios de prueba 200, login del panel sin errores. La compra
  de la Feria llega hasta elegir boletos: «Venta en línea muy pronto» ya estaba apagado antes.
- Los 404 de `/discovery/events/<slug>` en el registro son la respuesta prevista para eventos en borrador (la tienda pregunta si ya venden); ya había
  antes. El aviso React #418 de `/scanner` sin sesión también sale en 45b98cd.
- Capataz en producción, 4 páginas × 11 anchos: payasos 9.4 y noche 9.6, sin bloqueos ni graves (menores: fotos sin versión 2× en
  monitores, secciones que se repiten, 3 secciones sin foto en teléfono). No llegan a 10; no se cambió nada. Falta la revisión a ojo.
- Sin probar: la pantalla del escáner en producción con sesión, y un teléfono físico. Riesgo: el personal de acceso puede falsear la hora
  de lectura hasta 6 h.
- La subida por SSH se cortó una vez a los 3 min: usar `ServerAliveInterval=10`. Quedaron 2 guiones chicos en `/tmp/ebt-escaner-*.sh`.
- Capataz: 9.4 y 9.6 (sitios de prueba, no cambiaron). Referencias: ninguna aplica (subida de algo ya hecho). Web/panel: hecho. API: hecho.
  Android e iOS: app del equipo en main (fb7142d2), ya se puede publicar; falta el sí de Adam.

## 24-12-2026 16:49–16:58 UTC (claude-code, PC de Adam): tienda 45c0fb8 en producción

- **Adam** (tarjeta, 16:48 UTC): «Borrar esa versión y subir».
- Borrada solo `experiencebt-feria-web:fd93fde` (= `rollback-20261224-tienda`), sin contenedores que la usaran y sin prune.
  Regreso ahora: `experiencebt-feria-web:rollback-20261224` (= `d27f1d5-tienda`, `7ee6b380b724`).
- Tienda `experiencebt-feria-web:45c0fb8` (`b923968f0dac`) en vivo desde las 16:50 UTC, sana. Incluye el pulido de las páginas con
  IA y la factura corregida; no lleva `628722b`. Disco del servidor: 5.8 GB libres (93 %).
- **Comprobado en vivo:** 0 fotos rotas en 39 vistas (Feria `/`, `/boletos`, `/cuenta`; pruebapayasos y prueba-noche `/`,
  `/evento`, `/como-llegar`, `/preguntas`, `/boletos`) a 390, 768 y 1024 px. Script: `C:\dev\scripts\capataz\_ebt-rotas-vivo-1224.cjs`.
- **Regresar:** `docker tag experiencebt-feria-web:rollback-20261224 experiencebt-feria-web:latest` y
  `bash scripts/remote-recreate.sh web`.

## 24-12-2026 16:24–16:38 UTC (claude-code, PC de Adam): cola sin señal en el panel y en las apps del equipo, en main sin publicar

- **Pedido:** nota del asistente del proyecto (no de Adam): arreglar `flushQueue` y llevar la hora de lectura a Android e iPhone.
- **NO PUBLICAR la app del equipo (TestFlight ni Play) hasta que la API con 628722b4 esté en vivo.** Una API anterior rechaza el campo
  `offlineScannedAt` con 400 y la app descarta la lectura. Lo mismo vale para el panel: primero la API.
- **Panel** (cc48210d): `queue-drain.ts` relee la cola en cada paso, quita solo lo resuelto por id y une dos envíos simultáneos en uno.
  Con 401 o 429 se detiene y conserva lo pendiente; se reanuda al volver la red, al recargar o con el botón de enviar, no solo.
- **App del equipo** (fb7142d2), Android e iPhone: la hora se toma al leer, se guarda en la cola y viaja solo en los reenvíos. El envío en
  vivo no lleva el campo. 401 espera la sesión y 429 espera 15 s y reintenta; ninguno descarta. Las lecturas guardadas por la versión
  anterior se siguen leyendo y usan su hora de alta en la cola.
- **Comprobado:** cola del panel 4/4 (`pnpm --filter @boletera/admin test`) y tipos; Android 8/8 en la PC (5 nuevas) y en GitHub; armado de
  GitHub en verde para Android (con capturas en emulador) y para iPhone (simulador). Los pushes solo dispararon esos dos flujos.
- **Sin probar:** nada en equipo físico ni contra la API real. iPhone solo compila: su proyecto no tiene pruebas.
- API: ya estaba en main. Panel, Android e iOS: en main, sin desplegar ni publicar. Tienda y apps del público: no aplica.
  Capataz: no aplica (sin cambio visible). Referencias: ninguna aplica.

## 24-12-2026 13:15–16:35 UTC (claude-code, PC de Adam): api, panel, taquilla y sitio en producción; Feria y prueba en la app

- **Adam:** «Si publícala en ambos cuando acabes» (13:13 UTC) y, en la tarjeta de las 16:23 UTC, «Feria y evento de prueba» para
  la cartelera de la app. El encargo de los pasos llegó por el asistente del proyecto.
- **Desplegado** desde la copia limpia `C:\dev\temporal\ebt-prod-1224` = `45b98cd` (igual en código a `9685c8a`; no lleva
  `0755183` ni `628722b`): api 16:16, panel 16:20, taquilla 16:27 y sitio corporativo 16:28 UTC, sanos. El worker no se tocó.
  Sin migraciones pendientes (16 de 16).
- **Respaldo** `/opt/experiencebt/backups/ebt-db-20261224-1315-predeploy.dump` (5.6 MB, 56 tablas con datos). **Regresar:**
  `docker tag experiencebt-<s>:rollback-20261224 experiencebt-<s>:latest` y `bash scripts/remote-recreate.sh <servicio>`
  (api; admin → manager; taquilla; corporate). Script de relevo con regreso automático: `/tmp/ebt-relevo-1224.sh`.
- **Cartelera de la app:** `settings.marketplace.listed = true` solo en `feriapuebla` y `prueba-noche` (una transacción, 2
  filas, las demás claves iguales). Settings de antes en `C:\dev\datos\respaldos-ebt\*-settings-20261224-antes-marketplace.json`.
  `GET /api/v1/marketplace/events` devuelve `feria-puebla-2027` (venta anunciada, abre 15-01-2027) y `prueba-de-pago-1-peso`
  (a la venta), cada uno con su marca; sus 3 imágenes dan 200.
- **Comprobado en vivo:** health 200, contraseña falsa 401, panel `/login` y `/dashboard`, taquilla, sitio `/`, `/ayuda`,
  `/privacidad`, `/terminos`, Feria `/`, `/boletos`, `/cuenta` en 200. Sin pagos. No se probó: Google, compra, escáner.
- **Precio:** la Feria sigue a $1 desde el 18-12 (0 órdenes). Regresar los precios reales desde
  `C:\dev\datos\respaldos-experiencebt\precios-antes-de-1peso-20261218.csv` antes del 15-01-2027. No se cambió.
- **Tienda:** se arma en la PC desde `45c0fb8` (`C:\dev\temporal\ebt-tienda-45c0fb8`), **sin subir**: al servidor le quedan
  3.6 GB y la tienda lo dejaría bajo 3 GB. Espera la decisión de Adam sobre qué imagen borrar.
- **Docker Desktop** se colgó en la PC a media compilación; se relanzó con `docker-destrabar.ps1` sin borrar nada.

## 24-12-2026 16:18–16:23 UTC (claude-code, PC de Adam): el escáner sin señal ya no rechaza un QR leído a tiempo, en main sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): preparar en main, sin desplegar, el arreglo del escáner sin señal.
- **Falla reproducida primero:** prueba con un QR leído a tiempo y enviado 20 min después → «QR inválido o expirado» (7 casos en rojo).
- **Cambio** (628722b4): la cola del panel manda `offlineScannedAt` (hora de lectura) y la API comprueba la firma v2 contra esa hora. Tope de 6 h
  (`OFFLINE_SCAN_MAX_AGE_MS` en `offline-scan.ts`), nunca futura salvo 15 s de reloj. Si la hora no sirve, se valida como antes.
  La firma v1 no recibe la ventana larga porque no caduca al transferir. Una lectura anterior a un movimiento ya registrado se rechaza.
- **Registro, sin migración:** `TicketScan.scannedAt` y `checkedInAt` quedan con la hora de lectura, `reason` dice «Sin conexión: leído …» y la
  auditoría guarda `offline`, `offlineScannedAt` y `offlineTimeVerified`.
- **De paso, en la misma cola:** un 401 (sesión vencida) o un 429 (más de 60 envíos por minuto) ya no marcan el boleto como rechazado.
- **Comprobado:** jest de `modules/access` 26/26, pruebas de `packages/crypto`, tipos del panel. Tipos de la API: solo fallan
  `map-studio.spec.ts` y `page-studio.spec.ts`, que este cambio no toca. Sin probar: navegador, base real y lector físico.
- **Orden al desplegar:** primero la API y luego el panel; la API anterior rechaza campos desconocidos y perdería la cola.
- **Notado, no tocado:** `flushQueue` guarda al final solo lo pendiente que leyó al empezar: una lectura encolada durante el envío se pierde.
- Web (tienda): no aplica. API y panel: en main, sin desplegar. Android e iOS: pendiente, tienen la misma falla (`ScanQueueSync.kt:144`,
  `ScanQueueSync.swift:181`). Capataz: no aplica (sin cambio visible). Referencias: ninguna aplica.

## 24-12-2026 14:30–14:31 UTC (claude-code, PC de Adam): la respuesta del QR dice cómo funciona, sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): corregir la respuesta que decía que con una captura «entra quien llegue
  primero», si la API de verdad rechaza un código vencido.
- **Confirmado en el código:** `scanTicket` llama a `verifyQrEnvelope` y un código vencido da «QR inválido o expirado». La firma vale en su
  ventana de 15 s, una adelante y dos atrás (de 30 a 45 s desde que aparece). Una compra en línea tampoco entra con el código fijo;
  el boleto impreso de taquilla sí.
- **Cambio** (5cc30642): la respuesta queda «No. Cada código QR entra una sola vez y cambia cada 15 segundos, así que una captura de pantalla no
  sirve.».
- **Comprobado:** compilación, tipos, lint, web 2/2, pruebas de `packages/crypto`; la respuesta abierta en los dos eventos a 390 y 1366.
- **Notado, no tocado (leído, sin probar):** el escáner web sin conexión pone en cola el QR y lo valida al volver la señal; si pasaron más de
  45 s, la API lo rechazaría por vencido.
- «Mi cuenta» la lleva otra sesión. Web: en main, sin desplegar. API, Android e iOS: no aplica. Referencias: ninguna aplica.

## 24-12-2026 14:28–14:29 UTC (claude-code, PC de Adam): tienda sin promesa de factura, en main sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): quitar la promesa de factura. Adam aún no contesta si se sube.
- **Cambio** (4617cbea, solo dos archivos): fuera la pregunta «¿Me dan factura?», «facturas» en «Mis boletos» y «pedir factura» en
  /ayuda. «Sobre tu compra» dice «Boletos, código QR y transferencias.». Privacidad no se tocó.
- **Sobre 9685c8a:** `cherry-pick` simulado con `merge-tree`, sin conflictos y con el mismo cambio. `git apply` estricto no entra (cambió
  una línea vecina): usar `cherry-pick`.
- **Comprobado:** compilación, tipos, lint, web 2/2. En pantalla a 390 y 1366: /preguntas de los dos eventos y /ayuda, sin errores ni
  desborde y sin la palabra factura. «Mi cuenta» con personas inventadas y la API interceptada: comprador, administrador y sin sesión
  (manda a entrar). La lista con boletos comprados quedó SIN probar: el pedido inventado no apareció en «Próximos eventos».
- **Notado, no tocado:** en «Mi cuenta» del equipo, el aviso queda pegado a los botones y el enlace al panel no se distingue del texto; el
  título dice «Wallet»; /preguntas dice que con una captura del QR «entra quien llegue primero» y /ayuda que una captura no sirve.
- Web: en main, sin desplegar ni volver a calificar. API, Android e iOS: no aplica. Referencias: ninguna aplica.

## 24-12-2026 14:14–14:27 UTC (claude-code, PC de Adam): pasada final del capataz sobre 2d918903, sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): última pasada, en local, sin cambiar nada después. Así se hizo.
- **Capataz** (`ebt-rutas-{payasos,noche}/2026-12-24_0814`): payasos **9.4** (portada 9.7, evento 9.7, cómo llegar 9.7, preguntas 9.8;
  producción 7.8) y noche **9.6** (9.7, 9.8, 9.8, 9.8; producción 8.5). Bloqueos 0, graves 0, menores 9 y 6 (producción: graves 3 y 4,
  menores 20 y 10).
- **Falta para 10:** fotos de 1920 y 3200 px en pantallas retina grandes; textos de la IA que se repiten; en payasos, tres secciones sin
  foto en el teléfono y espacios de 97 a 269 px en /evento.
- **Pendiente:** Adam decide si se sube con menos de 10. Web: en main, sin desplegar. API, Android e iOS: no aplica.

## 24-12-2026 13:58–14:13 UTC (claude-code, PC de Adam): nota real del pulido, en main sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): una pasada más del capataz sobre 07551838, sin tocar el servidor, y
  regresar a producción solo lo que hubiera quedado peor.
- **Capataz local** (`ebt-rutas-{payasos,noche}/2026-12-24_0758`): **6.9 en los dos eventos y en sus ocho páginas** (producción: 7.8 y
  8.5). Un solo bloqueo pone el tope, `recorrido-roto`: la regla busca «algo salió mal» y yo había escrito «¿Algo salió mal con tu
  compra?» en «Compra segura». La página abría bien (200). Graves: 0 (producción: 3 en payasos y 4 en noche). Menores: 9 y 6.
- **Regresado a como está en producción:** ese punto, que producción no tiene. Nada más se movió. SIN volver a calificar.
- **Comprobado después:** tipos, lint, web 2/2, compilación; /preguntas sin textos de error; 48 vistas de los eventos sin fallas y Feria
  12/12 igual que producción.
- **Falta para 10:** lo mismo de la entrada anterior. Los espacios de /evento de payasos van de 97 a 269 px (producción: 275).
- Web: en main, sin desplegar. API, Android e iOS: no aplica. Referencias: ninguna aplica.

## 24-12-2026 13:32–13:57 UTC (claude-code, PC de Adam): páginas con IA pulidas, en main sin desplegar

- **Pedido:** nota del asistente del proyecto (no de Adam): seguir puliendo sin tocar el servidor. No se desplegó nada.
- **Script de imágenes** (9685c8a, aparte): el dominio por omisión ya es `feriapuebla`, no `terror`.
- **Fotos nítidas:** `SIZES.tarjeta` (en las tarjetas manda el alto, no el ancho) y `cover` más grande en vertical. Medido en 8
  pantallas y densidades 1, 2 y 3: ninguna foto se amplía (antes 1.16–1.35×).
- **Fotos por sección, sin repetir en una página:** funciones, boletos, preguntas y «Compra segura» llevan foto; lo que el cliente no
  cubre sale del banco (`bancoLibre`, texto alternativo «imagen ilustrativa»). El plano de la sede no lleva foto del banco: parecería
  el lugar real.
- **Espacios:** en /preguntas y en los boletos, foto y lista miden lo mismo. Teléfono de 360: todo en menos de 8 pantallas.
- **Capataz local, una sola pasada** (`ebt-rutas-{payasos,noche}/2026-12-24_0741`): payasos **6.5** (portada 9.7, evento 9.0, cómo
  llegar 9.7, preguntas 7.9), noche **7.9** (9.7, 9.7, 9.8, 7.9). Las portadas subieron de 8.7 y 8.8; /preguntas bajó de 9.7 porque
  le quité una sección, y /evento de payasos perdió su cuarta foto de galería.
- **Corregido después, SIN volver a calificar:** «Compra segura» regresó con tres puntos y foto, y la galería volvió a cuatro.
- **Comprobado al final:** tipos, lint, web 2/2 y shared 94/94; 48 vistas de los dos eventos sin fotos rotas ni horas cortadas, y Feria
  12/12 igual que producción en alto y texto.
- **Qué impide el 10:** fotos subidas por el cliente de 1920 px y banco de 3200 para pantallas retina grandes; textos que repiten la
  sede o los boletos (hay que reescribirlos con la IA); el plano sin foto en el teléfono; y espacios de 97 a 243 px en /evento (el
  límite era 242; se ajustó después, sin medir otra vez).
- **Láminas:** `.ai/maquetas/portadas-1224-telefono.jpg` y `portadas-1224-tableta.jpg` (antes = producción).
- Web: en main, sin desplegar. API, Android e iOS: no aplica (solo cambia la página del evento). Referencias: ninguna aplica.

## 24-12-2026 13:05–13:35 UTC (claude-code, PC de Adam): solo la tienda, en producción

- **Adam:** eligió «Subir solo la tienda» (13:05 UTC), sabiendo que el capataz no llega a 10. No cubre api, panel, taquilla ni apps:
  no se tocaron, y los demás contenedores conservan su id.
- **En vivo desde las 13:16 UTC:** `experiencebt-feria-web:d27f1d5-tienda` (`7ee6b380b724`, también `latest`), sana en 20 s. Sale de
  la copia `C:\dev\temporal\ebt-tienda-1224`: `fd93fde` + `apps/web` y `packages/shared` de 19e88bb, ee512de8 y d27f1d5. Todo lo que
  lleva está en main; no trae lo de otras sesiones. Compilada con `NEXT_PUBLIC_{API,WEB}_URL` de `feriapuebla`.
- **Volver atrás:** `docker tag experiencebt-feria-web:rollback-20261224-tienda experiencebt-feria-web:latest` y
  `bash scripts/remote-recreate.sh web`. Es la misma imagen que `fd93fde`: un solo respaldo, ninguno sobra.
- **Comprobado en vivo:** 40 vistas de 40 bien. Feria (portada, boletos, recuperar) igual en alto y texto a 390 y 1366; su `/evento`
  da 404 antes y después. pruebapayasos y prueba-noche en portada y 3 rutas a 390, 768, 1024 y 1366 sin fotos rotas ni horas
  cortadas. Banco en `/_next/image`: 40 de 40 en 200 (antes 404). Registros del contenedor sin errores.
- **Cambia también (19e88bb):** los eventos en borrador ya no dicen «Comprar»; dicen «Boletos» o «Ver boletos».
- **Capataz en producción** (11 pantallas, `ebt-rutas-{payasos,noche}/2026-12-24_0717`): pruebapayasos **7.8** (portada 8.7, evento
  9.1, cómo llegar 9.7, preguntas 9.7) y prueba-noche **8.5** (8.8, 9.7, 9.8, 9.7). Antes 0 y 0. Sin bloqueos ni fallas de compra:
  todo lo que queda es diseño. Graves, solo en portadas: fotos de tarjetas que se piden más chicas que su hueco vertical (se
  estiran 1.16–1.35×; ya pasaba antes) y el falso «7 px» de la barra fija. Arreglo sugerido: subir `sizes` de `SIZES.tile` en teléfono.
- **Servidor:** 5.9 GB libres antes, 6.7 GB al final (91 %). No se borró ninguna imagen.
- **Pendiente:** `rebuild-and-push.ps1` sigue con `terror` por omisión: compilar la tienda con `feriapuebla`. Otra sesión subirá la
  tienda desde main completo. Las reglas nuevas para la IA que escribe páginas esperan a la api.
- Web: en producción. API: pendiente. Android e iOS: sin cambio; textos limpios al subir la api. Referencias: ninguna aplica.

## 24-12-2026 08:12–10:40 UTC (claude, nube): la app del público es ExperienceBT y cada cuenta ve lo suyo, en main sin publicar

- **Adam:** la app «no es Experience», se ve rosa como si fuera de la Feria, y al entrar con cuenta administrativa salió un perfil de
  comprador. Pidió revisar cada tipo de cuenta y estandarizar. De las maquetas 8 y 9: buena dirección, «un 5 de 10».
- **App (Android e iPhone):** casco propio con Inicio, Buscar, Mis boletos y Cuenta, y los eventos de todos los clientes. El color del
  cliente solo aparece dentro de su evento. Cuenta enseña el puesto, sus eventos y las secciones del panel que ese puesto abre. La app
  de un solo cliente (marca blanca) no cambió.
- **API:** `GET /marketplace/events`, `POST /orders/recover/app`, `POST /devices/app`; permisos corregidos por tipo de cuenta. `ADMIN` es de
  un cliente; solo `SUPER_ADMIN` opera la plataforma. Un solo nombre por puesto: `packages/shared/src/roles.ts`.
- **App del equipo:** un comprador o un artista ya no ve eventos; se le dice cuál es su app.
- **Sitio corporativo:** `/ayuda`, `/privacidad` y `/terminos`. Son borradores: Adam debe revisarlos.
- **Taquilla y web:** la taquilla dice por qué una cuenta no puede vender y ya no la deja a medias; `/cuenta` sin factura de prueba y con
  enlace al panel para el equipo (`isWorkRole` en `roles.ts`).
- **GitHub:** Android en `mobile-public.yml`, iPhone en `mobile-public-ios.yml`; las capturas quedan en el borrador de release «capturas-app».
- **Falta:** «súbelo» de Adam. Orden: API y corporativo, prender «Mostrar en la app» por cliente, versiones nuevas a las tiendas.

## 24-12-2026 08:24–09:25 UTC (claude, nube): los 79 recintos del catálogo en 3D con una frase, en main sin desplegar

- **Adam:** «hazlo con los 79 con la API y así dime cuántos gasta en cada uno y enséñame cómo quedó», con un pedido corto
  («hazme este mapa en 3D realista») y que a cualquiera del sistema le salga igual de bien.
- **Flujo:** el chat de «Recintos» del panel detecta el pedido (`venue-catalog/vista-3d.ts`), manda nombre, lugar, aforo y zonas
  del plano a la IA (`ai-studio/map/map-ficha.ts`, Haiku 5.5) y el motor dibuja con la plantilla. Se guarda como plano apagado
  «Vista 3D»; el panel la enseña en `Vista3D.tsx` con lo que gastó. Al cambiar el plano se vuelve a dibujar sin gastar.
- **Plantillas nuevas:** `ruedo` y `foro` (antro, nave, azotea); explanada con parque, plaza, estacionamiento, playa, hacienda y
  pista aérea. Todas toman el tamaño del aforo.
- **Reglas sin IA** para lo que Haiku falla: colores por ambiente si no los da (11 de 79), palcos arriba, porterías a su lado,
  concierto si se venden lugares en el ruedo, y al aire libre si es «arena» sin nadie sentado.
- **Gasto real medido (segunda corrida, 79 de 79 sin error):** US$0.0207 en total, US$0.00026 por recinto (de 0.00007 a 0.00075),
  con las instrucciones en caché. Un mapa suelto, sin caché: unos US$0.0005. Primera corrida: US$0.0204; pruebas: US$0.0026.
- **Repetir:** `apps/api/src/cli/recintos-3d.ts`. En la PC: `C:\dev\temporal\mapas79\corrida` (`resultado2` es la buena).
- **Pruebas:** motor (5 smokes), api venue-catalog y ai-studio 146/146, tsc de venue-stage y panel limpio. Se vieron los 79 dibujos.
  No se pasó el capataz al panel.
- **Falta:** «súbelo» de Adam (api y panel) y su visto bueno para guardar las 79 vistas en producción. Las apps instaladas no
  conocen `ruedo`, `foro` ni los paisajes: necesitan versión nueva antes de publicar eventos con ellos. Aforo dudoso:
  Universidad Interamericana (51,000).

## 24-12-2026 09:05–09:27 UTC (claude-code, PC de Adam): últimos detalles de las rutas y subida solo de tienda, sin desplegar

- **Adam:** sin mensaje nuevo; encargo del asistente del proyecto. **Nada se subió a producción:** falta su «súbelo».
- **Arreglos:** en el teléfono las tres rutas llevan el botón de boletos en la cabecera y la barra fija de compra aparece cuando
  ese botón sale de la vista (ya no tapa texto al abrir). En monitores de 2100 px o más la foto lleva orilla marcada y a los
  lados va ella misma desenfocada (`arteOrillas`).
- **Fotos rotas, matiz de la entrada de las 07:00:** medido en la portada de producción de pruebapayasos y prueba-noche. Salen
  rotas con densidad 1 entre 768 y 1200 px de ancho (también 768 a 1.25 y 1.5, y 390 a densidad 1). Se ven bien de 1201 px en
  adelante y en las densidades reales de teléfono y tableta probadas (360–430 a 2x y 3x, 820 y 1180 a 2x): ahí el navegador
  elige el archivo original. O sea: ventanas medianas en computadora, no el teléfono ni el Chrome de Adam (1536 a 1.25).
- **Capataz, una ronda más** (11 pantallas, informes `ebt-rutas-*-local/2026-12-24_0308`): pruebapayasos **7.9** (0 bloqueos, 1
  grave, 29 menores) y prueba-noche **6.9** (1 bloqueo, 10 menores). Por página, recalculado con la misma fórmula: payasos
  portada 9.2, evento 8.9, cómo llegar 9.5, preguntas 9.5; noche portada 6.9, evento 6.9, cómo llegar 9.8, preguntas 9.7.
  - El bloqueo de noche lo metió esta ronda: el fondo desenfocado pedía la foto del cliente por una dirección que da 404. **Ya
    corregido (`fotoChica`) y comprobado sin fotos rotas, pero no se volvió a pasar el capataz**; sin ese hallazgo la fórmula da 9.4.
  - El grave de payasos a 360 px no son bloques pegados: compara la barra fija con la tarjeta que sigue bajo la pantalla. El hueco
    real sobre la tarjeta es de 32 px. No se movió nada para esquivarlo ni se tocó el calificador.
  - Las «imágenes pesadas» son de la prueba local: el optimizador de fotos del cliente solo se activa con dirección `https`.
  - Quedan: fotos del cliente de 1920 px (no se inflan), secciones sin foto, ritmo desparejo, `/evento` de 8 pantallas a 360.
- **Láminas para Adam:** `.ai/maquetas/rutas-ia-1224-evento.jpg` y `.ai/maquetas/rutas-ia-1224-como-llegar-preguntas.jpg`.
- **Subida solo de tienda, preparada:** copia desechable `C:\dev\temporal\ebt-tienda-1224` = `fd93fde` + `apps/web` y
  `packages/shared` de 19e88bb, ee512de8 y este commit; aplicó sin conflictos y no trae lo de otras sesiones. tsc limpio, compila,
  shared 92/92, tienda 2/2. Con los datos de la API de producción (solo lectura): 48 vistas de los dos eventos sin fotos rotas ni
  horas cortadas, así que **la API no hace falta** para verse bien. Feria igual a producción (alto y texto) en 12 vistas.
  Falta armar la imagen de Docker: Docker Desktop está apagado y no se probó.
- **Ojo al compilar:** `rebuild-and-push.ps1` trae por omisión `terror.experiencebt.com.mx`, que ya no existe en el DNS; con eso las
  fotos de clientes salen rotas. Usar `-ApiPublicBase https://feriapuebla.experiencebt.com.mx`, como la imagen actual.
- **Trampa local:** con `NODE_USE_SYSTEM_CA=1` (así está esta PC) Node rechaza el certificado de producción; arrancar `next start` con
  `env -u NODE_USE_SYSTEM_CA`.
- **Servidor (solo lectura, 09:05 UTC):** 89 % usado, 8.3 GB libres. La imagen de tienda ocupa hasta 1.6 GB; cabe, y el respaldo es
  otra etiqueta de la imagen actual (`fd93fde`), que no ocupa más. No se borró nada.
- Web: hecho, sin desplegar. API, Android e iOS: no aplica en esta ronda (solo dibujo de la tienda). Referencias: ninguna aplica.

## 24-12-2026 07:00–09:15 UTC (claude-code, PC de Adam): rutas interiores y textos de las páginas con IA, en main sin desplegar

- **Adam:** «continua donde te quedaste» (sobre el trabajo del 17-12). El encargo pidió no desplegar ni regenerar páginas:
  falta su «súbelo». Clon: `C:\dev\temporal\ebt-rutas-ia-1224`.
- **Del 17-12:** su copia `ebt-deploy-20261215` ya no existe; se recuperó de la conversación y se portó a mano solo lo que
  seguía faltando, sin tocar la portada, el arte ni el encuadre del 20/21-12.
- **Rutas (ee512de8):** `/evento`, `/como-llegar` y `/preguntas` abren con foto a sangre como la portada (la de su tarjeta de
  «Conoce más» o una del cliente), atajos y pasos en tarjetas con foto, galería en `/evento` y cierre con foto. Banco: 40 fotos
  de 3200 px (circo tiene 8). Las del banco llevan texto alternativo «imagen ilustrativa».
- **Textos** (`packages/shared/src/ficha-limpia.ts`): horas del programa completas («Antes», no «Antes de tu»), fuera pasos y
  preguntas sin dato, y cada boleto solo con sus beneficios. Se aplica al validar lo que escribe la IA, en la API al publicar la
  página (también les llega a las apps) y en la tienda, así que las fichas guardadas salen limpias sin regenerarlas.
- **Falla en producción encontrada:** las fotos del banco dan 404 en `/_next/image` (tarjetas de «Conoce más», banda y cierre).
  El optimizador las pide por dentro sin dominio y `middleware.ts` respondía 404. Reproducido en local con `-H 0.0.0.0` y
  corregido (`auto-banco/` fuera del matcher, con prueba). Para auditar en local, arrancar siempre con `-H 0.0.0.0`.
- **Pruebas:** shared 94/94, ai-studio 117/117, tienda 2/2, tsc de shared y tienda limpio. En la API quedan 10 errores de tsc,
  todos en `map-studio.spec.ts` y `page-studio.spec.ts`, que no se tocaron. Feria local contra producción: mismo alto y mismo
  texto a 1366 y 390.
- **Capataz** (portada y 3 rutas, 11 pantallas; tope de 3 rondas agotado): pruebapayasos 0 → 6.1 y prueba-noche 0 → 8.4. **No
  llega a 10.** La nota de «antes» es de producción e incluye fallas de compra por ser borradores. Queda: texto a medias bajo la
  barra fija de compra en `/como-llegar` a 390 y 430 (2 bloqueos), foto que se funde con el fondo en monitores de 2560 y 3440
  (noche), un hueco de 7 px en la portada a 360, y fotos del cliente de 1920 px.
- **Capturas:** `C:\dev\datos\capataz\ebt-rutas-ia-1224` (`antes`, `despues`, `feria`).
- **Pendiente:** «súbelo» de Adam para api y tienda (worker si comparte imagen; sin migraciones de este cambio) y revisar antes el
  disco del servidor (95 % el 21-12). Otra sesión tiene sin commit en `ebt-bitacora-1220-ola3` su propio banco a 2560 px y
  cambios en `photo.ts`: chocan con esto; no se tocaron.
- Web y API: hecho. Android e iOS: sin cambio de código; reciben los textos limpios por la API al desplegarla.
- Referencias: ninguna aplica (se reutilizó la portada ya aprobada).

## 24-12-2026 08:15 UTC (claude-code, nube + PC de Adam): revisión de la pasarela, solo lectura

- ExperienceBT: cobro real encendido, api sana, 0 errores de CentumPay en 24 h. Un pago completado (a7b5fd31, $1); ningún
  cobro confirmado quedó sin orden o sin boletos. Su boleto no salió por correo: se pagó antes de encender Brevo.
- Black Ticket: `CENTUMPAY_LIVE=0` desde el 21-12 02:06 UTC (respaldo `.env.antes-apagar-cobro`); no hay motivo anotado. No
  se tocó. Ningún pago con tarjeta completado ahí.
- Guía `docs/CENTUMPAY-SERVIDOR.md` al día (bfedce1): `item_price`, `checkout_options` y que `token_status` no da monto.
- Pendiente de Adam: confirmar que el cargo fue de $1 (portal de CentumPay o banco) y decir si se borran
  `ebt-api-copia`, `ebt-copia-db` y `ebt-copia-redis`, que guardan una copia de los datos.

## 21-12-2026 16:43–18:05 UTC (claude-code, PC de Adam): todo desplegado, TestFlight y Play interno

- **Adam:** «Si todo si» (16:43: el revisor no cuenta fotos tapadas por la barra de compra, ubicación exacta del Centro
  Expositor, y TestFlight aunque falte para el 10) y «Ya ve desplegando todo porfa» (16:51).
- **En producción:** API, tienda y panel `fd93fde`; taquilla `2d054f7`. Worker sin cambios. Sin migraciones nuevas.
  Regreso: `experiencebt-{api,feria-web,admin,taquilla}:rollback-20261221-todo`. Respaldo de la base:
  `/opt/experiencebt/backups/ebt-db-20261221-1655-predeploy-todo.dump`. Disco del servidor al 95 % (4 GB libres).
- **Probado en vivo:** Feria (portada, boletos, cuenta, entrar), compra del evento de $1 hasta la pantalla de CentumPay
  sin pagar, pantallas de entrada de panel y taquilla, contraseña falsa rechazada (401). **No probado:** entrar con
  cuenta real, Google, panel y taquilla por dentro en producción.
- El «Tenant not found» cada 30 s en la API es la revisión de salud del contenedor de la tienda, que entra por 127.0.0.1.
- **Ubicación:** «Centro Expositor de Puebla» quedó en 19.0572829, -98.1797602 (predio en OpenStreetMap). Valor anterior
  en `C:\dev\datos\respaldos-ebt\venue-centro-expositor-20261221.json`.
- **Apps del público:** TestFlight 1.0.0 (1009) y Play pista interna, ambas desde GitHub.
  A Adam no le aparecía: el build estaba válido pero la app no tenía grupos. A las 17:50 UTC se creó por la API el grupo
  interno «Equipo interno» (todas las versiones) con el Apple ID de la cuenta; quedó invitado y el build «en prueba».
- **Taquilla:** cortes, recibos y boletos impresos salían como «Casa del Terror» (valor por omisión de la imagen). Ahora la
  marca sale del dominio (`marcaImpresa` en `apps/taquilla/lib/surface-brand.ts`).
- **App del equipo (Android e iPhone), en main, sin subir a tiendas:** cifras completas, hora y batería legibles, estados,
  auditoría, pagos y zona horaria en español, y un enlace a otro módulo con el evento abierto ya lo abre. Las capturas de
  cada pantalla se hacen solas en GitHub (`apps/mobile-native/capturas/`) con una API de datos inventados.
- **Tienda, en main, sin desplegar (19e88bb):** un evento en borrador ya no ofrece «Comprar» ni da error en `/boletos`
  (`storeSalesOpen` en `apps/web/lib/sales.ts`) y el contador del pago ya no empalma los números. La tienda no tiene
  pruebas automáticas; se comprobó compilada en local con un evento en borrador y uno publicado.
- **Pendiente:** Adam prueba Google y el 3D en su iPhone y decide sobre el disco; calificar de nuevo los eventos de
  prueba; capturas de la app del equipo en iPhone; venta de taquilla y transferencia en pantalla.

## 21-12-2026 14:50–15:05 UTC (claude-code, PC de Adam): app del equipo con íconos 3D y transferencias probadas

- App del equipo (`apps/mobile-native`): módulos, pestañas y accesos rápidos con la familia 3D del panel, en Android e
  iPhone (21 íconos, versión oscura porque la app es oscura). La correspondencia módulo → ícono está en `ModuleCatalog`.
- **El iPhone del equipo nunca había compilado**: había nueve pantallas provisionales duplicadas (`FeatureStubs.swift`) y
  dos archivos `PosModels.swift`. Se quitaron, y se escribió lo que faltaba de la consola de plataforma: raíz con cinco
  pestañas, Órdenes con detalle y reembolso, Liquidaciones, Reportes, Auditoría y Más. Compila en GitHub (c34053d).
- Transferencia de boletos probada contra la API local con base real desechable (`C:\dev\temporal\ebt-1221-logs\transfer.mjs`):
  19 comprobaciones bien. Quien no es dueño no envía, otra cuenta no acepta, el código viejo muere al aceptar, el QR
  nuevo solo lo ve quien recibió y una transferencia cancelada no se puede aceptar. No se probó en pantalla.
- GitHub en verde con c34053d: Android (pruebas y APK) e iPhone del equipo. Se quitó `setup-android@v3` y el revisor de Swift
  ahora comprueba cada módulo dentro de su pantalla. Nadie ha abierto todavía esta app con sesión: falta mirarla en pantalla.
- Sin cambios en el servidor ni en tiendas.

## 21-12-2026 14:00–14:50 UTC (claude-code, PC de Adam): defectos reales de la tienda y butacas sin tapar

- Tienda: en teléfono un botón tapaba las zonas del plano 2D (ya no sale con el plano); «Dos funciones» lleva foto y
  horarios grandes; la frase llena su espacio; el título de la página siempre lleva el nombre del evento; en monitores
  de más de 1920 px el cierre va enmarcado (a todo lo ancho la foto se estiraba).
- Apps: «Ver toda la zona» tiene su propio renglón (77c6486). Android compila y pasa sus pruebas; iPhone, corrida 69.
- Corrida 68 en verde. Capturas de Android revisadas en claro, oscuro, teléfono chico y letra al 200 %.
- Calificación: Feria 10 automático. Eventos de prueba antes de esta ronda: 6.9, 8.4 y 8.5. Avisos `imagen-se-funde` a
  430 y 844 px revisados con captura en 4 fotos: las corta la barra de compra o el encabezado, no la foto. El calificador no se
  tocó; aceptar la excepción o ajustar la medición es decisión de Adam.
- La sede de la Feria no tiene coordenadas en producción: por eso el mapa de Android enseña varios puntos. Con ellas sale
  un solo pin. Es dato de producción: pedir el sí de Adam.
- La PC se quedó sin memoria varias veces (servidores de otras sesiones de Black Ticket): si Chrome da
  `ERR_INSUFFICIENT_RESOURCES`, esa calificación no vale; repetir.

## 21-12-2026 12:00–14:00 UTC (claude-code, PC de Adam): tienda, Tu día, Cuenta y arte con IA

- Decisión de Adam: «Si adelante» (12:00 UTC) a las cuatro maquetas. Nada en el servidor ni en tiendas de apps.
- API: la IA lee cada imagen una sola vez (`apps/api/.../ai-studio/page/arte.ts`; caras, cartel o foto, punto central) y
  el encuadre viaja en el fragmento de la URL (`packages/shared/src/encuadre.ts`). Eval 16/16, ≈US$0.00036 por imagen.
- Panel «Arte del evento»: capataz 10/10 automático y a ojo (informe `ebt-panel-arte-1221\2026-12-21_0712`).
- iPhone: corrida 67 de GitHub verde; capturas revisadas (16 Pro, SE, oscuro, letra 200 %). Android: 104 pruebas bien;
  corrida 68 en curso. Sin probar: entrar con Google de verdad, aceptar un envío real y que llegue el aviso.
- Tienda: portada a sangre, recinto 3D ancho y compra en teléfono. Feria y `/boletos` en 10 automático; los tres
  eventos de prueba siguen abajo de 10 (ver el siguiente bloque o los informes `ebt-tienda-*`).
- Falla corregida: «escenario» contiene «cena» y un concierto salía con fotos de gala; un festival familiar, de circo.
  `inferScene` ahora busca palabras completas y pesa más el nombre (`scene.spec.ts`, 6 casos).
- Para calificar la tienda local: `proxy-web3.mjs` (3998 → 3999) simula la venta de los eventos en borrador; con el puente
  viejo `/boletos` da «No pudimos cargar» y salen bloqueos falsos.
- Pendiente: llegar a 10 en los tres eventos de prueba, revisar Android de la corrida 68, TestFlight/Play a 10 y
  desplegar solo con el «súbelo» de Adam.

## 21-12-2026 10:15–10:25 UTC (claude-code, PC de Adam): iPhone revisado con las capturas de GitHub

- Corrida 50770270356 en verde. En iPhone 16 Pro y SE, Comprar y Mis boletos se ven como en Android. El 3D sí abre: el registro
  marca «listo» entre 4 y 9 s en el simulador; antes la captura se tomaba demasiado pronto. Falta verlo en un iPhone real.
- Corregido después de verlo: en iPhone claro el 3D llega hasta arriba, el folio del boleto es más grande y «Tu compra» no parte
  el folio con letra gigante. En las dos apps «Lugares» dice «Subtotal»; en Android la zona ya muestra el total con cargos.
- Pendiente: ver esos arreglos en las capturas de iPhone, Info y Cuenta (esperan el sí de Adam), calificación con capataz y TestFlight.

## 21-12-2026 08:35–09:20 UTC (claude-code, PC de Adam): Comprar y Mis boletos rehechos en las dos apps

- Zona, Lugares, Pagar, lista de Mis boletos, boleto abierto y «Tu compra» según las maquetas aprobadas (07:42 UTC, «Va pues continúa
  implementando ya en código las cosas»). Android: compila, 95 pruebas pasan y se revisó en el emulador (claro, oscuro, 360×640 y letra
  al 200 %). iPhone: solo revisado de sintaxis en la PC; falta que GitHub lo compile y ver sus capturas.
- El recinto 3D pasa al plano si no abre en 25 s. Las capturas de iPhone le dan 40 s y guardan un registro `recinto3d.txt`.
- No está en las apps porque la API no lo trae o no existe: puerta de entrada, hora de puertas, quién envió el boleto, Apple Pay.
- Corregido después de verlo: las butacas abren al tamaño del dedo y sobre los lugares libres; «Mis boletos» ya no se corta en 360 dp.
  Visto en el emulador. La foto que faltaba en el boleto y en «Tu compra» era la captura, tomada antes de que cargara.

## 21-12-2026 08:15–08:35 UTC (claude-code, PC de Adam): recintos en la tienda y maquetas por aprobar

- Tienda (en main, sin desplegar): los recintos abren con la foto del evento en la pantalla del escenario. Al sentarse, la
  vista ocupa todo el cuadro; en el plano los nombres se leen siempre, la cancha es verde y las mesas dicen «Lugar en mesa».
  Visto en 390 y 1366 con los eventos de ejemplo, usando recintos de prueba.
- **Por aprobar, sin programar:** tienda web, Info («Tu día»), Cuenta y estudio de arte con IA. Imagen
  `.ai/maquetas/maqueta-7-tienda-info-arte.jpg`, fuente en `.ai/maquetas/fuente/`, y página privada
  https://claude.ai/artifact/6wbatW8yBCmMi3z1Y6ssvc.
- iPhone con íconos (corrida 50748416315) revisado: Inicio, Info y Cuenta se ven bien armados. Pendiente: en el
  simulador el recinto 3D se queda en «Preparando el recinto»; hay que confirmarlo en un iPhone real. Cuenta repite el
  ícono de información en todas sus filas; se corrige con la maqueta nueva.

## 21-12-2026 07:45–08:15 UTC (claude-code, PC de Adam): seis recintos 3D y la IA que los elige

- Adam: 07:42 «Va pues continúa implementando ya en código las cosas». Lo no visto (Info, Cuenta, tienda web, estudio
  de arte) se enseña antes. Nada sube al servidor sin su «súbelo».
- Recintos: feria, explanada, auditorio, estadio, salón con mesas y coliseo. La geometría que se vende vive en
  `packages/venue-engine/src/plantillas/{comun,coliseo,recintos}.ts`; la escena, en `packages/venue-stage/src/recintos/`.
  Diez centros: feria, concierto, futbol, básquet, box, obra, orquesta, conferencia, infantil y banquete.
- IA (`ebt-mapa-evento`, Haiku): elige `shape`, `centro` y `colores`; la luz de tarde o noche sale de la hora del evento
  en México. Un centro que el recinto no admite se cambia solo. 11 eventos inventados: recinto bien en los 11, unos
  1,650 tokens cada uno (el circo va a palenque, que sigue con el visor de antes).
- Panel: opciones «Feria con juegos y puestos» y «Salón con mesas»; se quitó «Arena» de la lista (los mapas ya hechos siguen).
- Pruebas: humos del motor (nuevo `smoke-recintos.cjs`), tsc de motor, escena, panel y tienda, y jest del mapa (15/15).
  Falta: teléfono real, fluidez del estadio dentro de la app y el capataz.
- Comprar y Mis boletos de las apps van en paralelo, todavía sin commit (`apps/mobile-public/android` e `ios`).

## 21-12-2026 06:56–07:45 UTC (claude-code, PC de Adam): íconos puestos y coliseo 3D en vivo

- Adam: 06:56 «Exactamente, ahora comienza.» (íconos y coliseo). 07:36 «Si» a hacer los otros cinco recintos con ese
  nivel: estadio, auditorio, explanada, feria y salón con mesas. Nada sube al servidor sin su «súbelo».
- Íconos 3D: e7ff8af (Android y iPhone) y 8d9b481 (tienda, panel y taquilla). La corrida de iPhone sigue en GitHub.
- Coliseo: la geometría vive en `packages/venue-engine/src/plantillas/coliseo.ts` y la usan el mapa que se vende y la
  escena (`packages/venue-stage/src/coliseo/`). El mapa lleva `venue.plantilla` (la ficha); si falta, se abre el visor
  de antes. Centros: básquet, box y concierto.
- La IA (`ebt-mapa-evento`, Haiku) solo agrega `centro` y `colores`. Medido con 6 eventos inventados: 6 de 6 bien,
  entre 1,467 y 1,879 tokens cada uno.
- Página privada para moverlo en el teléfono: https://claude.ai/artifact/GNmZBKfWmFxUZC1zF23rYD. Se genera con
  `node packages/venue-stage/embed/construir.mjs --demo <archivo.html>`.
- Pruebas: humos del motor, tsc de motor, escena, panel y tienda, y jest del mapa (7/7) en verde; Android compila.
  Falta verlo en un teléfono real y dentro de las apps. El emulador, sin tarjeta de video, no alcanza a pintarlo.

## 21-12-2026 06:25–06:55 UTC (claude-code, PC de Adam): íconos 3D y plantillas de recintos, por aprobar

- Adam (06:29): «Mejora por muchísimo los iconos de todos los módulos… y el 3D aún más… súper automatizado con AI… sin
  necesidad de muchos tokens… varias plantillas… internas del backend, que no se vean… jale como de esas plantillas y
  empieza a generar la maqueta pero personalizada». Sigue en pie «enséñame antes de construir»: nada de esto está en
  la app, la tienda ni la API.
- Láminas: `.ai/maquetas/maqueta-4-iconos.jpg`, `maqueta-5-plantillas-3d.jpg`, `maqueta-6-ia-plantillas.jpg`, y en la
  página privada de maquetas. Se generan con `.ai/maquetas/fuente/` (Blender 5.3):
  `blender -b -P iconos.py -- <carpeta absoluta> claro,oscuro` y
  `blender -b -P recintos.py -- <salida.png> par/<nombre>.json 1600 1000 56`. `arte.py` hace el arte de muestra; correr
  un recinto a la vez (la tarjeta de video se queda sin memoria con dos).
- Diseño propuesto: 24 íconos de una familia; seis plantillas (coliseo, auditorio, estadio, explanada, feria, salón). La
  IA solo llena la ficha (plantilla, centro, colores, lleno, zonas, arte). Falta probar la versión ligera en teléfono:
  primero el coliseo, antes de seguir con las demás.
- Gasto medido en la Puerta IA (promedios): `ebt-mapa-evento` 1,467 tokens y 0.0003 USD (3 peticiones);
  `ebt-mapa-plano` con Sonnet 4,523 tokens y 0.0129 USD (207). El mapa por indicaciones ya elige forma y zonas con Haiku.
- iPhone: `TarjetaSede` estaba repetida y no compilaba; corregido en 3fd5d3a, compilando en GitHub. Android en verde.
- Pendiente: que Adam apruebe o corrija íconos, plantillas y las maquetas de Comprar, Mis boletos y coliseo. Quedó una
  carpeta mía `C:\ic` (24 imágenes de prueba) que el equipo no me dejó borrar.

## 21-12-2026 03:50–06:25 UTC (claude-code, PC de Adam): nueva vara, 3D, Inicio nuevo y maquetas

- **Método nuevo (Adam, 06:13):** «enséñame antes de construir lo que construirás». Ningún módulo se construye sin maqueta
  aprobada por él (claro y oscuro).
- **Vara (Adam, 05:14–05:17):** todo está «como al 2 de 10»; superar a las apps de NEXARA y ARTA, 3D nítido y natural, y que la IA
  deje el arte bien encuadrado por dispositivo desde el inicio. Basarse en los 4 eventos de ejemplo; no tocar el de Daniel
  Boaventura (es de Black Ticket). «Por supuesto» a TestFlight y Play interno cuando las apps lleguen a 10.
- `bb3b0a5`: recintos 3D rehechos, arte del evento por omisión en web, Android, iPhone y API; si la API no responde, la tienda ya
  no enseña la página de otro evento (`SinFicha`). Sin desplegar.
- `df9a5b9` y `a71381e`: Inicio nuevo de las apps (saludo, un cartel, mosaico, «Lo que sigue», barra flotante). Android visto en el
  emulador `ebt_phone`; iPhone sin ver. Espera la opinión de Adam.
- Maquetas enviadas a Adam 06:24: `.ai/maquetas/` (Comprar, Mis boletos, coliseo). Fuente en
  `C:\dev\temporal\ebt-3d\maq\maq.mjs`. **Sin aprobar, sin construir.**
- Producción: taquilla 5b00dd4 (vuelta atrás `rollback-20261221`), API 963bd96, tienda 9f73eb2, panel 623a051.
- Diseño del encuadre por IA (sin construir): guardar por imagen si es foto o cartel y su punto de interés, y mandarlo pegado a la
  dirección (`#foco=62,30&tipo=cartel`) para que tienda, panel y apps recorten igual, sin migración.
- Pendiente: visto bueno de Adam; maquetas de Info, Cuenta, tienda web y estudio de arte; revisar capturas de iPhone; probar entrar
  con Google y transferir de punta a punta; desplegar tienda y panel cuando lleguen a 10.

## 21-12-2026 03:10–03:50 UTC (claude-code, PC de Adam): llaves de Google y Apple, API nueva

- Adam: «Crea las llaves y súbelas al servidor» (03:18) y «Si has ambas porfa a mi nombre y lo de la API» (03:41, política de
  datos de Google y subir la API). Llaves fuera de git; notas en `C:\dev\secrets\experiencebt\google-apple-login.md`.
- Apple: capacidad activa en el App ID `mx.experiencebt.boletos`; permiso agregado en `project.yml`. Google: app en modo
  Prueba, solo entra el correo de Adam.
- Producción: API `experiencebt-api:963bd96` (`414a2ed44303`); vuelta atrás `experiencebt-api:rollback-20261221b` (63cb243).
  Respaldo de la base en `C:\dev\datos\respaldos-experiencebt\20261221-google`. Sin cambios de base. El compose del servidor no
  pasaba las variables nuevas: agregadas. La API pública dio 404 unos segundos al reiniciar; después 200.
- Verificado: `/auth/oauth/providers` da google y apple; el inicio lleva a «Selecciona una cuenta» de Google sin error.
  Falta de punta a punta: la tienda publicada (9f73eb2) usa el camino viejo; se arregla al publicar la tienda nueva.
- Taquilla (local): total tapado por la barra, letra del corte y textos; 10 automático en 360–1366 y tableta. Tienda en curso.
- iPhone (39a3793): capturas revisadas, nada encimado. Mapa 3D sin ver: la muestra abría el evento sin zonas; corregido en
  963bd96. Inicio y «Tu acceso» sin foto ya no dejan bloques vacíos.
- Pendiente: ver el 3D en iPhone, tienda a 10 y publicarla, publicar la app de Google para todos, TestFlight y Play.

## 21-12-2026 00:11–03:00 UTC (claude-code, PC de Adam): API y panel en producción; apps rehechas (3D, lugares, búsqueda, transferir); Google/Apple en código

**Adam:** «Si todo» (00:11, desplegar API y panel y arreglar Entrar) · «vamos en un 5, busca llegar a 10 en las 3 y en todas sus
funcionalidades» (00:28) · «continúa igual, métele mucho a las apps… están horribles… todo encimado, sin mapas 3D… intenté entrar
con Google y falló» (01:41) · «En la web y la de las apps igual debe funcionar» (01:44). Prioridad: **apps primero**, luego tienda,
panel y taquilla.

- **En producción:** API `experiencebt-api:63cb243` y panel `experiencebt-admin:623a051`; regreso con las etiquetas
  `rollback-20261221`. Respaldo de la base antes de subir: `C:\dev\datos\respaldos-experiencebt\20261221-panel\`. La tienda sigue en
  `9f73eb2` y la taquilla como estaba. **Lo de abajo está en main y NO desplegado.**
- **Google fallaba** porque el servidor no tiene llaves de Google y el regreso no estaba registrado; con multicliente cada tienda
  pedía su propio regreso. Rehecho (`7539706`): un solo regreso en `OAUTH_PUBLIC_API_URL` + `/auth/oauth/<proveedor>/return`,
  estado firmado, boleto de un uso con PKCE; las apps vuelven por `<appId>://cuenta`; Apple nativo en iPhone.
  **Faltan llaves** (Adam debe aprobarlo nombrándolas): cliente web de Google con regreso
  `https://admin.experiencebt.com.mx/api/v1/auth/oauth/google/return`; variables `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `OAUTH_PUBLIC_API_URL`, `APPLE_AUDIENCES`; «Sign in with Apple» en los App ID y después el entitlement en `project.yml`.
- **Mapa 3D en las apps** (`afaacc6`): la escena de la web empaquetada en un archivo. Se rehace con
  `node packages/venue-stage/embed/construir.mjs`. En Android no se dibujaba: la vista sin `MATCH_PARENT` deja la página en 0 de alto.
- **Lugares numerados:** abre acercado al tamaño del dedo, «Escenario» rotulado, ocupados visibles, «Ver toda la zona».
- **Diseño** (`2d25897` y el siguiente): texto debajo de las fotos, no encima; una sola letra; íconos de color; tarjeta de
  Comprar limpia (fuera el plateado con muescas); botones con letra blanca; todo termina antes de la barra de gestos.
- **Buscar** en la cartelera y **transferir boletos** (enviar por correo, cancelar, aceptar con código, QR en la cartera).
  Los recibidos se guardan como orden `TR-<id>` sin llave de compra. API nueva: `GET /tickets/transfer/received-passes`.
  Dos huecos cerrados: la lista devolvía el código del boleto (quien lo envió podía ver el nuevo) y enseñaba recibidas a
  correos sin comprobar. Falta en la web: quien recibe no ve su QR en `/cuenta`.
- **Calificaciones:** apps 5/10 al empezar (sin nota nueva todavía); tienda Feria 10 automático en 4 anchos, cliente de prueba 5.2;
  taquilla 9.7/5.3/9.3 por pantalla; panel 5.4, con pantallas en 0. Nada de esto sube a producción sin su 10.
- **Pruebas:** Android unitarias y ensamble en verde; API de transferencias 5/5. iPhone solo se compila en GitHub.
- **Emulador propio** `ebt_phone` (puerto 5584) para no usar el de otros proyectos.

**Pendiente:** compilación de iPhone, rondas del capataz de las apps, TestFlight y Play interno, llaves, tienda, panel, taquilla.

## 20-12-2026 22:42–23:20 UTC (claude-code, PC de Adam): menú del teléfono rehecho y tienda 9f73eb2 en producción (capataz 10/10)

- **Adam (tarjeta 22:41):** «Arreglar menú y luego subir»; antes (21:28) «si súbelas todo súbelo y continúa».
- **Cambios en main 9f73eb2** (sobre e7c6f3c y 5782b0a):
  - `components/SiteHeader.tsx`: Esc cierra el menú, se cierra al cambiar de página, `overflow: hidden` en `<html>` mientras
    está abierto, `aria-expanded`/`aria-controls`, etiqueta «Cerrar menú».
  - `SiteHeader.module.scss`: hasta 1100 px el menú es una hoja bajo el encabezado de `100dvh - 64px` (`absolute`, no
    `fixed`: el blur del encabezado vuelve a `fixed` relativo a él), renglones de 56 px, letra de 18 px, barra del acento
    en la página actual, sin animación con movimiento reducido. **Antes, de 769 a 1100 px el botón no abría nada.**
  - `feria/FeriaHome.module.scss`: título del inicio 34/40/44 px (antes 48/64/72), línea clara 22/26/28.
  - `login/login.module.scss`: h1 de la tarjeta `clamp(32–44 px)` (igual que Ayuda y Boletos) y texto de 16 px (también en
    /login).
- **Capataz ronda 4** (local, /recuperar, /ayuda, /, /boletos × 11 anchos; informe
  `C:\dev\datos\capataz\ebt-recuperar-1220\2026-12-20_1645`): **10/10 automático**, 0 hallazgos. **A ojo 10:** menú abierto a
  375×812 en la PC y en producción (hoja de 748 px, 18 px, fondo quieto, Esc lo cierra). La captura de página completa
  de /recuperar sale muy alta por `min-height: 100vh` del capturador; en un teléfono real la tarjeta cabe en la primera
  pantalla.
- **Despliegue:** solo `web`. Imagen `experiencebt-feria-web:9f73eb2` (build args de la Feria, ver entrada de abajo) =
  `8df94c6f3467`. Respaldo: `experiencebt-feria-web:rollback-20261220-noche` = `553bb4fb03d8` (eb433b9). API (`3e1f05167706`)
  y panel sin tocar.
- **Smoke en producción:** /, /boletos, /ayuda, /recuperar y /login 200; ebt-web healthy sin errores en logs; en el
  navegador /recuperar con `prueba.menu.1220@example.com` → «Si hay compras con…» (y `POST /orders/recover` 202 por curl).
- **Disco del servidor:** 90 % (7.3 GB libres).
- **Volver atrás** (en `/opt/experiencebt`): `docker tag experiencebt-feria-web:rollback-20261220-noche
  experiencebt-feria-web:latest` y `bash scripts/remote-recreate.sh web`.
- **Notado, no tocado:** /login saca 2.5/10 en el capataz por defectos previos (botones tapados por «Mostrar» y por el aviso de
  invitado, 4 primarios en la primera pantalla, contraste de «o continúa con» y «TU CUENTA», enlaces de Términos sin
  subrayar). Siguen sin desplegar 0b13a52 (api) y 7fd03d0 (panel): esperan otro «súbelo» de Adam.
- Web: hecho. API y panel: no aplica (sin tocar). Android/iOS: la tienda web no les afecta.

## 20-12-2026 21:29–21:55 UTC (claude-code, PC de Adam): apps a TestFlight y Play; tienda NO desplegada (capataz 7/10)

- **Adam (21:28):** «si súbelas todo súbelo y continúa».
- **Apps (desde main 8068883):** iOS TestFlight 1.0.0 (1008) ✓ (run 50682384743; Apple solo avisa que desde abril 2027 pide
  SDK más nuevo); Android Play pista interna 1.0.0 ✓ (run 50682387171). Ya llevan push (FCM_* / APNs).
- **Tienda web: no se subió.** Imagen local `experiencebt-feria-web:cd23d6d` (build args `NEXT_PUBLIC_API_URL=
  https://feriapuebla.experiencebt.com.mx/api/v1`, `NEXT_PUBLIC_WEB_URL=https://feriapuebla.experiencebt.com.mx`, los mismos
  que la imagen en producción `553bb4fb03d8`). Capataz local (contenedor en :3999, informes
  `C:\dev\datos\capataz\ebt-recuperar-1220\`):
  - Ronda 1 (/recuperar, /ayuda, 8068883): 9/10. Arreglos en main **e7c6f3c**: enlace activo del menú con :hover/:active,
    borde de los campos `--ink-400` (≥3:1 en los tres temas; afecta también /login), h1 de la tarjeta `clamp(24–30 px)`.
  - Ronda 2: 9.5/10 (solo «Ayuda» sin respuesta en el teléfono: el menú cerrado era opacity 0 pero tocable). Arreglo en main
    **5782b0a**: menú cerrado con `visibility: hidden` (tampoco recibe tabulador).
  - Ronda 3 (/recuperar, /ayuda, /, /boletos, 2026-12-20_1550): **7/10**. Lo que queda ya estaba en producción y ahora se ve
    porque el menú es medible: menú del teléfono sin Esc, como cajita (29 % del alto, la meta es hoja de 80–100 %),
    letra de 14 px (meta ≥16), renglones de 44–47 px (meta 48–56) y fondo que se desplaza; inicio con h1 de 48/72 px
    (canon 22–44); /recuperar con h1 24 px y cuerpo 14 px contra 30/16 en las demás.
  - /login (ronda 2, informe 2026-12-20_1538): 2.5/10 por defectos previos (botones tapados, 4 primarios, contraste).
- **Tope de 3 rondas alcanzado** (regla sistemas-complejos §8): se paró y se preguntó a Adam si (a) rediseñar el menú del
  teléfono y la escala de títulos antes de subir, o (b) subir ya /recuperar con excepción (la versión nueva mejora lo que
  hay en producción).
- **Para subir cuando haya sí:** respaldo `docker tag experiencebt-feria-web:latest experiencebt-feria-web:rollback-20261220-noche`,
  cargar la imagen y `bash scripts/remote-recreate.sh web`; probar /, /boletos, /ayuda y /recuperar.
- Sin desplegar también, de otras sesiones: 0b13a52 (api, asistente en el panel), 7fd03d0 (panel), cacb87a (app iPhone).
- Web: pendiente (sí de Adam). Android/iOS: en prueba. API: sin cambios en esta entrada.

## 20-12-2026 21:30–21:45 UTC (claude.ai, proyecto Experience-bt): panel del asistente y cuenta entre teléfonos (en main, SIN desplegar)

- **Adam (21:28):** «si súbelas todo súbelo y continúa». La PC disparó TestFlight y Play desde 8068883 (runs 50682384743 y
  50682387171, ambos en verde: avisos push + asistente ya van en esas builds).
- **Panel del asistente por cliente** (0b13a52 API, 7fd03d0 panel): `GET/PUT admin/platform/clients/:orgId/assistant[/budget]`
  (solo SUPER_ADMIN): gasto del mes, tope propio del cliente (`settings.assistant.monthlyUsd`, 0 lo apaga solo para él) y
  «Preguntas que la FAQ no responde». En el panel: cliente → pestaña Contrato → «Asistente de la app» (`#asistente`).
- **Cuenta entre teléfonos (ola 3 §3.1):**
  - API 349cc7b: `GET /orders/mine` trae `host` (tienda del cliente) en cada compra. API 1219ef3: `POST /orders/claim`
    `{orders:[{publicId,token}]}` liga a la cuenta las compras que el teléfono ya tiene (la llave del enlace prueba que son
    suyas → `posOps.placedBy`); no toca compras ya ligadas a otra cuenta. Test `orders/order-claim.unit.ts`.
  - Android 5fb39dd: Info → «Tu cuenta», Mis boletos → fila y vacío «Entrar a mi cuenta». Entrar, crear, olvidé contraseña,
    traer compras, cerrar sesión, eliminar cuenta (pide contraseña). Refresh cifrado con Keystore (AES-GCM), access en memoria,
    renovación con candado (rota). Test `CuentaTest.kt`.
  - iPhone 3146343: lo mismo; sesión en el Llavero (`AfterFirstUnlockThisDeviceOnly`).
  - Cuentas sin correo confirmado solo ven lo comprado/ligado con su sesión. «Confirmar mi correo» manda el enlace de
    contraseña; al abrirlo el correo queda verificado y salen todas las compras hechas con él.
- **Pendiente:** «súbelo» de Adam para API + panel (sin migraciones). Luego builds nuevas de TestFlight/Play con la cuenta.

## 20-12-2026 21:18–21:26 UTC (claude-code, PC de Adam): llave APNs en el servidor, avisos de iPhone listos

- **Adam (19:46):** «guárdala y todo y súbela al servidor, para que esté protegida»; (21:16) «Ya me lo vi en Apple».
  Apple no deja crear otra llave APNs (máximo 2 por equipo); se reusa la existente.
- **Llave:** `AuthKey_8JBG8G5JT3.p8` («Agora UDLAP APNs», Sandbox & Production, equipo `AHNW9K8745`), **copiada** (no movida:
  la usa Ágora) de `OneDrive\Documentos\SOFTWARE\SECRETOS\agora-ios\` a `C:\dev\secrets\experiencebt\`. La otra
  (`3U672539N2`, NEXARA) no se tocó. No se revocó nada.
- **Servidor:** `APNS_TEAM_ID=AHNW9K8745` agregado al `.env` (copia previa `.env.bak-apns-20261220`);
  `deploy\cargar-llaves-push.ps1` puso `APNS_KEY_B64`, `APNS_KEY_ID` (y repuso `FCM_SERVICE_ACCOUNT_B64`; copia previa
  `.env.bak-push-20261220212333`) y recreó ebt-api con la misma imagen `3e1f05167706` (6cfe4cd). Secretos `FCM_*` de GitHub
  reescritos con los mismos valores.
- **Verificado:** ebt-api healthy, health 200, `PushSender.configured()` → `{"android":true,"ios":true}`. Logs: solo el aviso
  conocido de CentumPay. No se mandó ningún push real (falta un teléfono registrado con la app nueva).
- **Ojo:** APNs va a producción (`api.push.apple.com`, tema `mx.experiencebt.boletos`): sirve para TestFlight y App Store;
  una build de Xcode en depuración necesitaría `APNS_SANDBOX=true`.
- **Volver atrás:** restaurar `.env.bak-apns-20261220` en `/opt/experiencebt/.env` y `bash scripts/remote-recreate.sh api`.
- API: hecho. Android/iOS: servidor listo; falta probar con la app de TestFlight/Play.

## 20-12-2026 21:12–21:20 UTC (claude-code, PC de Adam): API de la ola 3 en producción (6cfe4cd), asistente encendido

- **Adam (21:11):** «Si sube la API nueva con el cambio». Antes (19:46): asistente «Encendido pero súbele créditos»; (19:55)
  que solo conteste de eventos y boletos y gaste muy poco (6cfe4cd).
- **Migración** `20261220190000_push_devices` aplicada en ebt-db (`prisma@6.19.3 migrate deploy` en `node:22-alpine`
  dentro de `experiencebt_internal`). Ninguna otra pendiente. Respaldo previo:
  `C:\dev\datos\respaldos-experiencebt\20261220-ola3\ebt-db-predeploy-ola3.dump`.
- **API** `3e1f05167706` (= `experiencebt-api:6cfe4cd`, git archive en `C:\dev\temporal\ebt-1220-ola3c`). Antes
  `b4a554fd490a` = `experiencebt-api:rollback-20261220-ola3`. Worker, tienda y panel sin tocar. La imagen fab27de (sin
  usar) se quitó.
- **`.env`:** se agregó `ASSISTANT_MONTHLY_USD=10` (tope general por cliente al mes; el de `settings.assistant.monthlyUsd`
  del cliente manda). `ASSISTANT_ENABLED` sin poner = asistente **encendido** (hay `ANTHROPIC_API_KEY` de la Puerta IA).
  Copia previa `.env.bak-ola3-20261220`.
- **Smoke:** health, `/`, `/boletos` y `discovery/events/feria-puebla-2027` 200. `POST /assistant/ask` «escríbeme un poema»
  → 200 con `sources: ["filtro"]` (sin IA); «¿A qué hora abren?» con `eventSlug` → 200, respuesta real de la IA con datos
  del evento. `POST /devices` con token corto → 400. Logs: solo 404 de robots (`/api/env`, `/api/config`) y mi 400.
- **Disco del servidor:** 90 % (7.4 GB libres; alguien liberó espacio entre tanto).
- **Volver atrás** (en `/opt/experiencebt`): `docker tag experiencebt-api:rollback-20261220-ola3 experiencebt-api:latest` y
  `bash scripts/remote-recreate.sh api`. La tabla `PushDevice` puede quedarse. Para apagar solo el asistente:
  `ASSISTANT_ENABLED=false` en `.env` y recrear api.
- **Falta para iPhone:** `AuthKey_*.p8` y `APNS_TEAM_ID`/`APP_APPLE_TEAM_ID` en el `.env` (Adam inicia sesión en Apple);
  luego `deploy\cargar-llaves-push.ps1` otra vez. Android: llave del servidor y secretos FCM ya puestos.
- API: hecho. Web y panel: no aplica. Android: listo del lado del servidor. iOS: pendiente APNs.

## 20-12-2026 19:35–20:00 UTC (claude-code, PC de Adam): ola 3 preparada; llaves de Firebase arriba; migración espera el sí de Adam

- **Adam (19:46):** asistente «Encendido pero súbele créditos»; llaves de push «hazlo tú… guárdala y todo y súbela al
  servidor… para que esté protegida».
- **Ojo:** sin `ASSISTANT_ENABLED`, el asistente queda **encendido** (solo lo apaga `false`) porque el servidor ya tiene
  `ANTHROPIC_API_KEY`. Plan: no poner `ASSISTANT_ENABLED` y agregar `ASSISTANT_MONTHLY_USD=10` (tope por cliente, fab27de).
- **Preparado, sin activar:** imagen `experiencebt-api:fab27de` = `ec4fd87d9530` (git archive de main en
  `C:\dev\temporal\ebt-1220-ola3b`) ya cargada en el servidor. Respaldo de la base
  `C:\dev\datos\respaldos-experiencebt\20261220-ola3\ebt-db-predeploy-ola3.dump` (5.6 MB, 55 tablas con datos); la API actual
  etiquetada `experiencebt-api:rollback-20261220-ola3` (= `b4a554fd490a`, eb433b9); `.env.bak-ola3-20261220`.
- **Migración:** solo falta `20261220190000_push_devices` (aditiva). Ensayada sobre una copia local del respaldo: se aplica
  limpia. **En producción no se aplicó:** el modo automático de Claude Code la bloqueó dos veces porque el sí de la tarjeta
  de las 19:33 no llegó citado; se le pidió a Adam su sí escrito en el hilo.
- **Llaves de push (hecho):** cuenta de servicio y `google-services.json` movidos de Descargas a
  `C:\dev\secrets\experiencebt\` (`firebase-cuenta-servicio.json`, `google-services.json`). `deploy\cargar-llaves-push.ps1`
  puso `FCM_SERVICE_ACCOUNT_B64` en `/opt/experiencebt/.env` (copia previa `.env.bak-push-20261220195428`), recreó ebt-api
  con la misma imagen vieja (healthy; health, `/` y `/boletos` 200) y guardó `FCM_PROJECT_ID`, `FCM_SENDER_ID`,
  `FCM_API_KEY`, `FCM_APP_ID_FERIA` y `FCM_APP_ID_EXPERIENCEBT` en los secretos de GitHub.
- **Falta para iPhone:** `AuthKey_*.p8` (aún no aparece en Descargas) y `APNS_TEAM_ID`/`APP_APPLE_TEAM_ID` en el `.env` del
  servidor (solo existe como secreto `IOS_TEAM_ID` en GitHub, que no se puede leer).
- **Disco del servidor:** 94 % → 95 % (3.8 GB libres) por la imagen nueva.
- **Para seguir con el sí de Adam** (en `/opt/experiencebt`): migrar con `prisma@6.19.3 migrate deploy` en `node:22-alpine`
  dentro de `experiencebt_internal` (carpeta `packages/database/prisma` de fab27de); agregar `ASSISTANT_MONTHLY_USD=10` al
  `.env`; `docker tag experiencebt-api:fab27de experiencebt-api:latest` y `bash scripts/remote-recreate.sh api`; probar
  health, `POST /api/v1/assistant/ask` (200), `POST /api/v1/devices` con token inválido (400), `/`, `/boletos` y la ficha.
- **Volver atrás:** `docker tag experiencebt-api:rollback-20261220-ola3 experiencebt-api:latest` y
  `bash scripts/remote-recreate.sh api` (la tabla `PushDevice` puede quedarse: nada viejo la usa).
- API: pendiente (sí de Adam). Web y panel: no aplica. Android/iOS: secretos FCM listos; APNs pendiente.

---

## 20-12-2026 18:45–20:05 UTC (claude.ai proyecto Experience-bt, nube): ola 3 de la app, relevo entre cuentas, recuperar en la web

- **Relevo:** la otra cuenta (proyecto gemelo `chan_01FPuGHewE1MB5rNWdQq83ta`) llegó al 100 % del límite semanal (vuelve
  jue 24-dic 10 p.m.). Este proyecto (`chan_01VZvveH4z5sXqZ6CVScDfXW`) siguió. Pedido de Adam: al llegar al límite, dejar
  **escrito sin enviar** en el chat general y en cada hilo de la otra cuenta «continúa desde donde se quedó la otra cuenta;
  lee .ai/bitacora.md». Ya están puestos en los 10 del gemelo.
- **Adam eligió (tarjetas 18:51):** Ola 3 con asistente IA (tope US$2/mes por cliente) y push (Firebase + APNs); y «sube
  todo y borra ronda 11» (hecho desde su PC, entrada de abajo).
- **API en main, sin desplegar:** eb433b9 (baja de cuenta, ya arriba), f785f51 asistente `POST /assistant/ask`
  (`ASSISTANT_ENABLED=false` por defecto → 503 y la app contesta con la FAQ), 22868e4 + 865a354 push (`POST/DELETE /devices`
  con `eventIds` o `eventSlugs`, «ya está a la venta» y «Hoy es tu evento»; migración aditiva
  `20261220190000_push_devices`), e10bbb9 (APNs usa `APP_APPLE_TEAM_ID` si falta `APNS_TEAM_ID`). Tests: auth, assistant y
  push en verde. **Subirla espera el sí de Adam** (tarjeta en el hilo, migración nueva).
- **App (Android e iOS):** 678b484 «Para ti» en la cartelera; ea1285b/9d744bb «Pregúntale a {evento}» desde Info (FAQ
  local si la IA no está); 83bd27c/cd8312e avisos push (Android: Firebase Messaging iniciado a mano con `FCM_*` de la build;
  iOS: APNs, `aps-environment` y capacidad `PUSH_NOTIFICATIONS` en `scripts/mobile/asc_perfil_boletos.py`). Android
  compila y pasa pruebas en CI.
- **Firebase:** proyecto `experiencebt-boletos` (sin Analytics ni Gemini) con las apps Android `mx.experiencebt.boletos` y
  `mx.experiencebt.app`, creado en el Chrome de Adam. **Falta de Adam:** en Firebase > Configuración > Cuentas de servicio
  «Generar nueva clave privada» → `C:\dev\secrets\experiencebt\firebase-cuenta-servicio.json`; descargar
  `google-services.json` al mismo folder; en Apple Developer > Keys crear una llave APNs → `AuthKey_XXXXXXXXXX.p8` ahí
  mismo; luego doble clic en `deploy\cargar-llaves-push.bat` (servidor + secretos de GitHub, sin mostrar nada).
- **Tienda:** 34ddbb5 «Recuperar mis boletos» en `/recuperar` (Ayuda, pie y orden no encontrada). Sin desplegar.

## 20-12-2026 18:52–19:25 UTC (claude-code, PC de Adam): API y tienda eb433b9 desplegadas, respaldo ronda11 borrado

- **Adam (tarjeta 18:51):** «¿Subo lo pendiente a producción y borro el respaldo viejo del panel?» → «Sube todo y borra
  ronda 11».
- **Build:** `git archive` de main eb433b9 en `C:\dev\temporal\ebt-1220-tarde`. Sin migraciones ni variables nuevas desde
  c47e4cc. Docker Desktop no arrancaba (`sailor-ingest.sock`): se arregló con `docker-destrabar.ps1` desde una terminal.
- **API** `b4a554fd490a` (d7a2e60 y eb433b9: búsqueda sin fugas, borradores con 404, `?lite=1`, `DELETE /auth/me`, logout con
  `refreshToken`, correo verificado al restablecer). Antes corría `291d4a0d7683` = `experiencebt-api:rollback-20261220-tarde`.
  Worker: mismas capas que producción, no se recreó.
- **Tienda** `553bb4fb03d8`. Antes `b69d26ca74d8` = `experiencebt-feria-web:rollback-20261220-tarde`. Único cambio web:
  la portada pasa `?preview=` al detalle del evento (d7a2e60).
- **Corrección:** la tienda **no** tiene «Recuperar mis boletos». 66a4720 solo tocó las apps móviles; en `apps/web` nada llama
  a `POST /orders/recover`. Falta construir la pantalla web (ver (ar)).
- **Borrado:** solo `experiencebt-admin:rollback-20261220-ronda11` (775850d4deab, ningún contenedor la usaba). Quedan
  `ronda12` y `ronda13`.
- **Smoke:** health 200 (404 solo en el primer segundo tras recrear), `/`, `/boletos`, `/ayuda`, `/login`,
  `discovery/events/feria-puebla-2027` (también `?lite=1`) y `search/trending` 200; `DELETE /auth/me` y `/orders/X/passes` sin
  token 401. Logs: solo lo conocido (`Tenant not found` cada 30 s y «centumpay webhook without orderId»). No se probó la
  baja con una cuenta real ni la vista previa de un borrador. Capataz no corrido: la tienda no cambia a la vista.
- **Disco del servidor:** 93 % → 94 % (4.5 GB libres).
- **Volver atrás** (en `/opt/experiencebt`): `docker tag experiencebt-api:rollback-20261220-tarde experiencebt-api:latest` y
  `bash scripts/remote-recreate.sh api`; `docker tag experiencebt-feria-web:rollback-20261220-tarde
  experiencebt-feria-web:latest` y `bash scripts/remote-recreate.sh web`.
- **Sin desplegar:** la ola 3 (678b484…cd8312e) entró a main durante la compilación y trae la migración
  `20261220190000_push_devices`; necesita su propio sí de Adam.
- API: hecho. Web: hecho. Android/iOS: la app pública consume esta API; nada que desplegar aquí.

## 20-12-2026 11:59–12:40 UTC (claude-code, PC de Adam): panel 8fb38ea desplegado y capataz ronda 14

- **Despliegue:** admin `5b99f0e22ca3` desde main 8fb38ea. Respaldo nuevo `rollback-20261220-ronda13` = `fb12a0c8221f`
  (e9a1926). Siguen `ronda12` y `ronda11`: el coordinador pidió borrar `ronda11` por la regla de 2 respaldos, pero borrar
  un respaldo de producción espera el sí de Adam. Healthy; `/login` y health 200. Disco 92 % (5.9 GB libres).
- **Capataz ronda 14** (informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-20_0604` … `_0634`): 9.5 en todos los
  tamaños salvo 1366/1536 (9.4). Lo único que resta es el dominio de prueba `e2e-prueba.experiencebt.com.mx`
  (`idioma-mezclado`, −0.5) y, a 1366/1536, el correo de Órdenes en dos renglones (−0.15), que es a propósito.
  Sin el dominio de prueba: 10 en todo, salvo 9.85 a 1366/1536 por el correo. Saludo de Inicio a 26 px y bordes de
  Órdenes ya no salen.
- **Pendiente:** confirmar con datos reales (sin el dominio e2e), excepción de Adam para el correo partido, revisión a
  ojo y el sí de Adam para borrar `ronda11`.

## 20-12-2026 11:12–11:55 UTC (claude-code, PC de Adam): panel e9a1926 desplegado y capataz ronda 13

- **Despliegue:** admin `fb12a0c8221f` desde main e9a1926. Respaldos del panel (regla de Adam, 2 por parte):
  `rollback-20261220-ronda12` = `dcf574ba954f` (3dd8f26) y `ronda11` = `775850d4deab`; no había más, no borré nada.
  Healthy; `/login` y health 200. Disco 91 % (6.9 GB libres).
- **Capataz ronda 13** (informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-20_0519` … `_0552`): 360/390 9.2 ·
  430/844 9.2 · 820/1180 9.5 · 1366/1536 9.4 · 1920/2560 9.5 · 3440 9.5. Sin el dominio de prueba: 9.7 · 9.7 · 10 ·
  9.9 · 10 · 10.
  - Menor: el saludo del inicio (`.title` de `app/(platform)/dashboard/platform-home.module.scss`) sigue a 30 px en el
    teléfono por `font-size: 1.875rem !important` (≤480 px) y 2.375rem (≤640 px); las demás páginas ya van a 26 px.
  - Menor: «desalineado» en /orders y /sales a 360/390 y 430: no es descuido, son dos cosas alineadas a la derecha
    (terminan en x319 a 360) con anchos distintos: el importe `b` en `.HtzTVG_mobileFoot` (69×20, x250) y la etiqueta
    «Fallida» `.x_jJDq_badge` en `.HtzTVG_mobileTop` (67×20, x252). Script: `scratchpad\diag-bordes.mjs`.
  - Correo partido en Órdenes: a propósito.
  - Brincos (`diag-cls.mjs`): inicio, Reportes y Órdenes 0.000; evento 0.009 a 360 (`.VmXzNq_subnav` y493 → y513) y
    0.005 a 1180 (`.YqoS7G_titleRow` 519×206 → 624×167). La PC fue a velocidad normal.
- **Pendiente:** saludo del inicio a 26 px en el teléfono, decidir los bordes de importe y etiqueta (igualar ancho o
  excepción) y ronda 14.

## 20-12-2026 10:17–11:10 UTC (claude-code, PC de Adam): panel 3dd8f26 desplegado y capataz ronda 12

- **Despliegue:** admin `dcf574ba954f` desde main 3dd8f26 (incluye 61af10f). Respaldo nuevo
  `experiencebt-admin:rollback-20261220-ronda11` = `775850d4deab` (d7a2e60). `ronda10` y `ronda9b` ya no estaban al entrar
  (no los borré yo): del panel solo queda `ronda11`. Healthy; `/login` y health 200. Disco 90 % (7.9 GB libres).
- **Capataz ronda 12** (local, carteles por el proxy; informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-20_0430` …
  `_0501`): 360/390 9.2 · 430/844 9.1 · 820/1180 9.5 · 1366/1536 9.2 · 1920/2560 9.4 · 3440 9.4. Sin el dominio de prueba
  (`idioma-mezclado`, −0.5): 9.7 · 9.6 · 10 · 9.7 · 9.9 · 9.9. Sin bloqueos ni graves reales.
  - Menores: título principal de 30 px (canon ERP 18–26 px en móvil) en todas las pantallas; bordes 250/252 y
    320/322 px en /orders y /sales; rejilla 66 % en /access@844. Correo partido en Órdenes: a propósito.
  - Brincos (repetidos con `diag-cls.mjs`): /reports y /orders 0.000; evento 0.009 a 360 (`.VmXzNq_subnav` y497 → y517)
    y 0.005 a 1180 (`.YqoS7G_titleRow` 519×208 → 624×169). Esta vez la PC no fue lenta: sin cargas eternas.
- **Pendiente:** título a 26 px o excepción de Adam, los 2 px de /orders y /sales, rejilla de /access y ronda 13.

## 2026-12-20 08:10–10:40 UTC · App pública: tiendas automáticas y Ola 2 «compra premium» (claude-code, nube, hilo «Elevar UI/UX de la app móvil nativa»)

- Adam (09:11): «debes poder automatizarlo con las llaves de las apis de ios y android… como lo hacen las demás apps».
- Play: app «ExperienceBT Boletos» (mx.experiencebt.boletos) creada; 1.0.0 en prueba interna (lista «Equipo Black
  Ticket»). `mobile-public-play.yml` publica por la API (secreto PLAY_SERVICE_ACCOUNT_JSON; la cuenta de servicio es
  administradora de toda la cuenta). Probado: versión 101 subida sola. Llave de subida en `C:\dev\secrets\experiencebt\`.
- TestFlight: 6 secretos de Apple cargados (certificado y llave ASC de arta-ios); el flujo crea por la API un perfil de
  App Store y firma manual (0d84816), SDK iOS 26 (e0b6713). Construcción 1006 subida. Falta que Adam se agregue a un
  grupo interno de TestFlight.
- Ola 2 (Android 35e2b7e…b4105fd, iOS 97c6ae9…7236f40, CI 50611953737 en verde): apartado con temporizador y
  liberación, códigos de preventa (`saleCode`) y de promoción, mapa de zonas (`/inventory/:id/map`), mejores lugares
  (`holds/best-available`), favoritos con aviso local, compartir/calendario en tarjetas, lista de espera
  (`/waitlist/join`). Sin hacer: selector de asiento por asiento, SSE de disponibilidad (sondeo 10–15 s).
- Relanzadas TestFlight y Play con Ola 2 para testers.

## 20-12-2026 08:10–09:40 UTC (claude-code, PC de Adam): panel d7a2e60 desplegado y capataz ronda 11

- **Despliegue:** admin `775850d4deab` desde main d7a2e60 (el panel no cambió desde b0bf299). Respaldo nuevo
  `experiencebt-admin:rollback-20261220-ronda10` = `99e038f87ce4` (c47e4cc); `ronda9b` intacto. `ronda9` y `ronda8` ya no
  estaban al entrar (no los borré yo). Healthy; `/login` y health 200. Disco del servidor 91 % (7.2 GB libres).
- El reinicio de la PC volvió a cortar la compilación a media marcha: mismo arreglo (`.dockerignore` como en git y quitar
  `docker/.build.lock` propio).
- **Capataz ronda 11** (local, carteles por el proxy). Informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-20_0218` …
  `_0356`: 360/390 6.9 · 430/844 2.4 · 820/1180 6.9 · 1366/1536 6.6 · 1920/2560 8.9 · 3440 9.4.
  - Ya no hay `elementos-encimados` (tarjetas con el cartel arriba).
  - Real: /reports brinca al cargar porque «Cortes de caja» (`.J6bdKW_section`) se pinta y luego desaparece (x23 y382
    314×186 → 0×0 a 360; x272 y322 884×158 → 0×0 a 1180) y la barra `._7_Dxea_actions` baja 28 px (y147 → y175).
    Repetido con `diag-cls.mjs`: CLS 0.333 a 360 y 0.122 a 1180.
  - Real: `$186,580` y `$238,886` se salen de su caja en /reports@1180 (124 px en 121 px) desde que no bajan de renglón.
  - Real: «Calculando ventas…» con «…» y contraste 3.96:1 (#737373 sobre #101214) en /reports; `sin-h1` en /sales@1920
    y en /orders y el evento mientras cargan; texto de 12 px en /orders@430; botón «Todo» sin respuesta al tocarlo.
  - Por mi PC lenta (20 min por tanda): «carga eterna» en /orders, el evento y /access, y el hueco de 813 px en
    /orders@430. Al repetirlo todo carga (CLS ≤ 0.01).
  - Correo partido en Órdenes: a propósito (Adam pidió que nada se corte con «…»).
- **Pendiente:** «Cortes de caja» sin desaparecer, cifras sin salirse, «Calculando ventas…» y h1, ronda 12.

## 2026-12-20 08:50–09:40 UTC · Primer build en TestFlight y Play por API (claude-code, PC de Adam)

- Adam (09:11): «ya cargue el aab… debes poder automatizarlo con las llaves de las apis de ios y android sin necesidad
  de pedirme que yo suba el aab manualmente».
- Secretos de Apple en el repo (sin imprimir): `IOS_DIST_CERT_P12` = p12 armado con `C:\dev\secrets\arta-ios\
  arta_distribution.{cer,key}` (Apple Distribution, equipo AHNW9K8745, vence 2027-10-05), guardado en
  `C:\dev\secrets\experiencebt\ios-distribution-AHNW9K8745.p12` con su contraseña en `…p12-password.txt` (misma carpeta);
  `IOS_DIST_CERT_PASSWORD`; `IOS_TEAM_ID`; `ASC_KEY_ID` (H7VXTV487C); `ASC_ISSUER_ID` (`arta-ios\issuer-id.txt`);
  `ASC_PRIVATE_KEY` = **base64** de `arta-ios\AuthKey_H7VXTV487C.p8` (el flujo lo decodifica; en texto falla).
- `PLAY_SERVICE_ACCOUNT_JSON` desde `C:\Users\adpoz\.claves\play-publisher.json` (cuenta
  arta-play-publisher@nexara-app.iam.gserviceaccount.com). Falta que Adam le dé acceso a la app en Play Console.
- `mobile-public-testflight.yml`, dos arreglos: 0d84816 firma manual con perfil IOS_APP_STORE hecho por la API
  (`scripts/mobile/asc_perfil_boletos.py`, adaptado de ARTA; la firma automática pedía perfil de desarrollo y el equipo
  no tiene dispositivos) y e0b6713 Xcode estable con SDK de iOS 26 (Apple rechazó con 409 lo hecho con 18.5).
- Corridas: 50604208270 (llave .p8 sin base64), 50604846659 (sin dispositivos), 50607211582 (SDK 18.5) y
  **50608066204 verde**: 1.0.0 (1006) subida a App Store Connect, Delivery UUID cba216a1-d3bc-4b1f-90fa-ffcc1c5ab772.
  La 50607229959 la lanzó otra sesión y se canceló sola.
- Pendiente (as): el build aparece en TestFlight tras el procesado de Apple; agregar testers internos.

## 2026-12-20 08:22–08:52 UTC · Llave de subida de Play y primer AAB de la app pública (claude-code, PC de Adam)

- Adam: «continua ya se reconecto mi lap manda todos los hilos a continuar» (08:10); encargo del coordinador: pasos G1–G2
  de `apps/mobile-public/TIENDAS.md` y secretos de Actions.
- El clon `C:\dev\apps\EXPERIENCEBT-app` sigue en ed3c01a (12-12) con 68 archivos sin commitear de otro agente: **no lo
  toqué**. Compilé desde una exportación limpia de main 8885172 (`git archive`) en `C:\dev\temporal\experiencebt-aab-20261220`
  (log en `C:\dev\temporal\experiencebt-aab-20261220.log`).
- G1: `scripts\mobile\build-play-aab-boletos.ps1 -CreateKeystore` → `C:\dev\secrets\experiencebt\boletos-upload.jks` y sus
  contraseñas en `boletos-upload.properties` (misma carpeta, fuera del repo). Respaldo fuera de la PC: pendiente de Adam.
  Huellas de la llave de SUBIDA (no secretas): SHA-1 `26:32:59:D9:F7:C9:FE:E4:21:81:AD:05:61:4F:12:EA:FA:F0:E7:67`,
  SHA-256 `E9:B5:2D:6C:CA:F3:BC:B3:E5:83:53:0C:EE:4F:50:7E:1A:CA:7E:34:D3:F4:3C:7D:08:5C:F9:1E:2B:3E:61:87`.
- G2: flavor `feria` (mx.experiencebt.boletos), versionCode 1 / 1.0.0, pruebas unitarias + `bundleFeriaRelease` en verde
  (21 min), sin datos DEMO, `jarsigner -verify` OK. 6,522,173 bytes, SHA-256 del archivo `839DBFB4…F4080427`. Copia en
  `C:\dev\datos\capataz\experiencebt-app-publica\play\ExperienceBT-Boletos-1.0.0.aab`.
- Secretos de GitHub Actions cargados sin imprimirlos: `ANDROID_BOLETOS_KEYSTORE_B64`, `_KEYSTORE_PASSWORD`, `_KEY_ALIAS`,
  `_KEY_PASSWORD` (no existían antes). `mobile-public-play.yml` ya puede compilar.
- Pendiente: (as) — Adam sube el AAB a Prueba interna (G4, la primera subida es a mano) y respalda el .jks.

## 2026-12-20 05:56–08:30 UTC · App pública rondas 8 y 9, alta en App Store Connect y Play Console (claude-code, nube, hilo «Elevar UI/UX de la app móvil nativa»)

- Adam: «Continúa llevándolo a 10» (05:56), «la app de plano… es como un 4 de 10… boletera premium» (07:19), «contemplando
  el sistema de personalización customizable para clientes múltiples… y automatización con IA» (07:21), «métete a App
  Connect y crea todo… súbela solo a mi TestFlight» (07:31) y «Play Console igual configúralo… déjala para testers» (07:33).
- Ronda 8 (66a4720, arreglos c47e4cc): precio real con `/pricing/calculate-cart`, fila virtual, todos los estados de
  orden, recibo, «Recuperar mis boletos», aviso local de apertura de venta, términos y preguntas frecuentes.
  API `POST /orders/recover` (73cda31) **en producción** (ver entrada 06:54).
- Tiendas (3d65d4e): `.github/workflows/mobile-public-testflight.yml` (solo `workflow_dispatch`, mismos 6 secretos de
  la app de operación), `mobile-public-play.yml` (AAB firmado), `mobile-public-capturas-tienda.yml`,
  `scripts/mobile/build-play-aab-boletos.ps1` (llave de subida en `C:\dev\secrets\experiencebt\boletos-upload.jks`, fuera
  del repo), `PrivacyInfo.xcprivacy` y `apps/mobile-public/TIENDAS.md` (pasos, respuestas de privacidad, textos).
- Ronda 9 Ola 1 (d7a2e60): app guiada por datos y multi-cliente (configuración por host, marca del cliente con
  contraste automático, página armada por IA en nativo, cartelera de varios eventos, compra genérica, cartera
  multi-host). Flavors Android `feria` (mx.experiencebt.boletos) y `experiencebt`; targets iOS por xcconfig. Cambios de
  API en búsqueda y detalle ligero **sin desplegar**. Plan completo: `.ai/drafts/app-publica-ronda-9.md`.
- Apple: App ID `mx.experiencebt.boletos` registrado con Associated Domains y app «ExperienceBT Boletos» creada en App
  Store Connect (es-MX, SKU experiencebt-boletos-ios).
- Play Console: formulario de «ExperienceBT Boletos» (mx.experiencebt.boletos) lleno; espera que Adam acepte las
  declaraciones de Google.
- Pendiente: (as) en Pendientes vivos.

## 20-12-2026 06:45–07:55 UTC (claude-code, PC de Adam): panel c47e4cc desplegado y capataz ronda 10

- **Despliegue:** admin `99e038f87ce4` desde main c47e4cc (incluye 62df225; build en `C:\dev\temporal\ebt-api-1219`).
  Respaldo nuevo `experiencebt-admin:rollback-20261220-ronda9b` = `545e00475821` (663cc51); `ronda9` (0ddf454) y `ronda8`
  intactos. Healthy; `/login` y `/api/v1/health` 200. Disco del servidor 91 % → 93 % (5.4 GB libres), sin borrar nada.
- **Trampas:** Docker Desktop de la PC se cayó a media compilación y dejó `docker/.build.lock` y el `.dockerignore` raíz
  cambiado por el preferido; los regresé como en git y quité el candado (otra sesión compilaba api-worker en el mismo
  clon: esperar su proceso antes de compilar).
- **Capataz ronda 10** (local, carteles del sembrado servidos por el proxy `C:\dev\temporal\ebt-e2e\proxy-1219b.mjs`):
  360/390 9.1 · 430/844 4.5 · 820/1180 4.3 · 1366/1536 4.5 · 1920/2560 4.7 · 3440 4.7. Informes
  `C:\dev\datos\capataz\ebt-admin-1219\2026-12-20_0113` … `_0145`.
  - Lo que hunde la nota (−4.5 en cada tanda ≥430): `elementos-encimados` ×12 en /events y /venues. Con los carteles ya
    cargando, `components/gallery/EventArtCard.tsx` pone el cuerpo (cliente, título, fecha, lugar, compras/aforo) encima
    de la imagen del cartel (`styles.art` + `styles.shade`), y el capataz lo toma como bloqueo. Antes no salía porque los
    carteles daban 404. Arreglo: cuerpo debajo del arte, o excepción de Adam.
  - Datos de prueba: `idioma-mezclado` del dominio `e2e-prueba.experiencebt.com.mx` (−0.5). Sin él y sin los encimados:
    9.6 · 9.5 · 9.3 · 9.5 · 9.7 · 9.7.
  - Menores: títulos fuera de canon, 250/252 y 320/322 px en /orders y /sales, párrafo centrado de 6 renglones en
    /access a 360/390, rejilla 66 % en /access@844, correo partido en /orders, `$186,580` partido en /reports@1180,
    «Próximo evento» del inicio sin hover.
  - Brinco al cargar: /reports@1180 CLS 0.132 en la corrida; repetido con `diag-cls.mjs` da 0.001 (`._7_Dxea_actions`,
    y 139 → 167, 587×38). Fue la primera carga en frío.
- **Pendiente:** tarjetas de cartel sin encimar (o excepción), menores de arriba y ronda 11.

## 2026-12-20 06:54–07:15 UTC · API con «Recuperar mis boletos» en producción (claude-code, PC de Adam)

- **Adam (tarjeta 06:43):** «¿Subo a producción la API con "Recuperar mis boletos" y el enlace vigente hasta la
  feria?» → «Sí, súbela con respaldo». La PC se reinició a media tarea; se retomó sin repetir pasos.
- **Build:** clon limpio `C:\dev\temporal\ebt-api-1220` en c47e4cc (trae 73cda31: `POST /api/v1/orders/recover` y token
  de órdenes pagadas vigente hasta el fin del evento, tope 400 días). Sin migraciones ni variables nuevas.
  `rebuild-and-push.ps1 -Preset api-worker` sin `-Push`. API nueva `291d4a0d7683`. El worker salió **idéntico** (todo de
  caché, build de 5c1a80d del 19-12 08:42): el trabajo de correo de recuperación corre en el `NotificationProcessor`
  del **api**, no en `apps/worker`; el worker no se recreó.
- **Respaldos** (ya los había puesto la sesión cortada, y son las imágenes que corrían antes):
  `experiencebt-api:rollback-20261220-recuperar` (= a8aba9476d15, QR dinámico) y
  `experiencebt-worker:rollback-20261220-recuperar` (= 0eafc68c8e99). Sin borrar ningún respaldo.
- **Subida en flujo** con etiqueta propia (`experiencebt-api:c47e4cc`, sin mover `latest` hasta el último paso), luego
  `docker tag … :latest`, `remote-recreate.sh --dry-run api` y `remote-recreate.sh api`: healthy a los ~5 s. Disco:
  91 % (7.2 GB) antes → 92 % (6.0 GB) después. Traefik, DNS y BD sin tocar.
- **Smoke (solo lectura, sin órdenes):** health 200, `/` 200, `/orders/ABCDEFGH/passes` sin token → 401,
  `POST /orders/recover` con correo inexistente → 202 `{"ok":true}` (log: «no orders», sin correo enviado), con `x` →
  400. `TRUST_PROXY_HOPS=1`. Logs a 2 min: solo mis pruebas y el `Tenant not found` cada 30 s ya conocido (ap).
- **Volver atrás:** `docker tag experiencebt-api:rollback-20261220-recuperar experiencebt-api:latest` y
  `cd /opt/experiencebt && bash scripts/remote-recreate.sh api`.
- Web: la tienda con «Recuperar mis boletos» (66a4720) la sube el hilo de diseño. API: hecho. Worker: sin cambios.
  Android/iOS: la app pública (3d65d4e) consume la misma API; nada que desplegar aquí.

## 2026-12-20 04:50–06:40 UTC · Panel: rondas 8 y 9 del capataz y funciones que faltaban (claude-code, nube, hilo «Cromo y escenario»)

- Adam: «Aplica todo de la forma más profesional que tú consideres»; luego «Continúa llevándolo a 10… hay muchos
  detallitos de funciones que faltan… para mí es un 5 de 10». Decisión en tarjeta: «Sí, borra ronda5 y nivel5».
- 0ddf454 (ronda 8, desplegado): Inicio con rejilla fija (cartelera siempre en la columna 1, compras en la 2, hueco
  de cartelera de 296 px), portada del evento que no carga conserva su franja, hora de Acceso siempre en su lugar,
  pastilla de conexión de ancho fijo, cuerpo en Geist (titulares Space Grotesk, datos JetBrains Mono), cromo con su
  tono más oscuro en #98a0ab (5.5:1), secciones del evento a 14 px en teléfono, cifras de KPI en dos tamaños fijos,
  iniciales de carteles sin cartel en la esquina.
- 663cc51 (ronda 9, desplegándose con respaldo `rollback-20261220-ronda9`): cuerpo de 14 px en el evento (zonas,
  canales y pistas de KPI), filas con aire, `border-radius: 50%` → 999px en admin y ui (4 radios), títulos con tope de
  28 px hasta 1180, pesos 800/900 → 700, transición de 120 ms con especificidad cero en enlaces y botones, borde del
  selector de Acceso con `--bl-field-border`, avisos vacíos de Acceso en h2, cifras de Reportes con destino.
- Funciones (revisión de 35 pantallas del promotor y 59 de plataforma; todos los botones probados, ninguno muerto):
  - 4938d10: «Corregir» el correo del comprador en la orden (`PATCH admin/orders/:id/buyer-email`, opcional reenviar
    boletos). El promotor es de solo lectura (13-12): ya no ve «Reenviar», «Forzar», «Reembolso», «Cancelar» ni
    «Corregir» (el API se los niega con 403); se le indica pedirlo en Conversación. Reembolsos en español.
  - cb9b5a8: «Nuevo evento» (`/events/alta`) ya no pedía `events/manage/alta/hub` (404).
  - bb77ff8: el resumen del evento se compara con la edición pasada del mismo cliente (mismo nombre sin el año) al
    mismo punto antes de su fecha (`PreviousEventCompare.tsx`); si la pasada no vendía aún, la muestra como meta.
  - 486d060: Órdenes → «Exportar CSV» de lo filtrado (BOM para Excel, celdas a salvo de fórmulas); el promotor ya no ve
    selección ni acciones masivas.
- Visto en navegador local (390, 820, 1366; promotor y plataforma). tsc del admin sin errores.
- Pendiente: desplegar 4938d10…486d060 tras la ronda 10; seguir hasta 10 (Adam lo ve en 5–7).

## 2026-12-20 05:00–06:00 UTC · Panel 0ddf454 desplegado, disco y capataz ronda 9 (claude-code, PC de Adam)

- admin desde main 0ddf454 → imagen `ba83148f5541` (subida en flujo), respaldo `experiencebt-admin:rollback-20261220-ronda8`
  (= 032cc7c, `6e649dbfced8`). Smoke `/login` y health 200, healthy.
- Disco tras subir: 97 % (2.8 GB). Colgantes y caché: 0 B. Adam en tarjeta: «Sí, borra ronda5 y nivel5» → borrados
  `experiencebt-admin:rollback-20261220-{ronda5,nivel5}` (sin contenedor). Disco 94 % (4.8 GB). Quedan ronda8 y ronda7.
- **Capataz ronda 9** (local, 11 anchos, claro y oscuro; logs `r9-admin-*.log`, informes
  `C:\dev\datos\capataz\ebt-admin-1219\2026-12-19_{2316,2321,2328,2333,2339,2344}`): 360/390 3.9 · 430/844 3.2 ·
  820/1180 5.1 · 1366/1536 5.6 · 1920/2560 5.7 · 3440 5.7. Sin bloqueos del panel: los 3 bloqueos son carteles del
  sembrado local que dan 404 (`/posters/*.svg`) y el «idioma» es el dominio de prueba; juntos restan 2.75 en cada
  tanda. Sin eso: ~6.7 · 6.0 · 7.9 · 8.4 · 8.5 · 8.5.
- Graves reales: evento a 360–430 con cuerpo 12 px y filas de 56 px; evento con 5 radios (8/12/16/24/50) en todo
  ancho. Menores: títulos 30–33 px en teléfono/tablet (canon 18–28), 5 pesos de letra, borde del select de /access
  1.8:1, enlaces sin transición, h1→h3 en /access, cifras de /reports sin enlace, 320 vs 322 px en /orders.
- CLS medido directo (`diag-cls.mjs`): todo < 0.01 en /dashboard, /reports y evento a 390 y 1180 (antes 0.13–0.18).
  El 0.132 de /reports@1180 oscuro salió una vez y no se reproduce.
- Stack local y contenedores e2e detenidos.

## 2026-12-20 03:15–04:30 UTC · Panel 032cc7c desplegado, capataz ronda 8 y diagnóstico de los brincos (claude-code, PC de Adam)

- admin desde main 032cc7c → imagen `6e649dbfced8` (subida en flujo), respaldo `experiencebt-admin:rollback-20261220-ronda7`
  (= 9168413, `87a9976c2964`). Smoke `/login` y health 200, healthy. Disco 95 % → 96 % (3.3 GB libres).
- **Capataz ronda 8** (local, 11 anchos, claro y oscuro; logs `C:\dev\datos\capataz\auditoria-20261219\r8-admin-*.log`):
  360/390 2.1 · 430/844 0.9 · 820/1180 3.8 · 1366/1536 3.5 · 1920/2560 2.9 · 3440 5.2 (ronda 7: 0–2.7).
  Ya no salen: íconos grises, tabla de /orders y /sales a 1366, h1 de /access, «Próximo evento» sin :active, hueco de
  661 px. Siguen: CLS en Inicio y en el evento; Inter sola en teléfono/tablet; cuerpo 12 px y filas de 56 px en el
  evento a 360–430; 5 radios en el evento; /reports con 6 tamaños en teléfono; contraste 3.9:1 de «$3.1 M» en el evento
  a 360; carga eterna suelta en /events@844 y /orders@2560 (sin h1), sin repetirse.
- **Diagnóstico de los brincos** (script `diag-cls.mjs` del scratchpad, PerformanceObserver layout-shift):
  - Evento 360–430 (0.13–0.15): `.YqoS7G_art` (portada, 132 px) se muestra oculta y se quita cuando el cartel falla
    (`EventHero.tsx`, `showArt = art && !failed`); `.YqoS7G_content` y=230→98 y `nav.VmXzNq_subnav` y=501→369. Pasa con
    carteles que no cargan (los del sembrado local); con carteles buenos no. Segundo brinco 0.013: bloque en y=348 de 39
    a 49 px (cambio de letra) empuja la subnav 20 px.
  - Inicio 1366/1920 (0.17–0.18): `section._3LyJ3W_card` «Últimas compras» nace en la columna derecha (x1029 305×158)
    y se vuelve ancha (x280 733×396) cuando desaparece `div._3LyJ3W_columns` «Clientes» (1054×83 → nada). A 820 la
    tarjeta aparece de la nada (→ 772×286 en y=514). La rejilla depende de qué datos llegan primero.
  - /access 844 (0.106): `div._9jkGvW_headerMeta` «Actualización cada 15 s» pasa de x646 y150 174×31 a x24 y196 303×31 y
    empuja `div._9jkGvW_filters` y=205→252. Además `.th5iMq_topRight` cambia de ancho al pasar de «CONECTANDO» a «EN VIVO».
- Sin desplegar nada más. Stack local y contenedores e2e detenidos.

## 2026-12-20 00:50–02:45 UTC · Panel a034872 y 9168413 desplegados, limpieza del VPS y capataz ronda 7 (claude-code, PC de Adam)

- **Despliegues del panel** (subida en flujo `docker save | ssh docker load`, `remote-recreate.sh manager`, smoke
  `/login` y `/api/v1/health` 200, healthy):
  - a034872 → imagen `1927bcd409cb`; respaldo `experiencebt-admin:rollback-20261220-ronda5` (= 2871f47, `4699130ceef5`).
  - 9168413 (incluye 8db48cd) → imagen `87a9976c2964`; respaldo `experiencebt-admin:rollback-20261220-nivel5` (= a034872).
- **Limpieza del disco** (Adam: «Sí, borra esos dos» en tarjeta y «Límpialo»): borrados, sin contenedor que los usara,
  `experiencebt-admin:rollback-20261219-{ronda3,panel,ronda4}` y `experiencebt-feria-web:rollback-20261219-pases`.
  `docker image prune` y `builder prune` liberaron 0 B. Se dejó `experiencebt-worker:rollback-20261219-seguridad`
  porque el otro respaldo del worker es la misma imagen que corre. Disco: 99 % → 90 % (7.5 GB) → 94 % (4.4 GB) tras
  el despliegue y crecimiento ajeno. Respaldos vivos: panel ronda5 y nivel5; api qrdinamico; worker seguridad y
  qrdinamico; taquilla seguridad; tienda qr.
- **Capataz ronda 7** (local, 9168413, 11 anchos, claro y oscuro; logs `C:\dev\datos\capataz\auditoria-20261219\r7-admin-*.log`,
  informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-19_{2014,2033,2041,2048,2055,2101}`): 0 / 0 / 1.5 / 0 / 2.2 / 2.7.
  Arreglado frente a la ronda 5: tirador de columnas, orden huérfana en /orders a 820/844, botón de tema.
  Quedan bloqueos: CLS en /dashboard (0.116–0.174, peor a 1366/1536) y en el evento a 360–430 (0.145); tabla de
  /orders y /sales a 1366 (1059 en 1052 px). Graves: íconos en plata cuentan como grises (menú lateral, barra móvil y
  pestañas del evento); fuente Inter sola en teléfono/tablet; cuerpo 12 px en el evento; 5–6 radios en evento, /orders
  y /sales; h1 de /access 28 px contra 38–44; /reports 6 tamaños en teléfono; filas de 56 px en el evento; tarjeta
  «Próximo evento» sin :active; evento a 360 con hueco de 661 px, sin h1 y cargando tras 8 s.
- Pendiente: siguiente ronda de arreglos del panel con esa lista (la hace el hilo de diseño); disco del VPS al 94 %.

## 2026-12-20 01:00–02:00 UTC · Panel «de 2 a 5»: procesos, jerarquía y limpieza; disco del VPS (claude-code, nube, hilo «Cromo y escenario»)

- Pedido de Adam: «Mejora todo el entorno aún más… procesos, UI UX, jerarquía visual, limpieza… como si estaba en 2 y
  ahora en 5». Después: «Límpialo» (disco al 99 %) y «Limpia y continúa».
- 2ede4dc, 8db48cd y 9168413 en `main`: portada compacta del evento fuera del Resumen; pestañas con títulos de segundo
  nivel; Órdenes del evento con folio corto, total a la derecha y tarjetas en el celular; Accesos con una acción
  principal; trato de tú en Conversación y Equipo («Bóveda» pasa a «Contraseñas»); detalle de orden en español (antes
  «Pago completed · CASH · cash_cmx…»), sin bloques vacíos; «Un job por paso» y «venue» fuera; fechas en hora de México;
  ficha del cliente sin el enlace a la tienda repetido.
- Disco del VPS: se borraron con aprobación de Adam los respaldos del panel ronda3, panel y ronda4, y el de la tienda
  «pases». Quedó al 90 % (7.5 GB libres). Respaldos vivos: panel ronda5, API qrdinamico, worker seguridad y
  qrdinamico, taquilla seguridad, tienda qr.
- Capturas de antes y después en `/mnt/project-files/capturas/panel-nivel5-*.png` (archivos del proyecto, no repo).
- Tienda revisada: precio final $52 en portada y /boletos; sin cambios.

## 2026-12-20 03:45–04:40 UTC · App pública ronda 7: capataces visuales y QR validado contra la API (claude-code, nube, hilo «Elevar UI/UX de la app móvil nativa»)

- **Adam (03:45):** «Aplica todo de la forma más profesional que tú consideres».
- **QR dinámico validado:** el texto que arma la app (vectores de `QrDinamicoTest.kt` y `QrDinamico.swift`) es idéntico
  byte a byte al de `buildTicketQr` de `packages/crypto`, y `verifyTicketQr` lo acepta en su ventana y lo rechaza a
  los 60 s. Falta solo la prueba física en el torniquete con una orden real.
- **Capataces visuales** (uno por plataforma, con las 70 capturas de bd21799 en `C:\dev\datos\capataz\experiencebt-app-publica\r7\`):
  12 hallazgos en Android y 14 en iOS, corregidos en 62705d0. Boleto que cabe entero en teléfono chico y SE (QR ≥ 232),
  nada visible bajo la barra flotante de iOS, Comprar oscuro en grafito (adiós bloque plateado), fechas sin cortes,
  pestaña «Mis boletos» entera a 1.3/2.0, fecha de apertura dentro del héroe, tableta centrada, sin «$50» inventado
  sin red.
- CI 50578018518 (62705d0) en verde: Android pruebas + emulador, iOS simulador. Capturas en `...\r8\`.
- Calificación a ojo de los capataces: 8.5–9 por pantalla. Quedan: riel lateral en tableta Android, 5–6 tamaños de
  letra en Inicio/Comprar (el canon pide 4), texto «venta cerrada» repetido en Comprar.
- Disco C de la PC con ~103 GB libres (debajo de los 150 de la regla): limpiar antes de más builds locales.
- Web, admin, API: no aplica. Nada se desplegó.

## 2026-12-20 00:59–01:50 UTC · App pública ronda 6: jerarquía de app nativa y QR dinámico (claude-code, nube, hilo «Elevar UI/UX de la app móvil nativa»)

- **Adam (00:57 y 00:59):** «La uiux de teléfonos y jerarquía visual de un móvil nativo app tiene un 2 de 10… utiliza
  múltiples capataces… igual que la web» y «como si estaba en 2 y ahora en 5».
- Diagnóstico y canon en `.ai/drafts/app-publica-ronda-6.md` (arcoíris por pestaña, todo pesaba igual, tres llamados en
  Comprar, insignia «1» fija, 6–7 tamaños de letra y QR fijo que ya no entra en el torniquete).
- Capataces: Android y iOS en paralelo (rediseño + QR dinámico), revisor independiente (0 errores de compilación, 13
  hallazgos, todos corregidos), y revisión a ojo de 42 capturas de CI.
- Commits en `main`: 76a1925 (ronda 6), ce9ed01 (hallazgos del revisor), bd21799 (letra 2.0).
- **Qué cambió:** neutros con un solo primario rosa mexicano por pantalla, cromo solo en pase y marca, barra inferior
  monocroma con punto (sin número), listas agrupadas, Inter Tight / Inter / JetBrains Mono (adiós Geist), «Tu acceso»
  arriba del héroe, Comprar con un solo llamado en la barra fija («Pagar $N» o «Avisarme»), fecha de apertura real.
- **QR dinámico** en Android (`data/Pases.kt`, prueba `QrDinamicoTest.kt`) e iOS (`Data/QrDinamico.swift`): `/orders/:id/passes`,
  desfase con `serverTime`, HMAC por ventana de 15 s, payload idéntico a la web, reloj en vivo, «Cambia en N s»,
  «Usado», copia sin señal en la cartera; si nunca bajó: «Conéctate una vez para activar tu QR». Ya no se usa `/qrcodes`.
- CI 50564385420 (76a1925) en verde: Android pruebas + emulador, iOS simulador. Capturas en
  `C:\dev\datos\capataz\experiencebt-app-publica\r6\` y antes/ahora en `/mnt/project-files/app-ronda-6/`.
- Calificación a ojo: de 2/10 a ~8/10. Falta para 10: probar `/passes` con una orden real en el teléfono y el
  torniquete, letra 2.0 de bd21799 sin capturas aún, Comprar oscuro con la tarjeta plateada muy clara.
- Web, admin, API: no aplica. Nada se desplegó (las apps no van al servidor).

## 2026-12-20 00:10–01:10 UTC · Panel: arreglos de la ronda 5 del capataz (claude-code, nube, hilo «Cromo y escenario»)

- Ronda 4 en producción (2871f47, respaldo `experiencebt-admin:rollback-20261219-ronda4`); la ronda 5 dio 0/10
  con menos bloqueos.
- a034872 en `main`: el estado del evento va en su propio renglón (el brinco al cargar se reprodujo en local con
  0.094 y queda en 0). El tirador de columnas solo aparece al pasar por el encabezado. Las filas sin virtualizar
  crecen con datos largos. El botón de tema se ve presionado al tocarlo. Íconos del menú en plata brillante.
  Titulares en Space Grotesk. Radios de Evento a 8/12/16/24. Las cifras de cuatro van en cuatro columnas o en dos y
  dos.
- Bug corregido: la gráfica de métodos de pago en Órdenes decía «208 Pagos» con $208 cobrados.
- Se le pidió a la PC de Adam desplegar con respaldo `experiencebt-admin:rollback-20261220-ronda5` y correr la ronda 6.
  packages/ui cambió: la tienda no se redespliega en esta vuelta.

## 2026-12-19 23:30–00:30 UTC · Panel 2871f47 desplegado y capataz ronda 5 (claude-code, PC de Adam)

- **Despliegue:** admin desde main 2871f47 (`tsc` en verde), compiló al primer intento; imagen `4699130ceef5`. Respaldo
  `experiencebt-admin:rollback-20261219-ronda4` (= b1a5e232d5e5). Subida en flujo (`docker save | ssh docker load`) y
  `remote-recreate.sh manager`; healthy, `/login` y health 200. Disco 94 % → 95 % (3.8 GB). Ningún respaldo borrado.
- **Capataz ronda 5** (local con el mismo código, cuenta sembrada `admin@demo.boletera.com`, evento
  `evt_clasiconacionalazteca_ft45j9`, 11 anchos × 2 temas, sin caídas; logs `r5-admin-*.log`): 0–1/10. Bloqueos que
  quedan: /orders y /reports con un asa de 7×36 px pegada (1366, 1920, 3440); /orders a 1366: tabla 1059 en 1052,
  «Taquilla» encimado y un texto de 205 en 162 px; CLS de /dashboard 0.116–0.129 (430, 820, 1366, 1920) y del evento
  0.145 (360). Graves: íconos grises (dashboard y evento), /events con cuerpo 12 px contra 14 en las demás, 5 radios
  y filas apretadas en el evento, h1 del evento 44 contra 38, botón de tema sin :active (360, 430, 820), Inter sola,
  /reports 6 tamaños en el teléfono, tarjeta huérfana en /orders a 820/844. Ya no salen: ceros y vacíos de /access,
  botones de /team y /access, folio, fecha encimada en /events, tarjetas huérfanas de /reports y /access.
- **Cómo mide el capataz** (`C:\dev\scripts\capataz\capataz.mjs`): CLS con `PerformanceObserver('layout-shift',
  buffered)` desde `addInitScript`, sin cambios con input reciente, en carga en frío de Chromium con la sesión
  guardada y el tema oscuro/claro forzado (l. 811). Presión: mueve el mouse al centro del control, `mouse.down`, espera
  140 ms y compara la firma de estilos con reposo y hover; en táctil (≤ 1180) es grave (l. 240–260).
- Web, API, Android/iOS: no aplica.

## 2026-12-19 22:45–23:35 UTC · Panel: arreglos de la ronda 4 del capataz (claude-code, nube, hilo «Cromo y escenario»)

- 2871f47 en `main`. Bloqueos: el tirador de la última columna del DataTable salía 6 px y Reportes y Órdenes se movían
  de lado; la fecha del folio en Órdenes se partía en tres renglones; Eventos en el celular pasa a un cartel por renglón.
- Graves: blancos de 44 px en Equipo, Acceso, Auditoría y Configuración. Ya no quedan tarjetas solas en Órdenes,
  Reportes ni Acceso. Acceso sin lecturas muestra un solo estado en lugar de cinco ceros y dos avisos vacíos. El título
  del evento queda al nivel de los demás. Los tamaños 13, 15 y 17 px pasan a 14 y 16.
- No se reprodujo en local el CLS de Inicio y Evento (0.00–0.01 con CPU 4× y red lenta) ni el botón de tema en el
  celular (al tocarlo cambia bien). Se le pidió a la PC de Adam desplegar el panel con respaldo
  `experiencebt-admin:rollback-20261219-ronda4` y correr la ronda 5.
- Local: se creó un operador de plataforma de prueba solo en la base local (no está en el repo).

## 2026-12-19 22:38–23:20 UTC · Capataz del panel ronda 4, sin desplegar (claude-code, PC de Adam)

- Panel local desde main 635e803 (código del admin = 992cd2a, lo que está en producción), pila aparte
  `C:\dev\temporal\ebt-e2e\arrancar-1219b.sh` (API 4631, admin 3632, proxy 3634) sobre `ebt-e2e-pg`/`ebt-e2e-redis`,
  que se encendieron para la corrida y se volvieron a apagar. 11 anchos × 2 temas, tandas de 2 con sesión fresca,
  **sin caídas**. Logs `r4-admin-*.log` en `C:\dev\datos\capataz\auditoria-20261219\`.
- **0/10 en todos los anchos**, pero bajó mucho: 3–7 bloqueos por tanda (ronda 2: 17–24).
- **Bloqueos:** /reports (método de pago) y /orders desbordan 6 px a 1366–3440 (1058 en 1052); el folio «ORD-…» queda
  encimado en /orders (laptop); en /events (teléfono) la fecha se encima en la tarjeta. Pósters 404 = seed local.
- **Graves:** /dashboard cuerpo 12 px, 8 tamaños, íconos grises (también en el evento), Inter sola, CLS 0.22, tema sin
  :active; /access 5 ceros, 4 vacíos, botones de 40 px; /team botones de 20 px; /orders letra 14 contra 12; h1 del
  evento 52 contra 38; tarjetas huérfanas en /reports, /access y /orders; evento en teléfono: 5 radios, filas
  apretadas, CLS 0.145; /events dos tarjetas por renglón en el teléfono.
- Web, API, Android/iOS: no aplica (solo auditoría).

## 2026-12-19 21:30–22:50 UTC · Admin 7b19417 y tienda con QR dinámico desplegados (claude-code, PC de Adam)

- **Admin (21:45):** desde main 7b19417 (clon `C:\dev\temporal\ebt-api-1219`; `tsc` del admin en verde, sin pruebas
  propias), imagen `b0b69a20dbb9`, healthy, `/login` y health 200. Respaldo `experiencebt-admin:rollback-20261219-ronda3`
  (= e18ad424334d). Después otra sesión subió encima `b1a5e232d5e5` desde 992cd2a (entrada de abajo).
- **Tienda con QR dinámico (22:40):** se esperó a que la API diera 401 (no 404) en `GET /api/v1/orders/:publicId/passes`.
  Build desde main 992cd2a (incluye 21834eb): tres corridas fallaron al bajar las 11 familias de Google Fonts dentro de
  Docker (una petición suelta sí respondía; internet lento), la cuarta pasó. Imagen `b69d26ca74d8`. Respaldo
  `experiencebt-feria-web:rollback-20261219-qr` (= 32eb87b1d9da). Subida en flujo (`docker save | ssh docker load`, sin
  tar en disco) y `remote-recreate.sh web`; `ebt-web` healthy. Disco: 91 % → 94 % (4.8 GB libres).
- **Verificado:** `/` y `/boletos` 200, `/resale` 307; `/orders/<id>` 200; `/passes` sin llave 401; los chunks de la
  página traen «Cambia en» y ya no tienen «PDF». **Falta ver el QR girando en una orden real:** la única orden
  COMPLETED de la Feria es la «Prueba de pago de $1» (a7b5fd31…; las otras 10,192 son de FICTI) y la página pide la
  llave de la orden, que vive en el navegador del comprador; no se sacó de la base. Lo comprueba Adam abriendo el enlace
  de su compra de prueba en el teléfono.
- **Capataz ronda 4 del panel:** se cortó; otra sesión apagó la base de prueba (`ebt-e2e-pg`/`ebt-e2e-redis`) a mitad.
  Pila aparte que dejé lista: `C:\dev\temporal\ebt-e2e\arrancar-1219b.sh` (API 4631, admin 3632, proxy 3634).
- Web, admin: hecho. API: sin cambios míos. Android/iOS: la app del comprador no tiene QR dinámico todavía (pendiente).

## 2026-12-19 21:55–22:45 UTC · Panel (manager) desplegado desde main 992cd2a (claude-code, PC de Adam)

- **Adam (tarjeta, 21:53 UTC):** «Sí, súbelo» (panel con Equipo, Conversación, arreglos de Reportes/Órdenes y ritmo).
- Build desde `git archive` de main 992cd2a en `C:\dev\temporal\ebt-admin-1219c`, `rebuild-and-push.ps1 -Preset
  manager -ApiPublicBase https://admin.experiencebt.com.mx`. Las cuatro primeras corridas fallaron al bajar Inter /
  Inter Tight de Google Fonts (internet de la casa lento: 3–9 s por archivo); la quinta pasó. Imagen `b1a5e232d5e5`.
- Respaldo `experiencebt-admin:rollback-20261219-panel` (= b0b69a20dbb9, lo que estaba arriba). Subida a mano
  (`docker save | gzip` → `scp` → `docker load` → `remote-recreate.sh manager`). healthy. Disco: 93 % (5.8 GB).
  No se borró ningún respaldo.
- Smoke: `/login`, health, `/events/x/team` y `/events/x/conversation` 200; login en claro y oscuro a 390 y 1366 bien.
- Notado, no tocado: con un tema guardado en el navegador, `/login` da React #418 (hidratación: el tema se lee de
  `localStorage` en `app/layout.tsx`, desde e1035bf «Cromo»). La página se recupera sola; sin tema guardado no aparece.
- Volver atrás: `docker tag experiencebt-admin:rollback-20261219-panel experiencebt-admin:latest` y
  `bash scripts/remote-recreate.sh manager` en `/opt/experiencebt`.
- Panel local de prueba apagado (contenedores `ebt-e2e-pg`/`ebt-e2e-redis` detenidos; `docker start` para volver).
- Web, admin: hecho. API: sin cambios. Android/iOS: no aplica (pantallas del panel web).

## 2026-12-19 21:58–22:20 UTC · Respaldos viejos de ExperienceBT borrados en el VPS (claude-code, PC de Adam)

- **Adam (tarjeta 21:55):** «¿Borro los respaldos viejos del servidor para liberar disco?» → «Sí, deja solo el último».
- **Antes:** `/` al 94 % (4.4 GB libres). Sin `docker load` ni build en curso; ningún contenedor usaba lo borrado.
- **Borrado (`docker rmi` de etiquetas exactas):** `experiencebt-admin:rollback-20261219-ritmo` (6eb2c3080b9d),
  `experiencebt-admin:rollback-20261219-ronda2` (a7f731287876), `experiencebt-api:rollback-20261219-sinreventa`
  (097c524926de). `docker image prune -f` (sin `-a`): 0 colgantes.
- **Después:** 91 % (7.2 GB libres, +2.8 GB).
- **Respaldo que queda por servicio:** api `rollback-20261219-qrdinamico` (b6edde0cbb1c); admin `rollback-20261219-ronda3`
  (e18ad424334d; la etiqueta `rollback-20261219-panel` apunta a la misma imagen que `latest`, no ocupa disco);
  worker `rollback-20261219-seguridad` (96437630d923; `rollback-…-qrdinamico` = la misma que `latest`);
  feria-web `rollback-20261219-pases`; taquilla `rollback-20261219-seguridad`; corporate sin respaldo (solo `latest`).
- **Intactos:** `experiencebt-api:6bd3bd6` (lo usa `ebt-api-copia`), todo `bt-*`/`blackticket`, volúmenes y bases.
- **Verificado:** `ebt-api` healthy, `https://feriapuebla.experiencebt.com.mx/api/v1/health` 200, tienda `/` 200.

## 2026-12-19 21:41–21:56 UTC · API con QR dinámico en producción (claude-code, PC de Adam)

- **Adam (tarjeta 21:40):** «¿Subo ya el QR dinámico a producción, con la API y la tienda?» → «Sí, súbelo».
- **Build:** clon limpio `C:\dev\temporal\ebt-qrdin-1219` en edc47bb (trae e72e943, 6b312e3 y 21834eb; sin
  migraciones), `rebuild-and-push.ps1 -Preset api-worker` sin `-Push`. API nueva `a8aba9476d15`. El worker salió
  **idéntico** al que ya corría (todo de caché, mismo build de las 08:42 de 5c1a80d): no se recreó.
- **Respaldos:** `experiencebt-api:rollback-20261219-qrdinamico` (= b6edde0cbb1c, la de la reventa apagada) y
  `experiencebt-worker:rollback-20261219-qrdinamico` (= 0eafc68c8e99, el mismo que corre).
- **Subida en flujo** (`docker save | ssh … docker load`, sin tar en el VPS) porque el disco estaba al 96 % (3.0 GB
  libres) y el tar completo no cabía con margen. Disco después: 96 % (3.0 GB). No se borró nada.
- `remote-recreate.sh --dry-run api` y luego `remote-recreate.sh api`: healthy a los ~10 s. Traefik, DNS y BD sin tocar.
- **Smoke (solo lectura, sin órdenes):** health 200, `/` 200, `/boletos` 200, `discovery/events/feria-puebla-2027` 200,
  `GET /api/v1/orders/ABCDEFGH/passes` sin token → 401 («requires capability token»), `/orders/X/passes` → 400 por
  validación. Logs a 2 min: solo mis pruebas; worker con 5 `API_UNREACHABLE` mientras arrancaba el api (21:51:28–33),
  como en la mañana.
- **Efecto:** desde ya, en acceso, los boletos de compras en línea **solo entran con el QR dinámico** (6b312e3) y el
  correo lleva el enlace a los pases. La tienda con los pases (21834eb) la sube el hilo de diseño; avisado al
  coordinador que ya puede construir (sugerido subir en flujo por el disco).
- **Volver atrás:** `docker tag experiencebt-api:rollback-20261219-qrdinamico experiencebt-api:latest` y
  `cd /opt/experiencebt && bash scripts/remote-recreate.sh api`.
- Web: pendiente (hilo de diseño). API: hecho. Worker: sin cambios. Android/iOS: la app del comprador no muestra pases
  aún; pendiente revisar que consuma `/passes` (no se tocó).

## 2026-12-19 21:25–21:50 UTC · Tienda: pases con QR dinámico (claude-code, nube, hilo «Cromo y escenario»)

- Pedido de Adam (citado por el hilo de seguridad): «Y que sean boletos de qr dinámico en el correo va».
- 21834eb en `main`: `apps/web/lib/dynamic-qr.ts`, `components/OrderQrCards.tsx` reescrito. La orden pide
  `/orders/:publicId/passes`, guarda copia en localStorage (`ebt.pases.<publicId>`) para abrir sin señal y firma la
  ventana de 15 s con WebCrypto. Reloj en vivo, «cambia en N s», barra y estado «Usado». Firma comprobada contra
  `verifyTicketQr` de packages/crypto con la API local.
- Sin PDF para compras en línea (la API da 400): fuera de la orden y de Mi cuenta. Textos de ayuda y TrustRow
  actualizados.
- Despliegue: la tienda espera a que la API de producción tenga `/passes` (hoy 404). El hilo de seguridad sube api y
  worker (e72e943, 6b312e3) y la PC de Adam despliega la tienda después, con respaldo `rollback-20261219-qr`.

## 2026-12-19 19:55–21:45 UTC · Admin 4ab4156 desplegado y capataz del panel ronda 3 (claude-code, PC de Adam)

- **Adam (tarjeta 19:54):** «Sí, borra esos dos» (admin `…-cromo-r1` y api `…-canal`). Al ir a borrarlos ya no
  existían: otra sesión había limpiado antes y se llevó también `experiencebt-admin:rollback-20261219-cromo` y
  `experiencebt-api:rollback-20261219-seguridad`, que había que conservar. Disco tras la limpieza ajena: 90 % (7.9 GB).
- **Admin:** desde main 4ab4156 (cortes de caja como lista en el teléfono, cartel de respaldo, blancos de 44 px,
  pasarela en español), imagen `e18ad424334d`, healthy, `/login` y health 200. Respaldo
  `experiencebt-admin:rollback-20261219-ronda2` (= a7f731287876). Subida a mano (`docker save` → `scp` → `docker load`
  → `remote-recreate.sh manager`). Disco después: 92 % (5.8 GB libres).
- **Capataz ronda 3** (panel local desde 4ab4156, 11 anchos × 2 temas): sigue 0/10. La pila local se reinició dos
  veces a mitad de corrida (465 «conexión rechazada», 500/502 en /sales y /reports): esas páginas no cuentan.
  Bloqueos reales que quedan: tabla de /orders 1058 px en 1052 a 1366 (6 px de desborde) con el código de orden
  encimado; montos de /reports que se salen de su caja a 360 («$186,580.00» 117 en 82 px); tabla de método de pago de
  /reports de lado en el teléfono (840 en 310); objetivos de 15–17 px en /access y /dashboard. Graves: íconos de
  navegación grises, letra 12/14 px entre páginas, tarjetas huérfanas, 8 tamaños de letra, ceros y vacíos apilados en
  /access, CLS 0.11–0.17. Mejoró respecto a la ronda 2: contraste de /access y botones de 16 px de /reports ya no
  salen. Logs `r3-admin-*.log` y `r3b-admin-*.log` en `C:\dev\datos\capataz\auditoria-20261219\`.
- **Pendiente:** main ya trae e521fcf..ea1a525 (Equipo y accesos, Conversación, portada sin salto, retoques de
  teléfono y tableta) sin desplegar en el admin.
- Web: no aplica. Admin: hecho. API: no aplica. Android/iOS: no aplica (panel solo web).

## 2026-12-19 21:17–21:25 UTC · Correo encendido: ExperienceBT envía por Brevo (claude-code, PC de Adam)

- **Adam (21:16):** «Brevo está en el server, de hecho Black Ticket ya lo utiliza; tú conéctate a él, es el único
  pendiente».
- Hallazgo: `bt-api` (Black Ticket) en realidad no tiene llave de Brevo, solo `MAIL_FROM`. La cuenta de Brevo del
  servidor (empresa «Nexara», la misma llave que usan `zynoratek-web-1`, `mailing-agentes` y `monitor`) sí tiene
  **experiencebt.com.mx autenticado y verificado** (y blackticketapp.com, nexara.com.mx, zynoratek.com, udlagora.com).
  Consulta solo de lectura a `/v3/senders` y `/v3/senders/domains`. Ojo: Brevo rechaza la IPv6 del Hetzner; desde el
  host hay que usar `curl -4` (los contenedores salen por IPv4, autorizada).
- Cambio en el Hetzner: respaldo `/opt/experiencebt/.env.bak-20261219-211913-brevo`; `BREVO_API_KEY` copiada de
  contenedor a archivo sin mostrarla (89 caracteres, `xkeysib-`). Remitente sin cambio: `MAIL_FROM` =
  `boletos@experiencebt.com.mx`, `MAIL_BRAND` = ExperienceBT. `scripts/remote-recreate.sh api worker` (dry-run
  primero); los dos «healthy» con la llave cargada. Volver atrás: copiar el respaldo sobre `.env` y recrear.
- Prueba única a Adam desde `ebt-api` (`/v3/smtp/email`): HTTP 201, messageId
  `<202612192120.32677260790@smtp-relay.mailin.fr>`; Brevo la marca entregada (15:20:03 MX) y abierta.
- Smoke: `/`, `/api/v1/health` y `/api/v1/discovery/events/feria-puebla-2027` dan 200; worker sin fallas después del
  arranque (5 «API_UNREACHABLE» solo mientras el api arrancaba). Notado, no tocado: algo interno pide cada 30 s
  `/api/v1/discovery/events/feria-puebla-2027` con un host sin tenant (404 «Tenant not found») y uno `/api/health`;
  el público responde 200.
- Pendiente: (al) queda solo para Black Ticket.

## 2026-12-19 19:54–20:00 UTC · Reventa apagada en producción: API b6edde0cbb1c (claude-code, PC de Adam)

- **Adam, tarjeta 19:54:** «Sí, súbela ya» a «¿Cambio ya la API en producción para que la reventa quede apagada?».
- `bash scripts/remote-recreate.sh api` en `/opt/experiencebt` con `experiencebt-api:latest` = `b6edde0cbb1c` (e0360b6,
  entrada de las 17:13). Healthy a los 30 s. Sin migraciones; Traefik y DNS sin tocar.
- **Smoke:** feriapuebla health 200, `/` 200, `/boletos` 200, `discovery/events/feria-puebla-2027` 200;
  `GET` y `POST /api/v1/resale/listings` → 410 «La reventa de boletos no está disponible.».
- **Logs (3 min):** sin errores nuevos. Siguen dos ruidos que ya existían: avisos de webhooks de CentumPay «no es de esta
  plataforma» y un `Tenant not found` en `discovery/events/feria-puebla-2027` **cada 30 s** desde un host interno (por
  el host público responde 200). Parece un chequeo de salud con host que no es de ningún cliente; sin revisar.
- **Respaldo:** `experiencebt-api:rollback-20261219-sinreventa` (= 097c524926de). Volver atrás: `docker tag
  experiencebt-api:rollback-20261219-sinreventa experiencebt-api:latest` y `bash scripts/remote-recreate.sh api`.
- Disco del servidor 90 % (7.9 GB libres) tras recrear. No se borró nada. `ebt-api-copia` sin tocar.
- Web, admin: hecho antes (entrada 17:10). API: hecho. Android/iOS: no aplica (la app no tiene reventa en uso; sin
  revisar a fondo).

## 2026-12-19 17:10–18:20 UTC · Tienda y admin desde 65e783d (sin reventa) y capataz ronda 2 (claude-code, PC de Adam)

- **Adam (17:10):** «si» a subir la tienda de la Feria.
- **Tienda:** primero subió la imagen de 5c1a80d (traía reventa); en seguida se recompiló y subió desde 65e783d
  (clon `C:\dev\temporal\ebt-api-1219`, `-Preset web -ApiPublicBase https://feriapuebla.experiencebt.com.mx -Push`).
  Imagen `32eb87b1d9da`, healthy; `/` y `/boletos` 200; `/resale` y `/resale/vender` → 307 a `/`. Respaldo
  `experiencebt-feria-web:rollback-20261219-pases` (= 48b31a21ebce, la de antes de hoy).
- **Precio:** la Entrada General se ve a **$1** (`basePrice` 1, `fees` 0 en `/pricing/calculate-cart`): quedó de la prueba
  de pago del 18-12. Por eso no aparece «Incluye $X de cargo por servicio» (solo sale si el cargo es mayor a 0). La venta
  dice «muy pronto». Falta que Adam diga precio y cargo reales.
- **Admin:** desde 65e783d (ritmo de venta, arreglos del capataz, sin interruptor de reventa), imagen `a7f731287876`,
  healthy, `/login` y health 200. Respaldo `experiencebt-admin:rollback-20261219-ritmo` (= 6eb2c3080b9d). El `docker save`
  de `push-images-to-hetzner.ps1` falló una vez sin dejar el tar en `%TEMP%`; se subió a mano (`docker save` a
  `C:\dev\temporal`, `scp`, `docker load`, `remote-recreate.sh manager`).
- **Disco del servidor:** 97 % (2.4 GB libres). No se borró nada. Ojo: `experiencebt-api:6bd3bd6` la usa `ebt-api-copia`.
- **Capataz:** tienda en producción **9.8/10** (solo `canon-titulo`: 48 px teléfono, 72 px escritorio). Panel local
  desde 65e783d, 11 anchos × 2 temas, por tandas de 2 anchos con sesión fresca: sigue 0/10, pero sin desborde en /orders
  y /sales. Quedan como bloqueos reales: tabla «Taquilla · Cierre · Efectivo esperado · Turno» de /reports (450 px en
  310) y montos que se salen de su caja en /reports; el resto de bloqueos son los pósters del seed local que no existen
  (y el título encimado con la imagen rota, que sí pide un cartel de respaldo). Graves: contraste 3.9:1 en /access (42),
  botones de 16 px de alto en /reports (35), íconos grises (13), tarjetas huérfanas (10), letra 12/14 px entre
  páginas (10), filas de «Por resolver» a 4 px (9), tema sin :active (8), 5 radios, 8 tamaños, CLS 0.145 en el resumen
  del evento. Informes `C:\dev\datos\capataz\ebt-admin-1219\2026-12-19_1139` a `_1210`, logs `r2-admin-*.log` en
  `C:\dev\datos\capataz\auditoria-20261219\`.
- Web, admin: hecho. API: la imagen sin reventa espera el sí de Adam (entrada de abajo). Android/iOS: no aplica.

## 2026-12-19 17:13–17:35 UTC · Reventa apagada: API e0360b6 lista en el servidor, sin recrear (claude-code, PC de Adam)

- **Adam (17:11):** «reventa es ilegal». El código (e0360b6) hace que toda ruta `/api/v1/resale` responda 410.
- **Imagen:** clon limpio `C:\dev\temporal\ebt-sinreventa-1219` en e0360b6, `rebuild-and-push.ps1 -Preset api`, luego
  `push-images-to-hetzner.ps1 -Images 'experiencebt-api:latest'`. Imagen `b6edde0cbb1c` ya es `experiencebt-api:latest`
  en el servidor, **pero `ebt-api` sigue con la anterior (097c524926de): la reventa sigue viva en producción.**
- **Respaldo:** `experiencebt-api:rollback-20261219-sinreventa` (= 097c524926de). Simulacro
  `remote-recreate.sh --dry-run api` correcto (solo api, sin Traefik/DNS/migraciones).
- **Base (solo lectura):** `ResaleListing` 0 filas, `ResaleOffer` 0 filas. Nadie usó la reventa.
- **Falta:** el sí de Adam en el hilo para `cd /opt/experiencebt && bash scripts/remote-recreate.sh api`; el sí del
  coordinador no cuenta como suyo. Después: smoke (health 200, tienda `/` 200, `GET /api/v1/resale/listings` → 410,
  logs 2 min). Volver atrás: `docker tag experiencebt-api:rollback-20261219-sinreventa experiencebt-api:latest` y
  recrear api.
- **Notado, sin tocar:** 65e783d (web y admin sin reventa) no va en esta imagen y no se ha construido; disco del
  servidor 97 % (2.2 GB libres), `docker image prune` no liberó nada; `ebt-api-copia` (6bd3bd6) trae reventa pero no
  tiene ruta pública; e0360b6 lleva una línea Co-Authored-By (regla 9), sin reescribir historia.

## 2026-12-19 08:15–09:00 UTC · Seguridad «1 de 10» desplegada: api, worker y taquilla (claude-code, PC de Adam)

- **Adam, tarjeta 08:07:** «Sí, despliega desde tu PC» (revisar en solo lectura y desplegar api, worker y taquilla).
- **Revisiones previas (solo lectura, sin mostrar valores):** `INTERNAL_API_SECRET` y `JWT_SECRET` definidas, 64
  caracteres, sin `REPLACE_ME`. Personal activo sin organización: 0 filas (nadie recibe 403 nuevo). Único SUPER_ADMIN
  `admin@experiencebt.com.mx` con `provider=email` (entra con contraseña, no le afecta el cambio de Google).
- **Hallazgo:** `ebt-worker` corría desde el 03-09 con `pumpkin-worker:latest` (imagen ya borrada del host; solo la
  tenía el contenedor). El código del worker solo cambió dependencias desde entonces (940f39b) y manda el mismo
  `X-Internal-Secret`. Respaldo hecho con `docker export | docker import` (no se pudo `docker commit`).
- **Build:** clon limpio `C:\dev\temporal\ebt-sec-1219` en 5c1a80d (5c1a80d solo toca admin), `rebuild-and-push.ps1
  -Preset api-worker` y `-Preset taquilla -ApiPublicBase ''` (`NEXT_PUBLIC_API_URL=/api/v1`, igual que antes).
  Imágenes: api `097c524926de`, worker `0eafc68c8e99`, taquilla `583a63bd3b2e`.
- **Respaldos:** `experiencebt-api:rollback-20261219-seguridad` (= c676dcb38503), `experiencebt-taquilla:…` (=
  607961b38982), `experiencebt-worker:…` (= 96437630d923, export del contenedor viejo). Sin migraciones ni respaldo de BD.
- **Smoke:** api y worker healthy 08:48; taquilla healthy 08:55. Health 200 (feriapuebla, admin, taquilla); tienda `/` y
  `/boletos` 200; taquilla `/login` 200 (`taquilla.feriapuebla…` redirige 308 a `taquilla.experiencebt.com.mx`); admin
  `/login` 200. Worker: 3 «fetch failed» solo mientras arrancaba la API; después 0 fallas en 5 min con schedule-tick,
  reconcile-banorte-spei, release-expired-holds y process-pending-payouts en verde. API sin «internal secret» ni
  errores nuevos (siguen los `Tenant not found` de `discovery/events/feria-puebla-2027` y avisos de webhooks de
  CentumPay de otra plataforma, como antes). No se creó ninguna orden.
- **Volver atrás:** `docker tag experiencebt-<api|worker|taquilla>:rollback-20261219-seguridad
  experiencebt-<…>:latest` y `bash scripts/remote-recreate.sh api worker taquilla` en `/opt/experiencebt`.
- Disco del servidor 93 % (5.3 GB libres). Web, API, taquilla: hecho. Android/iOS: no aplica (sin cambios en las apps).
- Notado, no tocado: los commits de seguridad llevan `Co-Authored-By: Claude`, contra la regla 9 de Adam.

## 2026-12-19 07:35–08:45 UTC · Auditoría de seguridad «1 de 10»: 23 arreglos en API, pagos y taquilla (claude-code, nube)

- Pedido de Adam: «mega penetra seguridad a full… trabájatelo toda la noche». Este hilo tiene toda `apps/api` y
  `packages/payments`; el hilo de diseño tiene web, admin, ui y sitio. Sin ataques a producción; todo con pruebas locales.
- Arreglado en `main` (nada desplegado), de lo más grave a lo menos:
  - Cuentas ajenas: Google/Microsoft ya no entran a una cuenta por coincidir el correo (6704fa3); la sesión opcional
    lee rol, organización y sesión de la base (874b59d); una cuenta con el correo de otro sin verificar ya no ve,
    transfiere, revende ni pide el QR de sus boletos (9c76f67, 947d469); personal sin organización ya no ve a todos los
    clientes (7ff8161); evento de otro cliente → 403 en todas las rutas con sesión (2f6ea6e).
  - Equipo: nadie se sube permisos asignándose un rol a la medida ni se edita a sí mismo (ed21d86).
  - Pagos: pago tardío ya no deja cobrado y sin boletos (queda FAILED con `posOps.paidUnfulfilled` y alerta) (4f2fcf6);
    reembolso o contracargo de Mercado Pago anula los boletos (62647b9); reembolsar pide `payment:refund` y la llave
    interna se compara en tiempo constante (79a882f); promos sin tronar tras cobrar (3af7b51); CentumPay: apartado de
    30 min y tope por correo con pendientes (1680ac2); reintento ya no se atora si la pasarela falla (e5e424f);
    apartados con pago en curso no se liberan y pase de la fila sirve para 8 apartados (cd0452e).
  - Taquilla: PIN de gerente con bloqueo tras 5 fallos (7a7faf0); cambiar el correo de una compra en línea pide
    gerente o su PIN (22323af, también `apps/taquilla`); vender abonos ya no es público (f279b73).
  - Otros: no más CFDI «timbrados» falsos en producción, tope de 10/min a la IA de pago (08a422d); CSV sin fórmulas
    (58dfa3e); correos escapan HTML del usuario y no reenvían boletos ya transferidos (07bad1b); bloqueo de login por
    cuenta desde muchas IP (09b9953); límite a transferencias (4a38900); reventa cambia el código del boleto al venderse
    (947d469); aviso de apertura de venta con día y hora local (bd28a5a, pedido del hilo de diseño).
- Avisado al hilo de diseño qué cambia para web/admin (pagado sin boletos, apartado de 30 min, «Mis compras» con correo
  sin verificar, factura 503, `QUEUE_PASS_USED`, personal entra con contraseña).
- Antes de desplegar (solo lectura en el VPS): `INTERNAL_API_SECRET` de `/opt/experiencebt/.env` con 32+ caracteres y
  sin `REPLACE_ME` (o sin definir); que no haya usuarios del personal sin organización; si Adam entra con Google como
  SUPER_ADMIN, vincularlo o usar contraseña.
- Pendiente: (ao) en Pendientes vivos.

## 2026-12-19 07:28–08:20 UTC · Admin «Cromo» y API 6e3a1aa desplegados; capataz en solo lectura (claude-code, PC de Adam)

- **Adam (07:26):** «Sí y perfecciónalo sobre la marcha» (desplegar el admin); tarjeta 07:34 «Sí, súbelo ya» (API).
- **Admin:** build desde clon limpio `C:\dev\temporal\ebt-main-1219` en 0d1ccdc (e1035bf), `rebuild-and-push.ps1
  -Preset manager -ApiPublicBase https://admin.experiencebt.com.mx`, imagen `51cec3cadeb1`; respaldo
  `experiencebt-admin:rollback-20261219-cromo` (= cfaaea5f7fc1). Smoke: `/login` 200, health 200, healthy, logs limpios.
  1a9672e y siguientes del admin **no** van en esta imagen.
- **API:** clon limpio `C:\dev\temporal\ebt-api-1219` en 1a9672e (incluye 6e3a1aa), `-Preset api -Push`, imagen
  `c676dcb38503`; respaldo `experiencebt-api:rollback-20261219-canal` (= ca1fb9f73fc2). Smoke: health 200, tienda `/` y
  `/boletos` 200; `POST /api/v1/orders` sin sesión con CASH y COMP → 403 «Método de pago no disponible en línea»; WEB
  normal llega a validación del servicio (400 «holdIds or items required»). No se creó ninguna orden ni apartado.
  Dos `Tenant not found` en `discovery/events/feria-puebla-2027` al arrancar (ninguno después); igual que antes.
- **Volver atrás:** `docker tag experiencebt-<admin|api>:rollback-20261219-<cromo|canal> experiencebt-<admin|api>:latest`
  y `bash scripts/remote-recreate.sh manager|api` en `/opt/experiencebt`.
- **Capataz** (`C:\dev\datos\capataz\auditoria-20261219\`): tienda Feria 9/10 (3 graves: dos primarios en la primera
  pantalla; título 56/96 px fuera de canon); corporativo medido con reglas de evento (falsos bloqueos de «marca ajena»).
  Admin en local con datos sembrados (producción no deja entrar al capataz con contraseña), main 5c1a80d, 11 anchos ×
  2 temas: 0/10 en todos los grupos. Bloqueos reales: /orders y /sales desbordan (434 px en 360; tabla 1103 en 1052),
  /reports con tabla de 6 columnas en el teléfono, pestañas del evento desbordan en 1180, cartel sin respaldo encima del
  nombre. Graves: táctiles chicos, /access en ceros, 10 tamaños de letra, CLS 0.14–0.21, íconos grises, sin hover/active.
  Informe completo y autocalificación: `C:\dev\datos\capataz\auditoria-20261219\AUDITORIA.md`. La cuenta
  `promotor@ocesa-demo.mx` cae al login del panel (no se midió el promotor). Stack local:
  `C:\dev\temporal\ebt-e2e\arrancar-main-1219.sh` (API 4611, admin compilado 3612, proxy 3614; sesión del capataz se
  vence a ~15 min: correr por tandas de 2 anchos).
- **Segundo despliegue del admin** desde b2d6860 (hasta fe7ee00): imagen `6eb2c3080b9d`, healthy, `/login` y health 200;
  la imagen intermedia quedó como `experiencebt-admin:rollback-20261219-cromo-r1` (51cec3cadeb1).
- **Tienda** compilada en la PC desde 5c1a80d (`experiencebt-feria-web:latest` local), **sin subir**: espera el sí de
  Adam (su «Si» de 08:11 no venía ligado a la pregunta).
- Web, API, admin: hecho lo descrito. Android/iOS: no aplica.

## 2026-12-19 09:55–10:30 UTC · Bloqueos del capataz de escritorio y ritmo de venta (claude-code, nube)

- Capataz completo del panel (PC de Adam, 9 pantallas × 11 anchos): 0/10 en todos los tamaños; informe y plan en
  `C:\dev\datos\capataz\auditoria-20261219\AUDITORIA.md` e `investigacion-paneles-promotor.md`.
- Arreglado en `main`: efc652b (DataTable reparte el ancho entre columnas no ajustadas, manija de 12 px; dona que se
  encoge en tarjetas angostas; pestañas del evento bajan de renglón en tableta), 142535b (letra mínima 12 px, título de
  Inicio = resto), 06a5d3a (portada del evento sin brinco al cargar en teléfono: CLS 0.125 → 0), 3a2964c (ritmo de
  venta con pronóstico de agotado en el resumen del evento).
- Medido aquí con datos locales: /orders sin desbordes a 360, 1024 y 1366; CLS ≤ 0.01 en Inicio, Reportes y Órdenes.
- Falta: funciones P0 restantes del promotor (links rastreados, comparativo con evento anterior, accesos por puerta en
  vivo, reportes por correo), nueva corrida del capataz tras desplegar el admin, tienda pendiente del «sí» de Adam.

## 2026-12-19 08:15–09:55 UTC · Panel al capataz de teléfono y tienda lista para subir (claude-code, nube)

- **Adam:** dijo «Si» (08:11, en el chat del proyecto) a subir la tienda nueva. La sesión de su PC pide ese «sí»
  en el hilo «Rediseñar ExperienceBT con nivel premium» antes de desplegar; la tienda ya está compilada.
- Producción (sesión de su PC): admin hasta fe7ee00 (imagen 6eb2c3080b9d; respaldos `experiencebt-admin:rollback-20261219-cromo`
  y `…-cromo-r1`); API 6e3a1aa y luego seguridad 5c1a80d (otro hilo). Disco del servidor al 93 % (5.3 GB libres).
- Capataz del panel en teléfono: 0/10 (29 bloqueos, 54 graves). Arreglado en `main`:
  ec5b674 (nada se sale de lado: dona con leyenda debajo, desgloses de Reportes como lista, tarjeta de evento que
  crece con su texto, CASH → Efectivo), 69d417c (botón de tema que siempre cambia, Aforo sin aviso encima, inicio del
  promotor con «Venta abre 15 ene», hook `lib/use-sale-state.ts`), 2526f17 (inicio en renglones, título 30 px),
  eead125 (pestañas a 8 px). Antes: 5c1a80d, bb27b68, 642fa5e, 79f55ea, 9e14351.
- **Sin firma Co-Authored-By de Claude** desde 642fa5e (regla 9 de Adam); e1035bf y 6e3a1aa ya la llevan y no se reescriben.

## 2026-12-19 07:25–08:15 UTC · Auditoría «2 de 10» y ronda nocturna de diseño y funciones (claude-code, nube)

- **Adam:** «Sí y perfecciónalo sobre la marcha» (OK para desplegar el admin con «Cromo y escenario»); pidió auditar
  todo como si fuera 2 o 1 de 10 y trabajarlo toda la noche; aprobó subir ya el arreglo de boletos gratis a la API.
  La seguridad quedó en otro hilo («Blindar la seguridad de ExperienceBT»), que es dueño de `apps/api` y `packages/payments`.
- Auditoría en Claude Doc «ExperienceBT: auditoría hacia el 10 de 10» (3/10 global, 15 hallazgos, plan en 6 etapas).
- Commits en `main`:
  - 6e3a1aa (API): `POST /orders` e inventario sin rol de personal rechazan CASH/COMP/isComp (403) e ignoran
    `userId`/cajero ajenos. Prueba `orders-controller-channel.unit.ts`.
  - 1a9672e, 7a3a43a, 6d42511, c2b3d3e, bb27b68 (admin/ui): tema oscuro sin tarjetas blancas (alias de tokens),
    gráficas en plata, login escenario, títulos 800, sin jerga técnica, «Página de venta» como ventana de navegador,
    cifras de dos en dos en el teléfono, pestañas del evento como fichas, pastilla «Venta abre 15 ene» y tarjeta
    «Venta en línea» con el estado real (`/events/schedule/public/events/:id/sale-state`).
  - 457c065, 1ef85be (web/admin): precio final con cargo incluido en tienda y portada de la Feria (PROFECO).
  - 9e14351, 79f55ea (web): compra confirmada abre con pases de acceso (uno por boleto, QR en placa blanca, carril en
    celular); orden pagada sin lugar (`posOps.paidUnfulfilled`) dice «Te devolvemos tu dinero».
- Despliegue: encargado a la sesión de Remote Control en la PC de Adam (admin, luego API con prueba de 403, luego
  capataz en solo lectura a `C:\dev\datos\capataz\auditoria-20261219\`). Sin reporte todavía al cierre de esta entrada.
- Capturas: `/mnt/project-files/ebt-noche/` (proyecto claude.ai).
- **Tienda web sin desplegar:** espera el OK de Adam a las capturas.

## 2026-12-19 07:15–08:10 UTC · «Cromo y escenario» aplicado al panel (claude-code, nube)

- **Adam:** eligió «Sí, empieza por el panel» (primero admin y promotor, luego tienda y sitio), con capturas antes de subir.
- Commit e1035bf en `main` (solo `apps/admin` y `packages/ui`): fuentes Inter Tight / Inter / JetBrains Mono, tema
  oscuro por defecto (clave `ebt.admin.tema`), barra lateral y barra inferior monocromas con activo en cromo, inicio
  nuevo (saludo, ventas de hoy en cromo con reparto por canal, carteles a sangre, «Últimas compras» en vivo), tarjetas
  de evento tipo cartel, `KpiCard` con prop `emphasis`, resumen del evento con dona y barras en plata, cabecera de
  evento cinematográfica. Typecheck del admin limpio.
- Capturas para el OK de Adam: `/mnt/project-files/cromo-escenario/panel-r1/` (proyecto claude.ai).
- **No desplegado.** Nadie despliegue el admin desde `main` sin el OK de Adam a este diseño.

## 2026-12-19 06:54–07:15 UTC · Propuesta de identidad premium para ExperienceBT (claude-code, nube)

- **Adam (06:54):** la identidad visual no está al nivel de Arta Producciones; quiere todo «super premium, futurista,
  tech, limpio, impecable». Aclaró (07:08) que Arta es la vara y el rediseño es para ExperienceBT, «con demasiado punch».
- Primero se hizo por error una propuesta para el propio Arta (lienzo https://claude.ai/artifact/Eqx8B5urEgVzTKEWoS2DnU);
  no se tocó código de Arta. Queda solo como referencia.
- Propuesta «Cromo y escenario» para ExperienceBT: https://claude.ai/artifact/4PLPTV432z8S2R2uYv1MXB — sitio corporativo,
  panel admin (inicio), panel del promotor (Feria), tienda de la Feria en escritorio y teléfono. Negro de sala, cromo del
  logo BT como único brillo, titulares enormes Inter Tight 800, datos en JetBrains Mono, verde solo para «a la venta»;
  la tienda conserva el amarillo de la marca de la Feria. Cifras de ejemplo (las de las pantallas actuales).
- Sin código ni despliegue: espera el OK de Adam.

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
- **Evento activo único:** Feria de Puebla 2027 (tenant `feriapuebla`, evento `feria-puebla-2027`) en
  https://feriapuebla.experiencebt.com.mx.

---

## 2026-12-19 06:30–14:05 UTC · Capataz 10/10 de «Equipo y accesos» y «Conversación» (claude-code, PC de Adam)

- Pedido (coordinador, tras «Cómo vas» de Adam): capataz local de las dos pantallas en un cliente de prueba, sin desplegar.
- Local: cliente `e2e-prueba` (evento «Show E2E de prueba»), API 4611, panel 3612 con `next start` y proxy de un solo
  origen 3614 (`C:\dev\temporal\ebt-e2e\arrancar-panel.sh`, `proxy.mjs`). Contraseña local del promotor de prueba
  en `C:\dev\temporal\ebt-e2e\promotor.pass` (solo base desechable). El `next dev` generó un log de 2.5 GB de avisos
  de Sass y se ahogaba: para el capataz usar build de producción.
- Rondas: 2.9 → 6.9 → 9 → 9.5 → 10/10 automático en las dos pantallas, matriz completa (11 anchos), claro y oscuro,
  y 10/10 a ojo. Informes `C:\dev\datos\capataz\experiencebt-panel-team\2026-12-19_1354\` y
  `…\experiencebt-panel-conversation\2026-12-19_1359\`.
- Commits en main (sin desplegar): d41e23e (temas de la conversación separados y con respuesta, controles 36/44 px,
  cifras que llevan a su lista, un solo h1 con `PageHeader headingLevel`), 533b174 (portada del evento sin saltos: en
  el teléfono el arte va en miniatura; en tableta el texto conserva su ancho; migas en un renglón y en tableta solo la
  última; pestañas del evento a su ancho; margen inferior de 108 px bajo la barra del teléfono) y 2e57460 (retoque a ojo de
  la miga en tableta, el ejemplo del alta exprés y la barra inferior a 360).
- Cambio visible en todas las fichas de evento del panel: en el teléfono el arte del evento ya no es una franja de
  132 px arriba, sino una miniatura de 56 px arriba a la derecha.
- Capataz (fuera de git): `compra-sin-boletos` compra en la propia ficha del evento cuando la página auditada ya lo es
  (el falso «no dice Pumpkin Zone»), y el mensaje nombra todos los nombres esperados
  (`C:\dev\scripts\capataz\lib\recorridos.mjs`).
- Typecheck admin y ui: 0 errores. Admin y ui no tienen pruebas ni eslint propios.
- Listo para subir: **manager (admin)** desde main. Pendiente: el sí de Adam para desplegarlo.
- **Con «Cromo» (19-12 20:30–21:40 UTC):** al juntar con main el capataz bajó a 4.8 (el diseño nuevo de otra sesión).
  6f99ec6: contraste del tema activo, cinco tamaños de letra (h2 de 24 px bajo la portada, secciones de 16 px), radios
  12/16 y rejilla de 4 px en Equipo, buscar/tema con respuesta en oscuro, menú lateral de 44 px en tableta táctil. En el
  rebase conservé la portada de 06a5d3a (otra sesión) en lugar de la mía.
- **Adam (tarjeta, 21:16 UTC):** «Sí, excepción de Cromo»: letra Inter/Inter Tight e íconos plata del menú no cuentan
  para el capataz, solo en ExperienceBT. Anotado en `capataz.panel.config.json` (raíz del repo) con quién y cuándo.
- Ronda con la excepción: 9.6/10 en las dos pantallas (`…\experiencebt-panel-team\2026-12-19_1526\`,
  `…\experiencebt-panel-conversation\2026-12-19_1530\`); queda solo el título de la portada «Cromo» (30–60 px y peso
  800). Preguntado a Adam: (a) incluirlo en la excepción o (b) portada compacta en las pestañas de trabajo.
- **Adam (tarjeta, 21:40 UTC):** «Sí, dejarlo grande»: título de la portada (30–60 px, peso 800) dentro de la excepción
  de «Cromo» (`canon-titulo`, `canon-pesos` en `capataz.panel.config.json`).
- **Ronda final sobre main 87e5794 (incluye 7b19417 y QR dinámico de otras sesiones): 10/10 automático y a ojo** en las
  dos pantallas, 11 anchos, claro y oscuro (`…\experiencebt-panel-team\2026-12-19_1542\`,
  `…\experiencebt-panel-conversation\2026-12-19_1546\`). Listo para subir: **manager (admin)** desde main; espera el
  sí de Adam.

## 2026-12-19 00:35–06:40 UTC · Black Ticket revisado; correo apagado en las dos marcas (claude-code, nube + PC de Adam)

- **Adam (00:35):** «Ve que funcione igual para blackticket». Revisión solo de lectura, nada cambiado ni desplegado.
- Pagos: Black Ticket ya manda `item_price` y `checkout_options` en false (3611adf, en producción desde 18-12) y su
  worker concilia CentumPay cada 30 s (`payment.controller.ts:480` → `reconcileCentumPay` en `payment.service.ts:190`;
  tarea «reconcile-spei» sin fallas). Sus 5 órdenes del 18-12 siguen «pending» en CentumPay: nadie terminó de pagar.
  Falta un pago real de $1 de Adam ahí.
- Correo: Black Ticket tampoco envía (solo `MAIL_FROM` en `/opt/blackticket/.env`, sin `SMTP_HOST`; lee SMTP_HOST,
  SMTP_PORT, SMTP_USER, SMTP_PASSWORD). ExperienceBT lee `BREVO_API_KEY` o las mismas SMTP. Propuesto a Adam: un solo
  servicio para las dos marcas, cada una con su remitente y dominio verificado.
- «Pendientes vivos» al día: (af), (ag) y (ah) ya estaban en producción desde el 16-12; nuevos (al) y (am).

## 2026-12-19 00:30–00:45 UTC · Primer pago real con CentumPay aprobado; el correo no sale (claude-code, PC de Adam)

- Adam pagó $1 en prueba-noche (orden a7b5fd31, ~00:30): CentumPay «Correcto, Aprobada» y `token_status` = approved;
  la conciliación la marcó COMPLETED a las 00:32 (PaymentIntent 1.00) y emitió 1 boleto (SOLD). Primer cobro real de
  punta a punta. Su ventana muestra «Total $0.00» en la pantalla de aprobado: `token_status` no da monto; falta que
  Adam vea en su banco si el cargo fue $1. Órdenes 9e215166 y cca8f9fa sin cobro.
- **Correo apagado en producción:** `BREVO_API_KEY` vacío y sin `SMTP_HOST` en `/opt/experiencebt/.env`; la
  confirmación y el PDF quedaron como «[MAIL DEV]» en el log. Afecta a todo comprador. Pendiente: llave de Brevo o
  SMTP propia de ExperienceBT (no las de Zynora/NEXARA, marcas separadas), cargarla y mandar prueba solo a Adam.

## 2026-12-18 22:15–23:35 UTC · CentumPay sigue fallando; api y tienda desplegadas (claude-code, PC de Adam)

- Adam volvió a pagar $1 a las 23:17 (orden cca8f9fa): ya «$1.00 c/u», pero al dar **Pagar con la tarjeta puesta**
  (dato de Adam, 23:24: «Al pagar») sigue «Ha ocurrido un error inesperado». Sin cobro: `token_status` = pending.
- Revisado: `token_status` no valida `web_site` (acepta cualquier dominio); misma API key que Black Ticket (hash
  comparado, sin mostrarla). Ventana abierta sin escribir ni pagar: `comm_validate_api_token` 0 «Message ok» con
  `checkout_options` en true (pedía nombre, celular y dirección). Arreglo 63ca1a3: `checkout_options` en false, como
  Black Ticket. Como el error sale al pagar con tarjeta, lo más probable es que sea del comercio en CentumPay
  (habilitación de cobro con tarjeta, 3D Secure o monto mínimo): texto para soporte en el reporte de las 23:25.
- Diseño de la compra (pausado desde las 20:00): rondas locales con datos reales 5.3 → 6.9 → 9.9 → 10 → 10 (informe
  `C:\dev\datos\capataz\experiencebt-compra-local-con-datos\2026-12-18_1642`); a ojo se arregló el menú del teléfono
  (e0a8a74). Commits e1ec8d5, 9c54206 (api: GET /payments/config ya no gasta el límite de cobros, con prueba),
  e0a8a74. Capataz: descarga de PDF ya no cuenta como enlace roto (`C:\dev\scripts\capataz\lib\recorridos.mjs`).
- Adam, tarjeta 23:24: «Sí, subir los dos». Desplegados api (ca1fb9f73fc2) y feria-web (48b31a21ebce) desde 63ca1a3.
  Respaldo `backups/ebt-db-20261218-2330-predeploy-centumpay2-web.dump`; rollback
  `experiencebt-{api,feria-web}:rollback-20261218j`. Smoke: health 200; feriapuebla / y /boletos 200 con $1;
  prueba-noche evento, /cart y /checkout 200 sin errores de consola a 390 y 1366. Disco 91 % (6.5 GB).
- Pendiente: que Adam vuelva a pagar; si falla igual, escribir a soporte de CentumPay (texto en el reporte).

## 2026-12-18 21:50–22:15 UTC · Error de CentumPay en el pago de $1 y api desplegada (claude-code, PC de Adam)

- Adam pagó el boleto de $1 de prueba-noche desde su iPhone: el CheckOut de CentumPay mostraba «$0.00 c/u» y al
  pagar «Ha ocurrido un error inesperado». Sin cobro: orden 9e215166 PENDING, PaymentIntent PENDING; get_token
  aceptado y `token_status` (consulta de solo lectura) = «pending». Logs del api sin errores. Semilla TOTP base32
  válida (sin mostrarla). `web_site` = dominio de la tienda, aceptado (sin él: 0101 «Mensaje incorrecto»).
- Causa probable: el concepto solo llevaba `price`; faltaba `item_price` (precio por unidad), que Black Ticket ya manda
  y que aparece en el ejemplo de aviso del manual. Arreglo e34afcc (`packages/payments/src/centumpay/contract.ts` +
  prueba; 37/37).
- Adam, tarjeta 22:08: «Sí, súbelo». Desplegado solo api: respaldo `backups/ebt-db-20261218-2210-predeploy-centumpay.dump`,
  rollback `experiencebt-api:rollback-20261218i`. Health 200, prueba-noche 200, dist con item_price. Disco 88 %.
- Pendiente: que Adam vuelva a pagar $1. Si falla igual, es de CentumPay (texto de soporte en el reporte de las 22:00:
  comercio habilitado para tarjeta real, 3D Secure, monto mínimo). Ronda de diseño de la compra sigue en local (5.3 con
  datos reales en la ronda 5), sin desplegar; bb5e4c9 sin subir a producción.

## 2026-12-18 19:45–20:05 UTC · Tienda (feria-web) desplegada con el arreglo de la orden 6fb459f (claude-code, PC de Adam)

- Base: «despliega todo lo que no esté desplegado» de Adam (16:10) y nota del coordinador. Solo `web`; sin migraciones.
- Respaldo: `experiencebt-feria-web:rollback-20261218h` (= 0ffab60d4979, la 493f268). Imagen nueva fc8ee8c0dd5e desde
  main ab1172f (incluye 6fb459f). Disco del servidor 90 % antes de subir.
- Revisado: ebt-web sano; feriapuebla `/` «Comprar entrada · $1», `/boletos` $1 con «Venta en línea muy pronto»;
  prueba-noche `/events/prueba-de-pago-1-peso` 200 con $1; `/orders/<id inexistente>` muestra «Orden no encontrada»;
  sin errores de consola a 390 y 1366. No se compró nada.
- **Capataz después de subir (no antes): 0/10** sobre evento, carrito, pago y orden de prueba-noche, 11 anchos
  (`C:\dev\datos\capataz\experiencebt-compra\2026-12-18_1349\INFORME.md`): 4 bloqueos (contraste en la página del evento,
  textos encimados en /checkout de escritorio, y la regla `compra-sin-boletos` que busca «Pumpkin Zone», o sea
  configuración vieja del capataz), 39 graves (letra chica, botones de 43 px, tres familias de letra…). Son de diseño y
  ya estaban: este cambio no movió nada visual. Pendiente (ak).
- Regresar: `docker tag experiencebt-feria-web:rollback-20261218h experiencebt-feria-web:latest` y
  `bash scripts/remote-recreate.sh web`.

## 2026-12-18 18:55–19:40 UTC · Prueba local de «Poner a la venta», compra y taquilla; app del comprador sin Mercado Pago (claude-code, PC de Adam)

- Pedido (Adam 18:50, «¿Cómo vas con todo el desarrollo? ¿Qué falta?», con nota del coordinador): recorrer «Poner a la
  venta» de punta a punta en LOCAL (no producción), revisar la app del comprador y sacar capturas. Sin despliegues (disco).
- Stack local desechable en `C:\dev\temporal\ebt-e2e\` (Postgres 55611 y Redis 56611 en Docker `ebt-e2e-pg` y
  `ebt-e2e-redis`, API 4611 desde ese folder, admin 3612, web 3611, taquilla 3613; scripts `api.sh` y `fronts.sh`;
  contraseñas de prueba solo en archivos `*.pass` de esa carpeta).
- Recorrido: cliente nuevo «Prueba E2E Local» desde Clientes → evento con una zona a $1 y 30 de cupo → «Poner a la
  venta» → 1 función abierta y 30 boletos emitidos (BLT-…) → tienda: compra de 3 y de 1 boleto con el pago de prueba,
  orden COMPLETED con QR y PDF → taquilla: turno abierto y venta de 2 en efectivo (RCP-…). Inventario cuadra.
- **Falla encontrada y arreglada (6fb459f):** al volver del pago, el comprador invitado veía «No se confirmó el pago /
  No pudimos cargar la orden»: la API pide la llave de la orden (`?token=`) y la tienda la tiraba. Ahora se guarda en el
  navegador y viaja en la orden, el pago, los QR y el PDF (`apps/web/lib/order-access.ts`, `OrderTokenRecovery`);
  además el carrito suelta el evento ya comprado. Pruebas: `node --test apps/web/lib/order-access.node-test.ts` (3/3),
  tsc y eslint. **Afecta producción** (CentumPay regresa igual sin llave): hay que desplegar `web` cuando haya disco.
- **App del comprador (f091eae):** solo abría la venta con Mercado Pago; con CentumPay (13-12) la daba por cerrada.
  Ahora sigue `onlineSales` de `/payments/config` como la web; el cobro se abre en la pestaña del sistema / Safari con la
  URL de la API (sin llaves en la app) y se quitaron los textos de Mercado Pago. `gradlew testDebugUnitTest
  assembleDebug` en verde; CI «Apps · mobile-public» 50368678509: Android, capturas e iOS (simulador) en verde.
- Capturas Android (variante `-PDEMO=1`, matriz de `capturas-ci.sh`, 38 imágenes) en
  `C:\dev\datos\capataz\experiencebt-app-publica\r5\`: la Feria a $1, máximo 10 por compra y «Abre el 15 ene»
  (la app respeta que la venta de la Feria abre el 15-01 aunque CentumPay ya esté listo). Capataz de la app sin correr.
- Servidor: el disco ya estaba en 87 % (alguien corrió `docker image prune -af`); eso también borró las imágenes
  `rollback-20261218e` de api, admin, taquilla y feria-web. Quedan `feria-web:rollback-20261218g` y
  `api:rollback-20261218d`; los 11 respaldos de la base siguen.
- Notado, no tocado: en local el pago de prueba de Banorte regresa a `localhost:3000` si no hay `BANORTE_RETURN_URL`
  (solo demo). El (ah) dice «sin desplegar» pero su migración ya está aplicada en producción (15/15).

## 2026-12-18 17:40 UTC · Portada de la Feria con el precio real (claude-code, PC de Adam)

- Dentro del «despliega todo lo que no este desplegado» de Adam (16:10 UTC): solo la web de la Feria (feria-web) desde
  main 493f268 (imagen 0ffab60d4979). La portada toma el precio del inventario (`/discovery/events/{slug}`) y ya no el $50
  fijo de `event-config.ts`. Sin cambios de datos, sin respaldo de base nuevo.
- Regresar: `docker tag experiencebt-feria-web:rollback-20261218g experiencebt-feria-web:latest` y
  `bash scripts/remote-recreate.sh web`.
- Revisado: `/` («Comprar entrada · $1») y `/boletos` ($1, «Venta en línea muy pronto») en 200, sin errores de consola a
  390 y 1366. **Disco del servidor 94 % (4.7 GB libres):** limpiar rollbacks viejos antes del siguiente despliegue.

## 2026-12-18 15:58–17:25 UTC · Despliegue de main 4e8366b, precios de prueba a $1 y compra de varios boletos (claude-code, PC de Adam)

Adam (16:00 UTC): «sí, súbelo». Adam (16:10 UTC): «despliega todo lo que no este desplegado… todas las pruebas de ahorita
incluyendo la feria ponlas a un peso… no se por que no permite comprar mas de un boleto por compra eso si se debe poder hacer».

- **En producción desde 17:20 UTC:** api 4e8366b (d971171e6ba2), admin/manager 4e8366b (cfaaea5f7fc1), web de la feria
  (ee59c4a2edf7) y taquilla (607961b38982) desde bd04fd5. Entre bd04fd5 y 4e8366b solo cambian api y admin. Trae: editor de
  recintos con IA, tienda sin «modo demo», recintos de pie, carrito, aviso de total en taquilla, precios por zona editables en
  Configuración → Ventas, cobro al precio puesto (ya no recorta al `maxPrice` viejo sin dinámico) y códigos de preventa que
  descuentan. worker, corporate y Traefik sin tocar. Sin migraciones (15 de 15). Pruebas de pricing 23/23 en verde.
- Build desde la copia limpia `C:\dev\temporal\ebt-deploy-20261216` (scripts y logs en `…-logs\build-bd04fd5.sh`, `e18-*`).
- **Respaldo** `/opt/experiencebt/backups/ebt-db-20261218-1559-predeploy.dump` (55 tablas, md5 2836de38…), copia en
  `C:\dev\datos\respaldos-experiencebt\20261218e\`. **Regresar:** `docker tag experiencebt-<s>:rollback-20261218e
  experiencebt-<s>:latest` y `bash scripts/remote-recreate.sh <servicio>` (api; admin → manager; feria-web → web; taquilla).
- **Precios a $1 (solo datos, una transacción):** 11 ofertas (Feria 1, Prueba IA 2, Prueba Noche 4, Payasos 4) con
  `basePrice` = 1 y 6 eventos con `minPrice` = `maxPrice` = 1. Boletos vendidos y órdenes sin tocar. Precios de antes en
  `C:\dev\datos\respaldos-experiencebt\precios-antes-de-1peso-20261218.csv`. **Antes de abrir la venta de la Feria el
  15-01-2027 hay que regresar los precios reales desde ese CSV** (Feria $50).
- **«No deja comprar más de un boleto»:** el evento `prueba-de-pago-1-peso` tenía `maxPerOrder` 1 (oferta y
  `metadata.saleSettings`) y solo 2 boletos. Ahora 10 por compra y 20 boletos sin asiento (18 nuevos, `BLT-…`), aforo 20.
  La tienda ya muestra máximo 10 y 20 disponibles. No había apartados vencidos. No se compró nada.
- **Revisado:** health 200; admin /login 200; feriapuebla / y /boletos 200 con $1; taquilla /login 200 (redirige a
  taquilla.experiencebt.com.mx); `venue-catalog` 401 sin sesión; prueba-noche `/events/prueba-de-pago-1-peso` 200 sin
  «modo demo». Venta en línea de la Feria sigue cerrada («Venta en línea muy pronto», `salesStartAt` 15-01-2027). Logs de
  api sin 5xx. Disco del servidor 92 % (5.9 GB libres), sin borrar nada. Capataz: no se corrió en este despliegue.
- Notado: las etiquetas `api:rollback-20261218c` y `admin:rollback-20261218d` ya no están en el servidor (no las borré yo).
  El texto fijo de la feria en `apps/web/lib/event-config.ts` aún dice «entrada general $50» en el copy (el precio que se
  cobra sale de la API).
- Web, API, admin y taquilla: hechos. Android/iOS: no aplica (sin cambios en las apps).

## 2026-12-18 · Catálogo con un recinto por lugar y edición con IA (claude-code, PC de Adam)

Adam (10:54 UTC): «No me dejes copias de 2 copias de un mismo recinto… en cada evento como antiguo sí déjalo… Igual que se
puedan editar esos recintos que tenemos como precargados… con IA, con un chat embebido… O adjuntando el nuevo recinto».

- **Producción, solo datos (≈11:20 UTC):** el catálogo pasó de 162 a 79 recintos: 78 versiones repetidas y 5 de prueba o venta
  en línea. Ningún evento, abono, serie ni boleto los usaba (la transacción lo comprueba y aborta si no). 19 cambiaron de
  nombre al del lugar. Boletos 30,194, órdenes 10,193 y eventos 7, sin cambio.
- **Respaldo:** `/opt/experiencebt/backups/ebt-db-20261218-antes-limpieza-recintos.dump`, copia en
  `C:\dev\datos\respaldos-experiencebt\`. Lista, motivos y SQL en `C:\dev\datos\palco4\limpieza-ensayo\`.
- **Regla** (`venue-catalog/catalog-unique.ts`): se juntan por nombre, dirección o menos de 40 m; gana el año más nuevo y, sin
  año, el id más alto; los días sueltos y acomodos parciales no cuentan. `cargar` ya mete uno por lugar; `limpiar` ensaya y con
  `--aplicar` borra. Lo editado en el panel queda con `:editado` en `externalId` y ninguna importación lo pisa.
- **API:** `admin/platform/venue-catalog/:id` (ver, datos, borrar), `/chat`, `/plan`, `/draft/{undo,save}`, `/draft`. El cambio vive
  como borrador en el servidor (VenueLayout apagado), porque un mapa grande pasa del límite de 1 MB por petición. La IA del chat
  (Haiku, variable `MAP_CHAT_AI_MODEL`) solo elige cambios por zona; las cuentas las hace `venue-engine/zone-ops.ts`.
- **Panel:** menú «Recintos» (`/recintos`): buscar, ver, cambiar datos, chat, plano nuevo con comparación, deshacer y borrar.
- **Probado en local** con la base de ensayo y la IA real: 9 indicaciones de chat y un plano (6–7 s). Pruebas: venue-catalog 15,
  ai-studio 93 y las del motor, en verde. Los eventos ya creados no cambian.
- **Lectura de planos:** un plano con tramado de puntos a veces salía en pedazos, porque la IA reportaba un color que solo está
  en las orillas. Ahora, si el color no cubre la zona, manda el contorno de la IA (solo cuando el color no es oficial). Los 162
  planos de Palco4 salen idénticos con las lecturas guardadas. Un dibujo de un solo color ya da un color a cada zona.
- **Capataz:** 10/10 automático en la ronda 4 (2.1 → 9.4 → 9.7 → 10), 11 tamaños, claro y oscuro:
  `C:\dev\datos\capataz\ebt-admin-recintos\2026-12-18_0643\INFORME.md`. Dos revisores a ojo; lo suyo quedó corregido salvo lo
  del marco general del panel («En espera», ⌘K, avisos sobre la barra), que no es de esta pantalla. En el capataz (fuera de
  git) corregí tres falsos positivos: texto SVG medido por `color`, letreros de dibujos y columnas lado a lado en el ritmo.
- **Sin desplegar:** API y panel. Pendiente el sí de Adam.

## 2026-12-18 · Recintos de Palco4 y CentumPay en producción (claude-code, PC de Adam)

Adam eligió «Sí, subir todo junto» (04:29 UTC). Arriba desde las 04:57 UTC:

- **api** e157628 (d6e8f62cfa49) y **admin** 6e2a49c (9ab3d68713ea); entre esos commits no cambia el panel. web, taquilla,
  corporate y worker sin tocar. Sin migraciones (15 de 15).
- La api con CentumPay 6bd3bd6 ya la había subido otra sesión a las 04:01 UTC; esta versión la incluye completa.
- **Respaldo** `/opt/experiencebt/backups/ebt-db-20261218-recintos-predeploy.dump` (55 tablas, md5 29b4445e…), copia
  idéntica en `C:\dev\datos\respaldos-experiencebt\20261218-recintos\`.
- **Regresar**: `docker tag experiencebt-<s>:rollback-20261218d experiencebt-<s>:latest` y
  `bash scripts/remote-recreate.sh <servicio>` (s = api, servicio api; s = admin, servicio manager).
- **Carga** (4 min, con `CENTUMPAY_RECONCILE=0` solo en el cargador): 162 recintos en `catalogo-recintos`, 792,337 lugares y
  156,730 butacas, igual que el ensayo. 9.89 de promedio con plano. Boletos (30,193) y órdenes (10,192) sin cambio.
  Reporte y planos en `C:\dev\datos\palco4\carga-produccion\`.
- Nombres sin palabras gritadas («AUDITORIO METROPOLITANO PUEBLA ballet» → «Auditorio Metropolitano Puebla ballet»).
- **Revisado**: 44 recintos con «auditorio» en la base y ninguno sin plano; panel, feria y corporativo 200; la ruta
  `venue-catalog` da 401 sin sesión. El alta de evento se probó con la imagen real del panel contra la base local (1366 y
  390 px, buscar y elegir). En producción falta verlo con la sesión de Adam. No se corrió el capataz.
- **Cierre 10:25 UTC** («Sí, borrar esas tres cosas», Adam): resuelto (1) y borradas las imágenes `rollback-20261218` de api y
  admin. Disco 93 % → 90 %, 7.4 GB libres. Siguen `rollback-20261218c`, `…d` y los respaldos de la base.
- **Pendiente**: (1) `/tmp/recintos-in`, `/tmp/recintos-carga` dentro de ebt-api y `/tmp/recintos-carga.log` en el servidor
  siguen ahí, el borrado no se autorizó (sin secretos; lo del contenedor se va al recrearlo). (2) Disco del servidor 96 %, 3.6 GB
  libres: liberar antes del siguiente despliegue. (3) Entre 04:58 y 04:59 UTC llegaron avisos de CentumPay «webhook
  without orderId» cada 15 s; luego pararon, sin revisar la causa. (4) El catálogo incluye las salas «Teatro Test» de Palco4.

## 2026-12-18 · Recintos de Palco4 leídos con la IA interna (claude-code, PC de Adam)

Pedido de Adam: «aprovecha jalarlos y meterlos con la API, con el sistema que tenemos de AI interno… si no se ven como
se deberían ver, como se ven en Palco 4, entonces perfeccionas el modelo de IA hasta que nos dé recintos totalmente
bien hechos». Solo recintos: ni eventos ni ventas. Palco4 no se tocó.

- **Lectura de planos** (`ai-studio/map`): la IA identifica zonas, color, bloques y escenario; `plan-pixels.ts` ajusta
  cada bloque a los píxeles de su color (butaca por butaca cuando el plano las dibuja) y `venue-engine/plan-faithful.ts`
  llena cada bloque con el aforo exacto. Una zona en varios bloques son secciones `slug`, `slug~2`… y cuenta como una.
- **Nota nueva**: mitad datos (zonas, aforo, tipo) y mitad parecido con el plano. La anterior daba 10 a planos mal
  dibujados. 76 salas leídas en la primera ronda, con la nota nueva: 8.07 de promedio y 0.5 la peor. Ahora las 91 salas
  con plano: 9.89 de promedio y 9.1 la peor, además de revisadas a ojo en hojas de contacto.
- **Salas sin plano** (71) y 3 cuyo plano no sirve (1299 vacío, 887 y 1302 sin las zonas): zonas oficiales en franjas,
  con color y aforo exacto. Se omiten 1080 y 126, que en Palco4 no tienen aforo.
- **Errores que habrían tirado la carga y ya están corregidos**: el candado entre organizaciones negaba guardar y copiar
  el catálogo (ahora solo esa operación corre a nombre del catálogo); ids de butaca repetidos entre recintos y al copiar
  a un cliente; aforo de zonas de pie que se perdía al guardar; guardado butaca por butaca (ahora por lotes); al
  publicar, una zona en varios bloques generaba varias ofertas.
- **Ensayo** en Postgres local desechable: 162 recintos, 156,730 butacas, aforo total 792,337, dos cargas seguidas sin
  duplicar, aforo exacto en todas. Copia del Auditorio Metropolitano a dos clientes y publicación: 5,495 boletos en
  9 zonas. Un cliente sigue sin poder abrir el plano del catálogo directamente.
- `sharp` entra como dependencia de la api (lee los píxeles). Sin migraciones. Pruebas de la api: 286 en verde y una en
  rojo que no es de este cambio (`app.controller.spec.ts` no declara PrismaService).
- **Cargar en producción** (falta el sí de Adam): respaldo, desplegar api y admin, y
  `node dist/cli/recintos-palco4.js cargar <json> --salida=… --lecturas=C:\dev\datos\palco4\ronda2\lecturas`, para
  cargar justo lo revisado y sin gastar IA.
- Notado, no tocado: un recinto solo de pie no se puede publicar desde su plano («No hay asientos en el mapa»).

## 2026-12-18 · Despliegue de main a producción (claude-code, PC de Adam)

- Por el «subelo» de Adam (02:25 UTC). En producción desde las 03:24 UTC (antes c6bcc73):
  api 21adabb (19a7846bd61c), admin d7a3493 (3c9da3ae32e0), web 79a0881 (67190eebb14f) y taquilla 79a0881 (c280cddf78ab).
  Entre esos commits y 21adabb no hay cambios de código de admin, web ni taquilla.
- worker sin tocar: sigue con la imagen de septiembre. Su código no cambió, no usa CentumPay y su imagen ya no existe en el
  servidor, así que recrearlo no tendría regreso.
- Migraciones: ninguna pendiente (15 de 15 aplicadas).
- Respaldo `/opt/experiencebt/backups/ebt-db-20261218-predeploy.dump` (55 tablas, md5 ebb370b9…), copia en
  `C:\dev\datos\respaldos-experiencebt\20261218\`.
- Regresar un servicio: `docker tag experiencebt-<s>:rollback-20261218 experiencebt-<s>:latest` y
  `bash scripts/remote-recreate.sh <servicio>` (s = api, feria-web, admin, taquilla).
- Pruebas antes de subir: inventario 4, precios 19 y pasarela 10, todas bien.
- Revisado: health 200 en admin, feria y taquilla; feriapuebla / y /boletos con $50; login de admin y de taquilla; sin errores
  de consola a 390 y 1366. `/taquilla/events` da 401 sin sesión. No se probó una venta en producción.
- **CentumPay, por corregir:** al arrancar, el api dice «La semilla TOTP no es base32». `CENTUMPAY_API_TOTP` del servidor no
  tiene el formato esperado y no se registró la dirección de avisos. No cobra en vivo: `liveApproved` false y sin `CENTUMPAY_LIVE`.
- Disco del servidor: 92 % tras subir. Se borraron solo las cuatro imágenes `rollback-20261216b`.

## 2026-12-18 · Precio fijo cuando el dinámico está apagado (claude-code, nube)

- Ronda 64 (PC): Venta con mapa 6.6 → 9.5; Inicio 10, Venta Feria 10, Buscar 9.9, Corte 9.9, Ajustes 10. Reporte C:\dev\datos\capataz\ebt-r64-taquilla-REPORTE.md.
- Hallazgo de dinero: `PricingService.calculatePrice` aplicaba siempre el ajuste por días al evento (0.9 a más de 90 días, hasta 1.4 el último día) y el de segmento, aunque `enableDynamic` estuviera apagado. Dos VIP: pantalla $3,600, orden $3,240. Ahora fecha y segmento solo con dinámico encendido. Prueba `pricing/static-price.unit.ts`. Ojo: producción tiene el mismo error (la Feria a más de 90 días cobraría 10 % menos que lo que muestra).
- Mapa: nombre de fila desde `row` del mapa (no solo de la etiqueta), sin etiquetas encimadas.
- Zonas de taquilla ordenadas de la más barata a la más cara en `/taquilla/events`; el inicio dice «Desde» con la más barata y suma disponibles de todas las zonas.
- Abierto: VIP gris en el evento de prueba es el color guardado de la zona (dato, no código). Sugerido: que la taquilla muestre el total de la api antes de cobrar.

## 2026-12-18 · Taquilla: mapa tras la ronda 62 (claude-code, nube)

- Botones +, − y ver todo pasan a la barra del mapa junto a «Más», 8 px entre ellos; ya no tapan asientos.
- «+» acerca hacia los asientos elegidos o, si no hay, a la zona elegida; cambiar de zona encuadra esa zona (la zona que viene marcada al abrir no mueve nada).
- Con el mapa completo a la vista, un dedo mueve la página (touch-action pan-y); acercado, un dedo mueve el mapa.
- Al acercar (asiento de 20 px o más) se ve el número de cada asiento y el nombre de la fila pegado al borde izquierdo.
- VIP gris: el tope de precio quedaba fijo al primer máximo y apagaba los asientos caros; ahora solo filtra con «Precio» encendido. Los asientos de vista premium ya no se pintan del color de «apartado».
- Tras apartar, en lugar del botón queda junto al mapa «2 asientos apartados · vence en 4:58» con «Liberar (Esc)»; se quitó el aviso de arriba (y su punto suelto). El texto bajo el mapa dice lo elegido, no el último asiento tocado.
- Probado con Playwright a 390 px contra la taquilla en dev con datos simulados (VIP $1,800 + Platea $450): total $3,600 por dos VIP. Falta ronda 64 del capataz en la PC.

## 2026-12-18 · Precio por asiento en taquilla y apartados (claude-code, nube)

- Ronda 62 en la PC encontró que la taquilla vendía un asiento VIP ($1,800) al precio de la zona elegida ($450): `holdSeats` guardaba la oferta que mandaba el cliente y el pedido cobra la del apartado. Lo mismo podía pedirse por `POST /inventory/holds` público.
- Arreglo: el apartado usa siempre la oferta del boleto del asiento (`inventory.service.ts`); `getAvailability` devuelve `offerId`; la venta de taquilla suma el precio de cada asiento elegido y muestra «Varía por asiento» si hay precios distintos.
- Prueba nueva `inventory/hold-seat-price.unit.ts` (asientos de dos zonas; falla sin el arreglo).
- Ronda 62 además: Venta con mapa bajó a 6.6 por los botones de zoom encima del mapa; siguen esos arreglos.
- Sin desplegar. Producción también tiene el error de apartado si se vende por asiento.

## 2026-12-18 · Taquilla ronda 60: mapa usable en celular y venta por zona (claude-code, nube)

- r60 (main 28b1088): el mapa de asientos no servía en el teléfono (asiento de 1.4 px, sin acercar). Inicio 9.5 (fichas: «Ajustes» sola), Corte 9.9, demás igual.
- PosSeatMap: arrastrar para mover, pellizco y rueda para acercar (hasta 24× el ajuste), botones +, − y «ver todo»; un toque sin moverse sigue eligiendo asiento (el lienzo elige al soltar). Probado con 2,000 asientos a 390 px: acercado, los asientos miden más de 40 px y el toque los elige.
- Venta: si el mapa del evento no tiene boletos con asiento (mapas del estudio del evento, que venden por zona como la web), la taquilla vende por zona y cantidad en vez de pintar todo apagado con «Mapa sin publicar». Ojo: publicar desde el estudio no crea boletos por asiento; solo event-publish.service.ts (plano del recinto) los crea.
- «· F6» oculto en pantalla táctil; la última ficha de Inicio llena su renglón.

## 2026-12-18 · Taquilla ronda 58 y arreglos a ojo (claude-code, nube)

- r58 (main f358b60): Inicio 10, Corte 10, Venta Feria 10, Ajustes 10, Buscar 9.9 y Venta con mapa 9.5 (ambos falsos positivos del capataz). Reporte C:\dev\datos\capataz\ebt-r58-taquilla-REPORTE.md.
- Arreglos a ojo: leyenda del mapa con los mismos colores que los asientos, dato y valor del turno sin partirse en celular, «= Esperado» a dos celdas sin hueco, sin ficha «Eventos» repetida en Inicio (F2 sigue), aire bajo «Localizador» en el boleto.
- Pendiente: mitad vacía de «Bitácora del cierre» y columna Cantidad de Feria a 1366; ver asientos con un mapa publicado (el de prueba está sin publicar, por eso se ven tenues).

## 2026-12-18 · Compra en línea recorrida de punta a punta (claude-code, nube)

- Se levantó la tienda completa en la nube (Postgres, Redis, API compilada, web con `next start`, seed de feria de prueba) y se compró paso a paso en celular y escritorio.
- Fallas reales arregladas: (1) el carrito y el pago mostraban el evento de la compilación (en producción «Feria de Puebla» para cualquier otro evento; en local «Pumpkin Zone»): /boletos ahora pasa título, fecha y recinto reales a TicketPicker (`eventStartsAt` aparte de `startsAt`, que es el turno). (2) `crypto.randomUUID` no existe en celulares viejos ni fuera de HTTPS y la compra se detenía con un error en inglés: ahora usa `newIdempotencyKey` (lib/checkout-guards.ts), también en /events/[slug].
- Pago (apps/web/app/checkout): campos sin franjas blancas (se pinta la caja del componente, no el input), reloj de la reserva legible en fondo oscuro, sin barra flotante del carrito encima del formulario, sin los tres mosaicos ni la lista de pasos repetidos, «modo demo» dicho una vez, etiquetas de asiento solo si hay asiento numerado, código promocional con el mismo campo y «Validar» visible.
- Ojo: el hilo de la pasarela trabaja en api y packages/payments; aquí solo se tocó la vista del pago, no su lógica.

## 2026-12-18 · Taquilla tras la ronda 56 (claude-code, nube)

- r56 (main 3f09757): Inicio 8.4, Venta con mapa 9.5, Venta Feria 10, Buscar 9.9, Corte 9.9, Ajustes 10. Reporte C:\dev\datos\capataz\ebt-r56-taquilla-REPORTE.md.
- Arreglos: datos del turno en renglones en celular (antes tres columnas de 97 px), salir y regresar con `--tap` (36 px con mouse, 44 táctil), «Vender» con alto `--tap` y realce visible al pasar el mouse, «Enter» oculto en Cobrar en pantalla táctil, aire arriba de «Boletos» en Cobrar y de la nota del corte, «Retiros registrados» a renglón completo, fecha del corte con el mismo formato que Inicio. Falta medir de nuevo (ronda 58).

## 2026-12-18 · Lector de planos ajustado con la IA real (claude-code, nube + PC de Adam)

- Prueba con la IA real en la PC (17 llamadas, US$0.30): Auditorio Metropolitano de Puebla, Teatro Metropólitan y Arena Monterrey. Con 0–1000 los contornos salían corridos. Lo que funcionó y quedó en main: coordenadas en píxeles con «La imagen mide W x H píxeles.» al inicio del mensaje, conversión a 0–1000 en el servidor (`imageSize`, `normalizePlanRead`), imagen a 1200 px, prompt nuevo (leyenda de colores, bloques por pasillo, unir vecinos si pasan de 40, nombres sin repetir), modelo por omisión claude-sonnet-5-5 en effort low. Resultado: Puebla 20 zonas en su bloque, Metropólitan 23, arena 31; 11 a 17 s por plano, 2 a 3 centavos de dólar. Haiku y effort medium salieron peor.
- Motor (`plan-venue.ts`): la primera fila arranca a la distancia de la orilla, no del vértice (VIP del Metropólitan 50 → 188 butacas), y el sobrante de aforo se reparte en proporción entre las zonas sin aforo escrito.
- Pendiente: butacas sueltas en la última fila de algunas zonas; medir cuánto varía la lectura entre corridas. Reportes en la PC: C:\dev\datos\planos-prueba\REPORTE.md.

## 2026-12-18 · Lectura de planos con IA: contornos reales y escala real (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Adam: «cuando cargues un auditorio y lees indicaciones… haga la interpretación adecuada con AI del mapa y mapea muy rápido».
- Antes: la imagen solo daba una lista de secciones (front/center/back) y el motor las apilaba en bandas rectas; `plan-venue.ts` (`generateFromPlan`, filas en arco recortadas al contorno, escala real, aforo exacto) existía pero nadie lo usaba.
- Ahora (`apps/api/src/modules/ai-studio/map/map-studio.service.ts`): con plano, la IA devuelve escenario y el contorno de cada zona (0–1000 sobre la imagen), nivel, precio, aforo y dudas (`proceso` ebt-mapa-plano); el motor dibuja con `generateFromPlan`. Una sola llamada, effort low, system en caché; variables opcionales MAP_PLAN_AI_MODEL y MAP_PLAN_AI_EFFORT. Las indicaciones mandan: «aforo 5,634» se lee también sin IA (`capacityFromNotes`). Si la IA falla y hay texto, cae a la descripción.
- Admin (`venues/[venueId]/map`): plano primero e indicaciones después, arrastrar y soltar, contador de segundos, «Leído del plano en X s», tu plano con los contornos que leyó la IA al lado del mapa generado (`PlanReadOverlay`), dudas como avisos. MapPreview dibuja zonas de pie y escala texto en mapas a escala real.
- Pruebas: `map-studio.spec.ts` (IA simulada), 87 de ai-studio en verde. Falta probar con la IA real (token de la Puerta IA, en la PC) y un plano de verdad. Sin desplegar, sin migración.

## 2026-12-18 · «Así se ve desde tu zona» en la compra (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Adam: la vista del lugar «se ve como la de super lejos». Ahora el comprador ve el recinto desde su zona.
- `packages/venue-stage`: `EventZoneStage` acepta `viewFrom` (butaca más cercana al centro de la sección; en zonas de pie, un punto en el centro del contorno) y pone el visor en modo asiento; fov 72 en vertical, 55 en horizontal.
- `apps/web`: en el mapa de la página, el panel de la zona elegida alterna «Ver desde aquí» / «Ver la sala» con aviso «Así se ve desde …». Nuevo `ZoneViewSheet` (diálogo a pantalla completa en celular) abierto desde «Ver desde aquí» en cada acceso de `/boletos`; sin WebGL cae al plano 2D con la zona resaltada.
- Sin desplegar, sin migración. Pendiente: lectura del auditorio con IA (rápida y fiel), más mejoras de compra.

## 2026-12-16 20:00–20:45 UTC · Panel del promotor, fase 2: Equipo y accesos (alta exprés, interruptores, bóveda) (claude-code, nube, hilo «Diseñar panel del promotor con chats por niveles»)

- **Qué:** sección nueva del evento «Equipo y accesos» (`/events/:id/team`). API en `apps/api/src/modules/team-express`
  (b861f2c y este commit); admin en `components/team/TeamAccessPanel.tsx`, `lib/queries/team.ts`.
- **Alta exprés:** se escribe el equipo en una frase («3 taquillas, puerta General y puerta VIP, un supervisor; la
  contadora es Ana, ana@x.mx»). La IA lo interpreta si está configurada; si no, reglas (`express-plan.ts`). Siempre
  se revisa antes de crear (nombres, tipo, correos, quitar). Numeración sigue la existente y no repite estaciones.
- **Estaciones:** cada una es un usuario TAQUILLA/SCANNER limitado al evento, con `EventAssignment.station` y usuario
  `{nombre}.{8 del id}@estaciones.experiencebt.com.mx`; contraseña dictable (`k7rm-2xpd-9hav`) guardada cifrada en
  `StationCredential` (AES-256-GCM, `ACCESS_VAULT_KEY` o, si falta, `PAYMENT_CREDENTIALS_KEY`).
- **Personas:** supervisión (VENUE_MANAGER) y oficina del cliente (PROMOTER) limitadas al evento, con contraseña
  temporal mostrada una vez y liga para elegir la suya. Sin correo no se crean. Sus contraseñas no se guardan
  (decisión de Adam).
- **Interruptores:** por acceso y «Apagar todas» las estaciones; al apagar se cierran sesiones; barra con Deshacer.
- **Bóveda:** se abre con la contraseña de quien entra, 10 min (pase HMAC atado a persona y evento), 5 fallos en 10
  min bloquean. Ver y cambiar contraseña de estación quedan en el registro (AuditEvent) visible en la pantalla.
  Errores de bóveda devuelven 400/423, nunca 401 (un 401 cerraría la sesión del panel).
- **Quién:** ExperienceBT y dirección del cliente administran; supervisión solo ve la lista; campo no entra.
- **Probado:** 15 pruebas de jest; HTTP con sesiones reales (niveles, 403, 400 de campos de más, bóveda, cambio de
  contraseña: la nueva entra y la vieja no); navegador con sesiones reales en claro, oscuro y celular (390 px).
- **Despliegue (sin hacer):** migración aditiva `20261216120000_station_credentials` (`prisma migrate deploy` con
  respaldo previo). Opcional `ACCESS_VAULT_KEY` en `.env` del servidor (ver `deploy/experiencebt.env.example`).
- **Pendiente:** capataz de la pantalla; hilo de estación en la app de taquilla; segundo factor (código) en la bóveda.

## 2026-12-16 16:42–20:20 UTC · Despliegue de api, admin y web (f9085d9) y taquilla (dc64951), con migración (claude-code, PC de Adam)

- **Adam (16:42 UTC):** «Sí, hazlo, puedes hacer lo que me digas, lo que me acabas de decir, sube ambas cosas, ¿vale? Y
  continúa a full». Lo tomé como el sí a copiar las fotos de los clientes y a subir a producción. Después escribió (19:52)
  «continua mi pc volvio».
- Se desplegó desde la copia limpia `C:\dev\temporal\ebt-deploy-20261216`; el checkout normal no se tocó. Scripts y logs
  están en `C:\dev\temporal\ebt-deploy-20261216-logs\` (`build-f9085d9.sh`, `subir-f9085d9.sh`).
- **Respaldos:**
  - Base: `backups/ebt-db-20261216-1650-predeploy.dump` (md5 b2ad2f43…), con copia en
    `C:\dev\datos\respaldos-experiencebt\20261216\`.
  - Imágenes: `experiencebt-{api,admin,feria-web,taquilla}:rollback-20261216`, que es lo que corría antes.
  - Se quitaron las `rollback-20261214-1338` (máximo 2 por parte) y la etiqueta intermedia `taquilla:f9085d9`.
  - Disco: 88 % → 83 % → 89 %.
- **Migración (16:50 UTC):** `20261216080000_event_conversations` (tablas nuevas, sin tocar datos), aplicada con
  `prisma@6.19.3 migrate deploy` en un contenedor `node:22-alpine` dentro de la red `experiencebt_internal`. Los archivos
  de prisma están en `/opt/experiencebt/migra-20261216/`. `migrate status` mostró que era la única pendiente.
- **En producción:**
  - 17:10 UTC: api `fb6e11ac5b17`, manager `4f5a099643a3` y web `d5f0f9632102`, todos desde **f9085d9**.
  - 17:16 UTC: taquilla `c074d4868493` desde **dc64951**, compilada con `NEXT_PUBLIC_API_URL=/api/v1`, igual que la anterior.
- **Revisado:**
  - api health 200 (admin y taquilla); admin `/login` 200; `access/scans` y `events/x/conversation` dan 401 sin sesión.
  - Feria `/` y `/boletos` 200; pruebapayasos `/`, `/evento` y `/boletos` 200; experiencebt.com.mx 200.
  - El login de la taquilla y el del admin cambian de tema claro a oscuro sin errores en la consola.
  - Logs sin 5xx. A las 20:00 UTC los 4 contenedores seguían healthy después de 3 h.
  - dc64951 en local: Buscar va directo a `willcall/lookup` (ya no hay 400), y el CLS de Venta y Ajustes bajó a ~0.
- **No hecho:**
  - La prueba «Poner a la venta» con el cliente de prueba necesita entrar al admin de producción con una cuenta real.
    Eso es de Adam.
  - El folio en Buscar de producción tampoco se probó, porque pide sesión de cajero.
- **Volver atrás:** `docker tag experiencebt-<parte>:rollback-20261216 experiencebt-<parte>:latest` y luego
  `bash scripts/remote-recreate.sh api web manager taquilla`. La migración es aditiva y puede quedarse.
- **Rondas (solo medición):**
  - Taquilla r28: `C:\dev\datos\capataz\ebt-r28-taquilla-REPORTE.md`. Trae el diff de hidratación, la causa del CLS y el 400 de Buscar.
  - Admin r29, compilado con las fotos reales: `C:\dev\datos\capataz\ebt-r29-REPORTE.md`, 3.8/10.
  - Fotos de los clientes copiadas (solo lectura) a `C:\dev\datos\respaldos-experiencebt\tenant-assets-20261216\`.
- Web, API, admin y taquilla: hechos. Android/iOS: no aplica, porque no hubo cambios en la app.
- **Pendiente:**
  - Admin, Página: la «×» encima de cada foto, miniaturas sin medidas y rejilla 5+1.
  - Admin: foco invisible en Nuevo cliente y Nuevo evento, y CLS de Nuevo evento a 844.
  - Prueba «Poner a la venta» con Adam.

## 2026-12-16 07:52–08:10 UTC · Panel del promotor, fase 1: conversación por evento con carriles (claude-code, nube, hilo «Diseñar panel del promotor con chats por niveles»)

Adam aprobó el prototipo del panel (canvas https://claude.ai/artifact/GB59JkTbsmuEBXCj9s2RUs, propuesta
https://claude.ai/artifact/4stsxZxYAfRHMdqxEWMx7f) y pidió «comienza a implementar». Se empezó por la fase 1.

- **Qué es:** un evento tiene UNA conversación con cuatro carriles (Interno EBT, Mesa del evento, Operación de campo,
  Atención al público). Nadie recibe un chat por persona: cada quien ve solo los carriles y los hilos de su nivel.
- **Niveles (derivados del rol que ya existe, sin columnas nuevas):** SUPER_ADMIN = ExperienceBT (ve todo);
  ADMIN/PROMOTER del cliente = dirección (mesa y público); VENUE_MANAGER = supervisión (campo); TAQUILLA/SCANNER =
  campo (solo su hilo de estación y los avisos, que lee pero no escribe). Notas internas: solo ExperienceBT.
- **API (7d86bb9):** `apps/api/src/modules/conversations/` (`conversation-access.ts` es la matriz pura, 16 pruebas;
  servicio con 8 pruebas en memoria). Rutas `GET /events/:eventId/conversation`, `POST …/threads`,
  `GET|POST …/threads/:threadId/messages`. 403 a quien pide un hilo ajeno aunque conozca el id. Los hilos nacen solos
  al abrir la conversación (General, Operación, Pagos y reembolsos, Avisos, uno por taquilla o puerta asignada), bajo
  candado por evento. Probado contra Postgres real en la nube (migraciones completas + flujo con 6 cuentas).
- **Migración `20261216080000_event_conversations`:** aditiva (EventThread, EventMessage, EventThreadRead, 3 enums).
  **Cualquier despliegue de api desde 7d86bb9 necesita `prisma migrate deploy` antes.**
- **Admin:** entrada «Conversación» en el menú del evento (`/events/[eventId]/conversation`, enlace directo
  `?hilo=<id>`), `components/conversation/`, `lib/queries/conversation.ts`. Carriles arriba, hilos a la izquierda,
  «Lo ven: …» en cada hilo, nota interna en ámbar para no confundirla, borrador por hilo, error en su lugar sin perder
  el texto, se actualiza sola cada 6 s. Vista en claro, oscuro y celular con API simulada.
- **Con sesión real (08:10–08:20 UTC, todo en la nube):** api + admin + Postgres + Redis locales, cuentas de prueba de
  los cuatro niveles. Por HTTP: cada nivel recibe solo lo suyo, 403 al hilo ajeno, 401 sin sesión, 400 a mensaje vacío
  o campos de más. En navegador con inicio de sesión real: ExperienceBT manda mensaje y nota interna, el cliente no ve
  la nota y abre un tema, supervisión ve el pendiente de Taquilla 2 en celular. Único defecto: la ruta decía
  «Conversation»; corregido. **Falta verla en producción o prueba-noche**, que es donde corre el capataz.
- **Falta de la fase 1:** verla con sesión real en un cliente de prueba; la app de taquilla aún no muestra su hilo;
  «oficina del cliente» (contabilidad) todavía cae como dirección; sin tiempo real (consulta periódica).
- **Fases siguientes (sin empezar):** 2 alta exprés + bóveda, 3 bandeja «Hoy» y asistente de IA en la esquina,
  4 atención al público y automatizaciones, 5 modo en vivo + app. Preguntas abiertas para Adam: quién es el ejecutivo
  de cuenta, avisos por app o WhatsApp, monto de reembolso sin consulta.
- Sin desplegar. `packages/database/generated/client` está versionado y `pnpm db:generate` lo ensucia: no se subió.

## 2026-12-17 · Mapa 3D de la página de venta al nivel de la referencia (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Adam mandó capturas del visor 3D con butacas (Auditorio Metropolitano, «Levantarme») y dijo que el nuestro aún no se ve así. La tienda usa EventZoneStage (venue-stage): abría de lejos y desde arriba, con nombres de zona encimados, acabado «medio» (sin oclusión) y butacas libres en gris.
- Cambios en packages/venue-stage: `opening="sala"` (toma desde la luneta mirando el escenario; con gente de pie el ojo se adelanta a media zona de butacas; sin giro automático; órbita con distancia y altura mínimas menores), nombres de zona solo al alejarse, acabado completo en escritorio también sin barras, `zoneTint` (butacas libres con el color de su zona en la tienda por zonas) y gradas casi color concreto (antes muros del color de la zona). Probado con swiftshader en auditorio, teatro y explanada, escritorio y 390 px. Falta verlo con GPU real y en prueba-noche tras desplegar web.

## 2026-12-17 · Rondas 54 y 55 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 54 (PC, fbdba6b): sin bloqueos ni graves. Automático: Inicio 10, Venta con mapa 10, Feria 10, Buscar 9.9, Corte 9.9, Ajustes 9.9 (claro y oscuro). A ojo pasan Ajustes y Buscar; Inicio, Venta y Corte tenían repetidos y jerga. Reporte ebt-r54-taquilla-REPORTE.md, capturas ebt-r54-ojo.
- Ronda 55, a ojo: Corte sin ID interno de sesión, sin PIN de ejemplo, sin «drops»/«export»/«handoff», sin el panel de conciliación que repetía efectivo/tarjeta/cortesía (Auditoría ocupa su columna), «Esperado» una sola vez, F12 oculto con el dedo. Inicio sin botón de corte repetido, sin «Sincronización» (ya lo dice el estado de arriba), sin «Ver todos» (lo hace la ficha Eventos), Reimprimir apagado sin venta, fichas de 56 px en celular, fechas con un solo formato, «Vender» sin mayúsculas. Venta sin el subtítulo de pasos repetido, cantidad en la columna 2 (antes vacía), leyenda con palabras completas, sin «Disponibles en zona» repetido (solo avisa si faltan), ayuda de teclado del mapa solo para lector de pantalla, montos rápidos en un renglón.

## 2026-12-17 · Rondas 52 (resultado) y 53 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 52 (PC, 544dcef): Venta 10/10 automático (mapa, Feria y oscuro). Inicio 9.0, Buscar 8.9, Corte 8.9, Ajustes 9.0: todas por los íconos grises de la barra de abajo. A ojo, Ajustes no pasaba: vista previa del boleto cortada, notas de desarrollo a la vista, siete botones negros iguales, «EXPERIENCEBT» repetido en el boleto de prueba. Reporte ebt-r52-taquilla-REPORTE.md.
- Ronda 53: barra de abajo con un color por módulo (Inicio índigo, Venta verde, Buscar azul, Corte ámbar, Ajustes violeta) y pastilla en la activa; Ajustes reescrito en lenguaje de mostrador, vista previa escalada al ancho, una sola acción sólida por tarjeta (pruebas en contorno), sin el botón repetido «Guardar y probar puente», boleto de prueba con «Evento de prueba»; párrafo del relevo en Corte a 60ch.

## 2026-12-17 · Rondas 50 y 52 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 50 (PC, 902fcc2): sin bloqueos. Ajustes 10/10 automático (primera vista en 10); venta con mapa 9.9, buscar 9.9, corte 9.5, Feria 9.3 (falso positivo de la barra sticky), inicio 8.8 (aún sin la barra de 0acb7cf). CLS ≤ 0.003. Reporte ebt-r50-taquilla-REPORTE.md.
- Ronda 52: rellenos y posiciones a la rejilla de 4 px (55 valores) cuidando que los controles con mouse sigan en 36 px; indicador «En vivo / Se actualiza solo» con ancho fijo (quitaba el último salto de Venta); correo del relevo con type=email; párrafo del relevo a 32rem.
- Pendiente en el capataz (decisión de Adam, no se tocó): descartar sticky/fixed en «tarjetas pegadas» y aceptar inputmode=email en la regla de correo.

## 2026-12-17 · Ronda 51: Inicio de taquilla sin datos repetidos y barra de abajo en celular (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Barra fija abajo en celular (components/MobileNav.tsx): Inicio, Venta, Buscar, Corte, Ajustes; no sale en Venta (ahí abajo va «Cobrar») ni en el login. En Inicio, en celular, se esconden los mosaicos que ya están en la barra. Se le preguntó a Adam con tarjeta si prefiere esto o dejar los mosaicos; se avanzó con la barra (recomendada).
- Inicio sin repetir: fuera el panel «Terminal y caja» (todo ya estaba en el estado del turno), fuera la franja de atajos (las teclas ya van en cada mosaico) y fuera cajero, terminal, sesión y red del estado del turno (ya están arriba). Logo real de ExperienceBT en vez del ícono que parecía menú. Fecha sin «De» en mayúscula. Jerga quitada: «Un job a la vez», «Primario… soporte», «Venta COMP», «CFG».

## 2026-12-17 · Rondas 48 y 49 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 48 (PC, 2c8b44b, claro y oscuro): sin bloqueos. Inicio 8.6, venta con mapa 9.2, venta Feria 9.8, buscar 9.9, corte 9.3, ajustes 9.8. Lo que queda: barra inferior en Inicio (decisión de Adam) y el falso positivo de la barra sticky (-0.63 en venta con mapa). Reporte ebt-r48-taquilla-REPORTE.md.
- Ronda 49: márgenes y separaciones de la taquilla a la rejilla de 4 px (73 valores); «Eventos de hoy y próximos» y rótulos de campos de Corte en tipo oración; teclado de correo en Buscar y en el relevo de Corte (inputMode email, sin mayúscula automática); párrafo de relevo a 65ch.

## 2026-12-17 · Rondas 46 y 47 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 46 (PC, 521c216): sin bloqueos. Inicio 8.5, venta con mapa 7.5, venta por zonas 9.1, buscar 9.7, corte 9.1, ajustes 9.8. Sesión vencida: inert y teclas F bloqueadas, confirmado. Reporte ebt-r46-taquilla-REPORTE.md.
- Ronda 47: leyenda del mapa como grupo (div role=group) en vez de lista; con mouse los controles de venta a 36 px («Cobrar» queda en 40 como acción principal); borde de campos en claro #5f6670 (el de Corte daba 2.81:1); títulos con text-wrap: balance.
- Falsos positivos del capataz, a corregir en el capataz y no en la taquilla: «tarjetas pegadas» con la barra sticky de cobrar (medidor.js no descarta sticky/fixed).
- No se agrega barra inferior en Inicio: Inicio ya es el menú (mosaicos Venta, Buscar, Corte, Ajustes); una barra repetiría el menú, contra la regla de Adam de un solo menú por pantalla.

## 2026-12-17 · Rondas 44 y 45 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 44 (PC, 10e3d89): inicio 8.5, venta con mapa 5.5 con un bloqueo (la leyenda del mapa en celular se deslizaba de lado), venta por zonas 9.1, buscar 9.7, corte 9.1, ajustes 9.8. Reporte ebt-r44-taquilla-REPORTE.md.
- Ronda 45: leyenda del mapa en celular en dos columnas de 44 px, sin desplazamiento; con mouse las zonas van en un renglón (71→40 px), los métodos con su tecla al lado (57→40), «Recibido» y «Cobrar» a 40; con la sesión vencida la venta queda `inert` y las teclas F no cobran; «Polling · Canvas» cambió a «Se actualiza solo».

## 2026-12-17 · Rondas 42 y 43 (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 42 (PC, b92a446): inicio 8.0, venta con mapa 6.9 (bloqueo nuevo: la leyenda en fichas ensanchaba la página a 531 px en celular), venta por zonas 9.1, buscar 9.7, corte 9.1, ajustes 9.8. Renovación de sesión 53651f8 probada en montaje de mismo origen: un solo /auth/refresh y la petición se repite sin aviso; sin cookies sale el aviso. Reporte ebt-r42-taquilla-REPORTE.md. Ojo en Windows: compilar con MSYS_NO_PATHCONV=1 desde Git Bash o /api/v1 se vuelve una ruta de Git.
- Ronda 43: columnas de Venta con minmax(0, …) (adiós desplazamiento lateral); reloj y fecha de Inicio con alto reservado; con mouse, campos del comprador a 36 px y «Cobrar»/«Cambiar» a 40 px; con la sesión vencida la venta se atenúa y no responde (html[data-session='expired']).

## 2026-12-17 · Rondas 40 y 41: taquilla sin bloqueos y sesión vencida explicada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 40 (PC, 28d0315 = c6bcc73 compilada): sin bloqueos. Inicio 8.5, venta con mapa 6.9, venta por zonas 9.1, buscar 9.6, corte 8.8, ajustes 9.4; Venta ya no brinca (CLS ≤0.002). Reporte ebt-r40-taquilla-REPORTE.md.
- Ronda 41: aviso «Tu sesión venció… Entrar de nuevo» en PosShell cuando el api responde 401 (lib/session-expired.ts), y el login lo explica con ?vencida=1; leyenda del mapa en fichas de 32 px en una fila en celular; barra de cobrar a 24 px del bloque anterior; radios solo 8/12/píldora en venta, mapa, corte y contador; bordes de campos de Corte al token; controles de Venta a 40 px con mouse; «ESC/POS» fuera de Ajustes; Buscar sin autocompletar; transiciones suaves en botones y enlaces.
- Hallazgo de fondo: el token de la taquilla dura 15 min y la taquilla no lo renueva (las cookies de renovación viven en el host del api y la taquilla no puede leer su CSRF). Un cajero real tendría que volver a entrar cada 15 min. Propuesta: servir /api también en taquilla.experiencebt.com.mx (Traefik) y renovar como el admin. Pendiente de decidir.
- Renovación de sesión (resuelto): en producción la taquilla ya habla con el api por su mismo host (Traefik /opt/traefik/config/ebt-taquilla.yml enruta taquilla.experiencebt.com.mx/api al api; la imagen trae NEXT_PUBLIC_API_URL=/api/v1), así que la cookie de renovación es de la taquilla. apiFetch (lib/auth.ts) ahora manda credenciales, y ante un 401 renueva una vez con el CSRF de la cookie boletera_csrf (con candado entre pestañas) y repite la petición; si no puede, sale el aviso de sesión vencida. Sin cambios de Traefik ni de variables.
- Pendiente: barra inferior de Inicio en celular.

## 2026-12-16 · Rondas 38 y 39: taquilla, sexta medición y venta armada de una vez (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 38 (PC, 4cce382): inicio 8.5, venta con mapa 5.2, venta por zonas 6.9, buscar 9.6, corte 8.8, ajustes 9.4; Venta solo brinca a 820×1180. Reporte ebt-r38-taquilla-REPORTE.md.
- Ronda 39: el api de taquilla (taquilla-events.service.ts) marca cada evento con `hasSeatMap`; Venta ya no pide /map para funciones sin mapa (sin 404) y decide el modo con la lista. Mientras carga el catálogo se muestra un solo bloque y la venta aparece armada de una vez. Esqueletos con las medidas reales (2 zonas, tarjeta de 44 px, mapa con la fórmula de .mapShell). Botones − y + de 48 px. «hold» → «apartado». Cambio de api: necesita desplegar api y taquilla juntos.

## 2026-12-16 · Rondas 36 y 37: taquilla, quinta medición y quinta pasada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 36 (PC, 8e2f2aa): inicio 8.5, venta con mapa 3.8, venta por zonas 5.7, buscar 9.6, corte 7.7, ajustes 9.4; Venta aún brinca al cargar. Reporte ebt-r36-taquilla-REPORTE.md.
- Ronda 37: esqueleto de la tarjeta del evento y de zonas mientras carga el catálogo (aunque aún no haya evento elegido); 0 boletos mientras no se sabe si hay mapa (no aparecen y desaparecen los montos rápidos); renglón de estado del mapa a 3rem y conteos de la leyenda con ancho fijo; barra fija de cobrar estática con poca altura (teléfono acostado); separaciones de 8 px en niveles del mapa y en Teclado/Denominaciones; controles de 48 px a `--tap`; botones heredan el cuerpo (quita el 13.3 px).

## 2026-12-16 · Rondas 34 y 35: taquilla, cuarta medición y cuarta pasada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 34 (PC, 5c860a4 compilada): inicio 8.0, venta con mapa 2.8, venta por zonas 5.1, buscar 6.2, corte 6.3, ajustes 8.9. Reporte C:\dev\datos\capataz\ebt-r34-taquilla-REPORTE.md.
- Ronda 35: Venta espera a saber si hay mapa (`mapPending`) antes de pintar cantidad o mapa, con un esqueleto del alto del mapa y «Cobrar» deshabilitado mientras; el aviso de mapa sin publicar pasa a un renglón de estado fijo arriba del mapa (ya no lo tapa ni empuja); flecha de regreso 44 px; teclas del corte a 8 px; separación entre zonas y cantidad; efectivo rápido a 8 px; las zonas se anuncian con su texto visible; `small` a 12 px (quitaba el sexto tamaño); cuerpo global 14 px con interlineado 1.45; Buscar a 44 px; «F1» con contraste mayor a 6:1; textos «Venta · Por zona», «Sin conexión».

## 2026-12-16 · Rondas 32 y 33: admin 10/10 real y portada de respaldo (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 32 (PC, 3be3368 compilado con fotos reales): capataz automático 10/10, sin bloqueos, graves ni menores; las ocho vistas en 10. Informe C:\dev\datos\capataz\ebt-admin-r32\2026-12-16_1431\INFORME.md.
- Ronda 33: ficha del cliente sin portada usa la primera foto de su página; sin fotos, degradado con su color de marca; sin marca, plata (oscuro en tema oscuro) en vez de la franja negra.
- Para el próximo despliegue del api: migración 20261216120000_station_credentials (hilo del panel del promotor).

## 2026-12-16 · Ronda 30: admin con fotos reales (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 29 (PC, admin compilado con las fotos reales): 3.8/10; lista, Resumen, Marca, Plan y Equipo en 10. Bajan Página (× encima de cada foto, fotos sin medidas, cuadrícula 5 + 1), Nuevo evento (salto al cargar en horizontal) y foco de teclado poco visible en Nuevo cliente y Nuevo evento. Reporte C:\dev\datos\capataz\ebt-r29-REPORTE.md.
- Arreglos: «Quitar» debajo de cada foto (ya no encima), fotos con width/height y lazy, cuadrícula fija 3 columnas (2 en celular); foco con anillo sólido en los campos (packages/ui Input: outline en :focus-within) y en select/textarea de `.ebt-fields`.
- Ronda 31 (PC, 6f0b0a8 compilado con fotos reales): siete vistas en 10, Página 6.6 solo por «Quitar» encajonado en 32×32 px en escritorio (regla vieja de la «×»); cambiada a min-height 32 px. Nuevo evento ya no salta (CLS 0). Reporte ebt-r31-REPORTE.md.

## 2026-12-16 · Ronda 29: taquilla, tercera pasada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Adam (16:42 UTC) aprobó subir a producción y copiar las fotos del servidor; despliegue de f9085d9 encargado a la PC con respaldo y rollback-20261216. Adam (16:43): «súbelo de nivel»; se toma la taquilla, lo más bajo en el capataz.
- Aviso «En línea» de PosShell sigue la conexión real (useSyncExternalStore sobre lib/connectivity) y authFetch marca «Sin conexión» cuando el servidor no responde.
- Venta: métodos de pago en renglones compactos en celular (≤600 px) y sin teclas rápidas con dedo; quitado tinte durazno de hover.
- Corte: contador de efectivo compacto en celular y sin el monto repetido en un tercer renglón; textos «Ventas sin enviar», «Volver al inicio» y aviso de turno en español claro.
- Buscar: ayuda sin «…» y ejemplo de folio en el campo. Ajustes: vista previa del boleto 5×8 completa (480 px, 5:8).
- Consola limpia y sin desborde en local en las cinco vistas.
- Ronda 28 (PC, f9085d9 compilada): inicio 6.5, venta 1.3, buscar 5.2, corte 5.7, ajustes 6.9; 3 bloqueos, 25 graves. Reporte ebt-r28-taquilla-REPORTE.md. Fotos del servidor copiadas (solo lectura) a C:\dev\datos\respaldos-experiencebt\tenant-assets-20261216.
- Con su detalle: Inicio sin error de hidratación (fondo de caja guardado se lee tras pintar); Buscar no prueba /scan con un folio (adiós 400); Ajustes reserva el alto de la vista previa; Venta reserva lugar para las zonas mientras cargan y el aviso de mapa sin publicar va encima del mapa sin empujar. Pendiente: la columna Cobrar cambia al llegar el mapa.

## 2026-12-16 · Rondas 26 y 27: segunda medición de la taquilla y segunda pasada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 26, capataz en la PC sobre 2a80f91 con la taquilla compilada (notas reales): inicio 4.6, venta 0, buscar 4.1, corte 3.1, ajustes 4.1; bloqueos 11→4, graves 107→60. Reporte: C:\dev\datos\capataz\ebt-r26-taquilla-REPORTE.md.
- Ronda 27: Corte sin error de hidratación (caja y cajero se leen tras pintar; muestra el nombre del cajero, no su id); botón del lienzo del mapa invisible hasta foco de teclado (ya no tapa el mapa); etiquetas del mapa a 12 px; verde de éxito #166534 en claro (contraste ≥4.5 sobre verde claro); borde de campos con token `--field-border` (claro #7a818c, oscuro #6b7280) y foco con aro visible; texto de cuerpo 12→14 px (50 reglas; las etiquetas en mayúsculas siguen en 12); títulos de pantalla 20 px; select y botones de Ajustes al alto `--tap` con separación; «POS» cambiado por «Caja»/«Venta»/«Mapa de asientos».
- Sin resolver todavía: error #418 de Inicio (no se reproduce en local con API simulada), salto al cargar en Venta (CLS 0.44) y Ajustes, vista previa 5×8 recortada, barra de Cobrar tapando a 844, «CONTADO» al 73 % del alto en Corte a 360, indicador «En línea» que no cambia sin API en Venta y Buscar, 400 en consola al buscar.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 · Ronda 25: diseño de la taquilla, primera pasada (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Letra: 150 tamaños de las hojas de la taquilla llevados a la escala 12/14/16/20/28 (antes hasta 10 tamaños por vista).
- Campos con nombre visible (`label.ebt-field` en globals.scss): comprador, correo, código de descuento y PIN de gerente en Venta; PIN actual y nuevo en Ajustes; búsqueda con etiqueta para lector de pantalla; teclado numérico en PIN.
- Alto de controles por token `--tap`: 36 px con mouse, 44 px con dedo (19 reglas que fijaban 44 px).
- Mapa: «Escenario» se dibuja dentro de su rectángulo en el SVG (ya no flota sobre los botones); botón del lienzo con fondo del tema.
- Visto en local (API simulada): sin errores de consola ni desborde. Quedan en Ajustes: vista previa del boleto 5×8 recortada y select de impresora sin estilo. Falta medir en la PC.

## 2026-12-16 · Rondas 23 y 24: primera medición de la taquilla y arreglos de función (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 23, capataz en la PC sobre main cea394f (primera vez sobre la taquilla, claro): inicio 1.2, venta 0, buscar 2.3, corte 0, ajustes 0; 11 bloqueos, 107 graves, 31 menores. Reporte: C:\dev\datos\capataz\ebt-r23-taquilla-REPORTE.md. Confirmado: asientos sin boleto apagados con aviso, tema cambia al instante, folio corto RCP-7311ACB7 encontrado en Buscar.
- Ronda 24: fondo del mapa con token `--map-bg` (seguía negro en claro); Buscar acepta el folio con «RCP-» (lib/folio.ts) y la ficha, la lista y entregas muestran el folio corto en vez del UUID; ayuda dice «folio RCP-…»; sin API sale «Sin conexión con el servidor…» (lib/auth.ts ya no arma el texto técnico; regla de api-error por prefijo); el error de asiento dice «A-1» y no el id interno; hidratación: tema con next/script beforeInteractive y Ajustes lee Web Serial en useEffect. Consola limpia en inicio, venta, buscar, corte y ajustes en local.
- Pendiente para la siguiente ronda de la taquilla: escala de letra (cuerpo 12 px, hasta 10 tamaños), etiquetas visibles en Nombre/Email/Código promo/búsqueda/PIN, encimado de «ESCENARIO» con el botón del mapa y salto al cargar (CLS 0.42), barra de Cobrar tapando «VIP» a 844, controles de 44 px en escritorio, barra inferior en Inicio en teléfono, contraste, indicador «En línea» que no cambia sin API.
- Autoría (regla 9): desde aquí los commits van con autor AdamPark7014, sin trailers. Los anteriores con autor «Claude» no se reescriben sin que Adam lo pida.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 · Ronda 22: taquilla en tema claro, errores en español y folio corto (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Mapa de asientos de taquilla (components/PosSeatMap.tsx): vendidos, seleccionado, fuera de presupuesto, aros y piezas del recinto (pasillos, obstáculos, salidas, LED, bocinas, puertas, focos, escenario) toman tokens `--seat-*` y `--map-*`; valores claros en app/globals.scss. El lienzo se vuelve a pintar al cambiar de tema (useThemeTick).
- Nuevo lib/api-error.ts (`apiErrorMessage`): traduce los errores conocidos del API (asiento no disponible, apartado vencido, turno, sesión, permisos, sin conexión…), escribe fechas ISO como fecha local y nunca enseña inglés desconocido (usa la frase del lugar). Conectado en venta, corte, ajustes, buscar, login, entregas, inicio, OrderTicketActions y lib/pos.
- Folio del recibo: el API (taquilla-pos/willcall.service.ts) da `RCP-` + 8 caracteres en mayúsculas en vez del UUID completo. Buscar usa `contains` sobre publicId, así que el folio corto encuentra la orden.
- Falla «2000 asientos pero no deja apartar» (prueba-noche): la taquilla pintaba como disponible todo asiento del mapa sin boleto emitido; el API aparta solo boletos AVAILABLE con ese seatId (inventory.service.ts holdSeats), y los boletos por asiento se crean al publicar el mapa (venue-layout/event-publish.service.ts), no con «Poner a la venta» (que salta funciones con asientos). Ahora esos asientos salen apagados, no se dejan elegir y un aviso dice que hay que publicar el mapa desde el panel.
- tsc de taquilla limpio; prueba local del traductor 1/1. No visto todavía con datos reales en la PC. Necesita desplegar api y taquilla.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 · Rondas 20 y 21: las ocho vistas del admin en 10 y tres detalles a ojo (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 20, capataz en la PC sobre main f06bc0f (claro, 11 anchos, sin los artefactos del entorno local): las ocho vistas en 10, 0 graves y 0 menores. Reporte: C:\dev\datos\capataz\ebt-r20-REPORTE.md. El automático local sigue en 0 solo por fotos 404 y el botón de Next en dev.
- Ronda 21 (detalles vistos a ojo a 390 px, no medidos aún): el dominio de la tarjeta de cliente se parte en un punto y no a media palabra; «Pide un cambio» con ejemplo corto y el campo a renglón completo en celular; en el historial de versiones «Regresar» baja a su renglón en celular.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 · Rondas 18 y 19: sexta medición y los dos detalles que quedaban (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- Ronda 18, capataz en la PC de Adam sobre main c55d590 (tema claro, sin los artefactos del entorno local): clientes 9.8, nuevo cliente 10, Resumen 10, Página 9.9, Marca 10, Plan 10, Equipo 10, nuevo evento 10. Reporte: C:\dev\datos\capataz\ebt-r18-REPORTE.md.
- Ronda 19 (solo estilos del admin): la tarjeta de cliente en celular va compacta, sin franja de portada y con el logo a la izquierda (antes una tarjeta ocupaba 41 % del alto a 360/390); «+ Foto» ocupa siempre su propio renglón a todo el ancho en vez de quedar como mosaico suelto.
- Visto en local a 390 px con API simulada, sin desborde. Falta volver a medir en la PC.
- La nota automática local sigue en 0 solo por fotos de tenant 404 (viven en el servidor) y el botón de Next en dev; para la nota real hace falta correr el admin compilado y tener las imágenes.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 12:05–12:30 UTC · Rondas 16 y 17: quinta medición y ajuste fino (claude-code, nube, mismo hilo)

Quinta medición sobre f5a230b (reporte `C:\dev\datos\capataz\ebt-r16-REPORTE.md`). Mi arreglo del enlace «Saltar al contenido» (recorte con `clip-path`) metió 2 bloqueos en las 8 vistas: el capataz lo leyó como texto visible con contraste 1.06:1. Sin eso: Resumen, Marca, Plan y Equipo 10; Página 9.9; nuevo cliente 9.5; clientes 9.3; nuevo evento 9.0.

Arreglado en la ronda 17:
- Enlace de salto: caja real de 1×1 px sin foco (`clip: rect(0,0,0,0)`, sin padding ni borde); al recibir foco se ve completo.
- `packages/ui` Input en táctil: caja de 46 px para que el campo mida 44 (el borde le quitaba 2 px).
- Nuevo cliente y nuevo evento: campos de tamaño normal (32 px con ratón, canon 28–36) en vez de `lg` (40 px); selects y textareas igual. En táctil, 44 px.
- Nuevo evento: 2 px más entre «Función 1» y «Agregar función» (quedaban a 7 px).
- Lista de clientes: ninguna tarjeta sola en su renglón cuando la cuenta deja una suelta (5 tarjetas: 3 + 2).
- Medido en la nube con el mismo criterio: campos 32 px a 1366 y 44 px a 390; mediana de controles 32–36 en escritorio y 44 en celular; enlace de salto 1×1.

Sigue abierto: tarjetas de 41 % del alto en celular en la lista; «+ Foto» sola en su renglón a 390. Falta la sexta medición.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 11:40–12:05 UTC · Rondas 14 y 15: cuarta medición y altos de controles (claude-code, nube, mismo hilo)

Cuarta medición sobre 78628a9 (reporte `C:\dev\datos\capataz\ebt-r14-REPORTE.md`), sin artefactos locales, ronda 12 → 14: clientes 9.3 → 9.3, nuevo cliente 6.3 → 8.2, Resumen 6.7 → 9.0, Página 8.6 → 9.2, Marca 9.5 → 9.5, Plan 8.8 → 8.8, Equipo 9.5 → 10, nuevo evento 6.8 → 7.5. Claro y oscuro salen iguales. Ya no hay hallazgos de escala de letra.

Arreglado en la ronda 15:
- `packages/ui` Input: el `input` llena el alto de su caja (`align-self: stretch`). El capataz medía 25 px porque mide el campo y no la caja; era lo que más restaba en nuevo cliente, Plan y nuevo evento.
- Enlace «Saltar al contenido» escondido con recorte en vez de `top: -100px` (aparece igual al recibir foco).
- Altos con ratón en pantalla ancha: 36 px en apartados, migaja, botones cromados, campos de cupo y controles de la página de venta (canon 28–36). En táctil siguen en 44 px.
- Campos de cupo con borde visible sobre el tablero oscuro; el apartado activo responde al ratón; transición en botones.
- `autoComplete` y `name` en los campos de nuevo cliente y nuevo evento.

Sigue abierto: tarjeta sola en su renglón en la lista de clientes (5 tarjetas a 820 y 1536); tarjetas de 41 % del alto en celular; «+ Foto» sola en su renglón a 390.

- Comprobado: tsc del admin limpio; visto a 360 y 1366 con API simulada. Falta la quinta medición.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 11:10–11:40 UTC · Rondas 12 y 13: tercera medición y escala de letra (claude-code, nube, mismo hilo)

Tercera medición sobre 3d16b58 (reporte `C:\dev\datos\capataz\ebt-r12-REPORTE.md`), sin artefactos locales, ronda 10 → 12: clientes 8.8 → 9.3, nuevo cliente 6.3 → 6.3, Resumen 5.2 → 6.7, Página 7.2 → 8.6, Marca 7.8 → 9.5, Plan 7.3 → 8.8, Equipo 8.1 → 9.5, nuevo evento 6.8 → 6.8.

Lo que pide el canon (perfil erp): máximo 5 tamaños de letra por vista contando menú y barras, cuerpo 13–14 px en escritorio y 14–16 en celular, título 18–28; controles de 28–36 px en escritorio y 44 o más en táctil (mide el `input`, no la caja que lo envuelve, y cuenta el enlace oculto «Saltar al contenido»).

Arreglado en la ronda 13:
- Escala única 12 / 14 / 16 / 20 / 28 en lista de clientes, nuevo cliente, ficha, lanzamiento, página de venta y nuevo evento (antes 7–8 tamaños). Etiquetas de campo a 14 px en estas pantallas. Contado en la nube con el mismo criterio: 5 por vista, más uno de un texto solo para lectores de pantalla.
- Nuevo cliente: los pasos ocultos en celular ya no usan `font-size: 0`; la vista previa del panel ya no va pegada en una columna (tapaba 298 px a 360).
- Resumen: el hueco de carga del lanzamiento tiene el alto del tablero real; «Eventos» ya no brinca 573 px.
- Apartado «Plan» con 44 px de ancho mínimo a 360.

- Comprobado: tsc del admin limpio; visto a 360 y 1366 con API simulada. Falta la cuarta medición del capataz.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 10:30–11:10 UTC · Rondas 10 y 11: segunda medición del capataz y arreglos (claude-code, nube, mismo hilo)

Segunda medición en la PC de Adam sobre a830603 (reporte `C:\dev\datos\capataz\ebt-r10-REPORTE.md`). El automático da 0/10 en local por fotos que dan 404 fuera del servidor y por el botón de Next en desarrollo. Sin eso, ronda 6 → ronda 10: clientes 8.8 → 8.8, nuevo cliente 5.8 → 6.3, Resumen 5.5 → 5.2, Página 5.5 → 7.2, Marca 7.8 → 7.8, Plan 6.9 → 7.3, Equipo 8.1 → 8.1, nuevo evento 5.0 → 6.8. Mapa 3D confirmado: arrastrar ya no elige zona, un toque sí, y en celular los mandos no tapan etiquetas. La «franja negra» a 1366 solo sale en la captura de página completa del capataz, no en el navegador.

Arreglado en la ronda 11:
- Lista de clientes: tonos de «Listo para vender», «En venta» y «Falta» con contraste en claro y en oscuro (`clients.module.scss`).
- Ficha: migaja «Clientes» a 44 px, selectores de color a 44 px, apartados con 8 px entre sí también en celular y respuesta al toque en el activo.
- Mapa 3D: «Vista inicial» regresa al ángulo con que abre la página (el encuadre se sigue tomando hasta el primer gesto), no al primer cuadro.
- Taquilla: acción principal con color en los dos temas (`--cta-gradient` verde a azul y `--cta-fg`): «Nueva venta», «Cobrar», «Preparar cierre de turno». Antes en claro quedaba blanco sobre blanco. «Cuadrado/Faltante» del corte con tokens de éxito y peligro; restos gris oscuro del corte y del conteo a tokens; «Reimprimir» del recibo con estilo.

Sigue abierto:
- Capataz: 7–8 tamaños de letra (el canon pide 5); controles de 38 px en celular en algunas pantallas; «Nuevo cliente» a 360 con barras que ocupan 57 % del alto; «Plan» con 13 controles en la primera pantalla; salto al cargar Resumen a 820.
- Taquilla en claro: el mapa de asientos sigue con paleta oscura (colores fijos en `PosSeatMap.tsx`); avisos de error en inglés y con fecha ISO; el recibo muestra el UUID entero como folio.
- **Falla de función (pendiente nuevo):** en prueba-noche la taquilla dice 2000 asientos disponibles pero reservar A-1 responde «not available»; el evento nunca se publicó desde el mapa. Revisar en producción antes de vender con asientos en taquilla.
- No se volvió a pasar el capataz después de la ronda 11.
- Nada desplegado. Producción sigue en 277e0e5. Ojo: main ya trae la migración 20261216080000_event_conversations (hilo del panel del promotor).

## 2026-12-16 09:50–10:30 UTC · Ronda 9: arreglos del capataz y del mapa 3D (claude-code, nube, mismo hilo)

El capataz corrió en la PC de Adam sobre acaad8e (11 tamaños, base local desechable). Ninguna pantalla nueva llegó a 10. Reporte: `C:\dev\datos\capataz\ebt-r6-REPORTE.md`. Notas (entre paréntesis, sin lo que solo falla en local): clientes 2.7 (8.8), nuevo cliente 3.8 (5.8), ficha Resumen 4.0 (5.5), Página 0.6 (5.5), Marca 6.3 (7.8), Contrato 5.4 (6.9), Equipo 6.6 (8.1), nuevo evento 2.8 (5.0).

Arreglado en esta ronda:
- Un solo menú en celular: la hamburguesa de arriba ya no sale cuando existe la barra inferior con «Más» (`shell.module.scss`); queda solo en teléfono acostado.
- Ficha: «Contrato» pasa a llamarse «Plan» y los cinco apartados caben a 360 px, con 8 px entre sí en escritorio y respuesta al toque.
- Lanzamiento en celular: la acción de cada pendiente baja a su renglón (el texto quedaba en 70–120 px); gris del texto más claro.
- Eventos en celular: «Crear evento» es un renglón completo, no un rectángulo vacío.
- Página de venta: el «×» de las fotos mide 44 px; textareas a 16 px en celular.
- Nuevo cliente: tres pasos en la barra (el cuarto era la pantalla final) y sin el «Paso 1 de 3» repetido.
- Bordes de campos: token nuevo `--bl-field-border` en `packages/ui` Input (3.1:1 en claro, 3.2:1 en oscuro, definido en `apps/admin/app/globals.scss`).
- Acción principal con color: clase global `ebt-cta` (verde a azul, texto blanco ≥ 5.4:1) en «Continuar/Crear cliente», «Crear evento», «Poner a la venta» y «Publicar página». Una por pantalla; lo demás sigue en plata.
- Mapa 3D: soltar después de arrastrar ya no elige zona ni asiento (`e.delta > 6` en `StandingCrowd.tsx` e `InstancedSeats.tsx`). En celular los mandos tienen su franja bajo el mapa y ya no tapan las etiquetas.

Sin arreglar todavía: 7–8 tamaños de letra distintos por pantalla; vista previa del panel en «Nuevo cliente» (cajas negras); la pantalla «Página» sigue larga; la franja negra a 1366 en «Nuevo evento» no la pude reproducir en la nube. Falta volver a pasar el capataz.

- Regla 9 (commits sin Co-Authored-By): desde este commit ya no llevan el trailer. Los de hoy hasta 45987e1 sí lo traen; no se reescribió historia.
- Comprobado: tsc de admin, web y venue-stage limpios; admin visto a 360 y 1366 en claro y oscuro con API simulada. El mapa 3D no se volvió a ver corriendo después del arreglo.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 09:05–09:50 UTC · Ronda 8: tema claro en la taquilla (claude-code, nube, mismo hilo)

Decisión de Adam (07:43, tarjeta): la página de venta al público se queda con la marca de cada evento; claro y oscuro van en paneles y taquilla.

- La taquilla solo existía en oscuro. Ahora tiene claro, oscuro y automático: Ajustes → Apariencia (`components/ThemeSwitch.tsx`, `lib/theme.ts`, llave `ebt.taquilla.theme`, por terminal). Arranca en oscuro, como estaba.
- `app/globals.scss`: bloque `html[data-theme='light']` con los mismos nombres de token; token nuevo `--ink-rgb`.
- 198 colores fijos claro-sobre-oscuro (`rgba(255,255,255,…)`, `#f5efe6`, `#86efac`…) pasados a tokens en venta, corte, buscar, eventos, entrega y componentes. En oscuro se ve igual que antes. `OfflineBanner` no se tocó: su fondo es oscuro en los dos temas.
- Arreglo de paso: en Cobrar la caja de «Cambio» se salía del panel y en celular la pantalla desbordaba 13 px (`.tender` con `minmax(0, 1fr)`).
- Comprobado: tsc limpio; inicio, cobrar, eventos, buscar, corte, entrega, ajustes y login vistos en claro y oscuro a 1280 y 390 con API simulada y sin datos.
- No visto en claro: mapa de asientos (`PosSeatMap`), corte con turno abierto, conteo de efectivo y recibos, porque necesitan datos reales. Revisarlos antes de desplegar la taquilla.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 08:40–09:05 UTC · Ronda 7: tema oscuro sin textos perdidos en el admin (claude-code, nube, mismo hilo)

Adam (07:36, en el hilo del panel del promotor): tema claro y oscuro en todo el sistema, más plateado con algo de color y el logo de ExperienceBT.

- El admin ya tenía los dos temas, el botón de sol/luna, el cromado plateado y el logo de ExperienceBT en la barra. Lo que fallaba: en oscuro había textos invisibles.
  - Causa: `var(--bl-text, …)` y `var(--bl-hover, …)` no existen como tokens (los buenos son `--bl-text-primary` y `--bl-surface-hover`), así que caía el color de respaldo oscuro sobre fondo oscuro. Corregido en `clients/nuevo`, `clients/[orgId]/evento`, `events/nuevo`, `events/alta` y `ErrorBoundary`.
  - Colores fijos (`#fff`, `#fafafa`, `#0a0a0a`) del asistente de cliente pasados a tokens del tema.
  - `components/gallery/page.module.scss`: el botón sin fondo (`ghostButton`) usaba tinta del cromado y no se leía en oscuro. `gallery.module.scss`: pestaña activa y etiqueta de estado, igual.
- Comprobado: tsc limpio; lista de clientes, ficha, «Nuevo cliente» y «Nuevo evento» vistos en oscuro y claro con API simulada.
- Pendiente: `apps/web` (lo que ve el comprador) no tiene tema claro/oscuro; cada evento usa los colores de su marca. Falta decidir cómo convive el tema oscuro con la marca de cada evento.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 08:10–08:40 UTC · Ronda 5: ficha del cliente por apartados (claude-code, nube, mismo hilo)

- `apps/admin/app/(platform)/clients/[orgId]/page.tsx` + `client-detail.module.scss`: la ficha era una sola página de más de seis pantallas en celular. Ahora tiene cinco apartados en un control segmentado: Resumen (lanzamiento y eventos), Página, Marca, Contrato, Equipo.
  - Los apartados siguen montados al cambiar, así que lo escrito en uno no se pierde al ver otro.
  - Los enlaces del tablero de lanzamiento (`#marca`, `#pagina-venta`, `#modalidad`, `#equipo`) abren su apartado; no se tocó la API.
  - «Sacar de internet» ya no usa la ventana del navegador: confirma en su lugar, con «Cancelar» enfocado.
  - «Deshacer» en los colores sin guardar. Contrato y Equipo ahora van en tarjeta, como el resto.
  - Arreglo: en celular el botón «Importar datos» del encabezado se cortaba.
- Comprobado: tsc del admin limpio; visto corriendo con API simulada a 1366 y 390, sin desborde. Sin capataz todavía.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 07:25–08:10 UTC · Ronda 4: «Nuevo cliente» formal y a prueba de errores (claude-code, nube, mismo hilo)

Adam (07:22): «que al mismo tiempo sea muy formal todo. Como Apple literal».

- `apps/admin/app/(platform)/clients/nuevo/page.tsx` + `wizard.module.scss`: el alta de cliente usa el modelo de «Nuevo evento».
  - Textos: decía «evento» en todo un asistente de clientes (título «Evento y promotor», botón «Crear evento»). Ahora dice cliente.
  - Borrador automático (`lib/use-form-draft.ts`, llave `cliente-nuevo`): guarda texto y paso; el arte no se guarda y el aviso lo dice.
  - Errores en su campo (antes solo un aviso flotante) y el cursor va al primero. Correos con formato completo.
  - Corrector de correos nuevo `lib/email-suggest.ts`: «¿Quisiste decir ventas@gmail.com?» con un toque; sugiere, nunca cambia solo.
  - Pasos ya hechos se reabren con un toque; «Atrás» ya no aparece apagado en el paso 1; en celular la acción principal va arriba y a todo el ancho.
  - Pantalla final con una sola acción principal («Dar de alta su evento»); antes había cuatro botones parejos.
  - Color de botones por defecto: de dorado `#c9a227` a plata `#c7ccd4` (identidad: nunca dorado).
- `apps/admin/components/ErrorBoundary.tsx` + `.module.scss`: pantalla de fallo formal; el mensaje técnico queda plegado en «Detalle para soporte».
- Comprobado: tsc del admin limpio; pruebas del corrector 2/2; visto corriendo con API simulada a 1366 y 390, sin desborde horizontal. No se probó el alta contra una base real ni se pasó el capataz.
- Nada desplegado. Producción sigue en 277e0e5.

## 2026-12-16 07:10–07:45 UTC · Ronda 3: dirección visual y «Nuevo evento» como pantalla modelo (claude-code, nube, mismo hilo)

- **Adam (07:08):** «que toda la plataforma se vea futurista, pero de tech, pero al mismo tiempo muy como boletera,
  limpia, como Apple… todo se ve impecable». Es la dirección visual para todas las rondas.
- **Base (`packages/ui/src/components/Input.module.scss`, afecta a todo lo que usa `Input`):** en táctil el campo mide
  44 px y 16 px de letra (antes 34 px y 14 px, por debajo de la regla de 44 y con zoom de iOS al enfocar); se apaga el
  segundo anillo de foco que las reglas de marca pintaban dentro del campo.
- **«Nuevo evento» como modelo:** campos amplios (`inputSize="lg"`), lista y texto largo con el mismo borde, radio,
  sombra y foco que `Input` y flecha propia; una sola etiqueta; secciones numeradas 1–4; tarjetas con sombra suave; en
  pantallas ≥ 1180 px, a la derecha, el **boleto que se va armando** (negro y plata con perforación: cliente, evento,
  recinto, día, funciones, precios) con totales y aviso de datos por revisar; abajo de 1180 px queda la barra de resumen.
- **Verificado:** tsc del admin limpio; capturas a 1366 y 390 sin desborde.
- **Sin revisar:** las otras 14 pantallas del admin y las 2 de la web que usan `Input` (el cambio solo aplica en
  táctil o ≤ 640 px); pasar el capataz antes de desplegar.
- Web: en main (solo el `Input` compartido), falta desplegar. API: sin cambios. Admin: en main, falta desplegar.
- Pendiente: (af). Llevar el mismo modelo a «Nuevo cliente», ficha del cliente y ajustes.

## 2026-12-16 06:52–07:25 UTC · Ronda 2: alta de evento que no pierde lo escrito y avisa errores de dedo (claude-code, nube, mismo hilo)

- **Adam (06:51):** «continuar con las demás rondas mejorando por mucho la sistemática».
- **Despliegue en pausa:** la sesión de la PC dejó construidas las imágenes de e351ba3 (api 44bee4bdf8b3, admin
  aea926962b07) y el respaldo `backups/ebt-db-20261216-predeploy.dump` (copia en
  `C:\dev\datos\respaldos-experiencebt\20261216\`), pero **no subió nada**: Adam pidió pulir primero y la regla es
  que nada por debajo de 10 en el capataz va a producción. Producción sigue en 277e0e5. Se sube cuando Adam diga
  «súbelo», reconstruyendo desde el main de ese momento.
- **Piezas reusables (admin):** `lib/use-form-draft.ts` (borrador automático en el navegador, 7 días, aviso de
  recuperado con «Empezar de cero»; por eso no hace falta el «¿seguro que quieres salir?») y
  `lib/event-form-checks.ts` (avisos que no bloquean, lógica pura). Regla para los demás formularios largos: usar
  estas dos piezas en vez de inventar otra.
- **«Nuevo evento» (`clients/[orgId]/evento`):** borrador automático por cliente; recintos que el cliente ya usó como
  botones (la ruta `GET …/venues` existía y nadie la usaba); pegar el link de Google Maps llena el nombre del recinto;
  el día se lee en palabras («lunes, 30 de agosto de 2027») y no deja elegir días pasados; avisos: hora de madrugada
  («¿Querías decir 3 p. m.?»), año lejano, precio o cupo con un cero de más o de menos, cupo 0, hora repetida; nombres
  de boleto repetidos sí bloquean; al enviar con errores lleva y enfoca el primer campo; barra de resumen antes del
  botón (funciones, boletos, ingreso si se agota).
- **Verificado:** tsc del admin limpio; 6 pruebas de `event-form-checks` con `node --test`; en navegador con API
  simulada a 1366 y 390: se llena, se recarga y recupera todo, sin desborde.
- Web: sin cambios. API: sin cambios. Admin: en main, falta desplegar. Android/iOS: no aplica.
- Pendiente: (af). Siguientes rondas: «Nuevo cliente» con las mismas piezas, capataz de las pantallas nuevas, mapa 3D
  visto corriendo, tablero para el promotor.

## 2026-12-16 06:45–07:20 UTC · Pulido de interacción: errores de dedo en el lanzamiento y mandos del mapa 3D (claude-code, nube, mismo hilo)

- **Adam (16-12 06:43):** «pule muchísimo el diseño, interacción entre módulos, que no se encimen botones… el usuario
  se va a equivocar… el movimiento en el mismo mapa, el regresar, el girar, cada micro cosita… cada cosa tiene un gran
  porqué». Criterio a repetir en todo módulo: el error del usuario se previene, se avisa en su lugar y se puede deshacer.
- **Panel de lanzamiento (`apps/admin/components/platform/LaunchPanel.tsx`):** el cupo acepta «3,000» pegado, enseña
  la cifra con separador, pide segundo toque si parece un cero de más (≥ 10 veces el anterior o ≥ 20,000), no deja
  bajar de lo vendido y lo dice bajo el campo, Esc regresa el valor, «Deshacer» 10 s tras guardar; «Confirmar» se
  bloquea si hay cupos escritos sin guardar; el foco cae en «Confirmar» y Esc cierra; aviso de resultado con «Ver la
  tienda»; cada paso lleva ícono por estado (listo, se hace solo, falta).
- **Mapa del comprador (`apps/web/components/auto/SeatMapSection.tsx`, `packages/venue-stage`):** tocar una zona en
  3D ya no manda a comprar (un dedo que giraba te sacaba de la página): la elige y abre una barra con nombre, tipo,
  precio, «Comprar aquí» y «Cambiar» (Esc también). Mandos de 44 px sobre la escena: girar izquierda/derecha, acercar,
  alejar; «Vista inicial» aparece solo después de mover la cámara y regresa por el camino corto. Teclado con foco en la
  escena: flechas, + y −, 0 o Inicio. `Venue3DViewer` expone `cameraRef` (`Venue3DCameraHandle`: rotate, zoom, reset)
  y `onUserInteract`; el arrastre del dedo cancela el movimiento pedido por botón.
- **Verificado:** tsc de admin, web y venue-stage limpios; capturas del panel a 1366 y 390 con cupo de más y cupo
  vacío (sin desborde). **El mapa 3D no se vio corriendo** (sin datos de evento en la nube): revisarlo en
  `prueba-noche` al desplegar web, antes de darlo por bueno.
- Web: en main, falta desplegar. API: sin cambios en esta entrada. Admin: en main, falta desplegar. Android/iOS: no aplica.
- Pendiente: (af).

## 2026-12-16 06:20–07:15 UTC · Lanzamiento en un clic: tablero por cliente y «Poner a la venta» (claude-code, nube, hilo «Mejorar automatización y visual de la plataforma»)

- **Adam (16-12 06:19 y 06:20):** «métele muchísimo punch a toda la automatización de procesos… y la visual… no me
  convence nada»; «no solo visualmente, también en proceso está demasiado ineficiente».
- **Hallazgo:** un evento dado de alta desde el panel («Nuevo evento» o el borrador de la IA) nacía en `DRAFT`, con
  sus tipos de boleto (`Offer`) pero **sin boletos emitidos** (`Ticket`), y «Publicar inventario» solo sirve con mapa
  de asientos. La venta general aparta filas `Ticket` `AVAILABLE` (`inventory.service.ts`), así que esos eventos no se
  podían vender sin un seeder. El cupo que la IA deja en 0 tampoco se podía capturar en ninguna pantalla. Para saber
  qué le faltaba a un cliente había que abrir siete pantallas.
- **Hecho (API, `apps/api/src/modules/platform/`):** `launch.ts` (lógica pura, 11 pruebas) arma el tablero de 9 pasos
  (marca, evento, boletos, página, dirección, cobro en línea, equipo, modalidad, a la venta) con estado `done`/`auto`/
  `todo`/`warn`; `launch.service.ts` junta los hechos y ejecuta. Rutas, solo SUPER_ADMIN:
  `GET /admin/platform/launch` (resumen de todos), `GET /admin/platform/clients/:orgId/launch`,
  `POST …/launch/go-live` (emite los boletos que faltan con candado de fila, pasa las funciones `DRAFT` a `SCHEDULED`,
  activa los boletos, publica el borrador de la página y reabre la tienda si estaba fuera de internet; idempotente y
  auditado como `PLATFORM_CLIENT_GO_LIVE`) y `PUT …/launch/offers/:offerId` (cupo; no baja de lo vendido o apartado y
  retira los boletos libres que sobren). Sin migración. Eventos con asientos numerados no se tocan: mandan a su mapa.
  Sin pasarela se puede lanzar (vende la taquilla) y queda como pendiente visible.
- **Hecho (admin):** `components/platform/LaunchPanel.tsx` arriba de la ficha del cliente (tarjeta negra y plata con
  anillo de avance, botón «Poner a la venta» con confirmación que dice qué va a pasar, pasos por resolver con enlace
  directo, cupo por función editable); sustituye al aviso `StorefrontNotice`. Lista de Clientes: barra de avance y
  «En venta / Listo para vender / Falta: …» por tarjeta. Anclas `#modalidad` y `#equipo` en la ficha.
- **Verificado:** `npx jest --preset ts-jest --rootDir src modules/platform` 17/17; tsc del admin limpio; tsc de la
  api solo con el error de siempre de paquetes sin compilar (`@boletera/crypto`); capturas con API simulada a 1366 y
  390 en los tres estados, sin desborde horizontal (`/mnt/project-files/lanzamiento/`). **No probado contra una base
  real**: antes de usar el botón en un cliente de verdad, probarlo en `prueba-ia` o `pruebapayasos`.
- Web: no aplica. API: en main, falta desplegar (sin migración). Admin: en main, falta desplegar. Android/iOS: no aplica.
- Pendiente: (af).

## 2026-12-15 20:30–21:35 UTC · api, web y admin al día con main 277e0e5 (claude-code, PC de Adam)

- **Adam (15-12 20:29, tarjeta):** «Sí, súbelo todo» a «¿Subo a producción lo que ya está en main y falta desplegar?».
- Build desde un clon limpio de origin/main (`C:\dev\temporal\ebt-deploy-20261215`); el checkout normal
  (`ed3c01a` + 68 archivos sin commit de otras sesiones) no se tocó. Script y logs:
  `C:\dev\temporal\ebt-deploy-20261215-logs\`.
- **Respaldos:** base `backups/ebt-db-20261215-predeploy.dump` (copia con md5 en
  `C:\dev\datos\respaldos-experiencebt\20261215\`, junto con el dump retirado del 13-12 «antes-renombrar»).
  Imágenes `experiencebt-{api,admin,feria-web}:rollback-20261215` (= lo que corría) y `…:rollback-20261214-1338`;
  se quitaron 21 etiquetas rollback viejas (regla de 2 por parte). Disco del servidor 99 % → 83 % antes, 85 % después.
- **Migraciones:** ninguna pendiente (las 12 del repo están en `_prisma_migrations`, incluida `payment_gateway_accounts`).
  CentumPay no se activó (sin `PAYMENT_CREDENTIALS_KEY`).
- **Desplegado 21:29 UTC:** api `50edfe12b40a`, manager `5dc87a580d6b` (`-ApiPublicBase https://admin.experiencebt.com.mx`),
  web `930cd63ef66a` (`-ApiPublicBase https://feriapuebla.experiencebt.com.mx`). Incluye modalidad de servicio, equipo
  del cliente e interno, sitio de varias rutas, explanada 3D, registro en la orden, selector de evento y `.well-known`.
- **Smoke:** feriapuebla `/` y `/boletos` 200; admin health 200, `/login` 200, `access/scans` 401 sin sesión;
  pruebapayasos `/`, `/evento`, `/como-llegar`, `/preguntas`, `/boletos` 200; Feria `/evento` 404 como antes (portada
  propia, acceso general sin cambios); logs de api y web sin errores; los tres contenedores healthy.
- **Volver atrás:** `docker tag experiencebt-<parte>:rollback-20261215 experiencebt-<parte>:latest` y
  `bash scripts/remote-recreate.sh api web manager` en `/opt/experiencebt`.
- Web, API, admin: hecho. Android/iOS: no aplica (sin cambios de app en este despliegue).
- Pendiente: capataz en producción de las rutas y pantallas nuevas; regenerar y publicar pruebapayasos y el mapa de
  prueba-noche desde el panel.

## 2026-12-14 20:30 UTC · Modalidad de servicio, equipo del cliente, equipo interno y arquitectura (claude-code, nube, hilo «Construir plataforma escalable Experience multi-tenant»)

- **Adam (11-12 06:15, el hilo se retomó el 14-12):** armar toda la infraestructura de Experience: admin interno,
  perfiles de administración del cliente desde el admin, subdominio o dominio propio por cliente, servicio
  «paulatino» o «permanente» con comisión o pago fijo, escalable y estandarizado; además, la página pública se veía
  mal. Revisado contra main: subdominios, dominio propio, alta de promotores, página con IA y corporativo negro y
  plata ya estaban hechos por otros hilos (12–14 dic). Faltaban tres piezas, hechas aquí:
  - **Modalidad de servicio** por cliente (`apps/api/src/modules/platform/`, `settings.servicePlan`, sin migración):
    por evento o permanente; comisión (se escribe también en `commissionRate`), cargo por boleto, mensualidad,
    cuota de arranque, días de gracia, inicio/fin, notas internas. Al guardar ajusta la vigencia del dominio.
    Rutas `GET|PUT /admin/platform/clients/:orgId/plan`, `GET /admin/platform/service-plans` (solo SUPER_ADMIN).
    Panel en la ficha del cliente y resumen en cada tarjeta de Clientes.
  - **Equipo del cliente** en su ficha: crear cuentas (Administrador, Operación, Taquilla, Acceso) con contraseña
    temporal y liga de 7 días, mensaje listo para copiar; desactivar/reactivar (cierra sesiones).
    `GET|POST|PATCH /admin/platform/clients/:orgId/accounts`.
  - **Equipo interno** en `/team` (antes «no se administra desde aquí»): alta y baja de SUPER_ADMIN; no se puede
    desactivar a uno mismo ni al último activo. `GET|POST|PATCH /admin/platform/team`.
  - `docs/ARQUITECTURA-EXPERIENCE.md`: mapa único (líneas de negocio, hosts, alta, modalidad, escalado).
- **Verificado:** `service-plan.spec.ts` 6/6 (`npx jest --preset ts-jest --rootDir src modules/platform`); tsc del
  admin limpio; tsc de la api sin errores nuevos (los 21 de siempre: paquetes sin compilar y `page-studio.spec`);
  capturas con API simulada de la ficha (1366 y 390) y de Equipo.
- Web: no aplica. API: en main, falta desplegar (sin migración). Admin: en main, falta desplegar. Android/iOS: no aplica.
- Pendiente: (ae).

## 2026-12-14 02:20–19:00 UTC · Panel: sesión estable, recorrido en producción y textos en español (claude-code, PC de Adam)

- Sesión: el panel sacaba a Adam cada pocos minutos (la rotación del refresh con varias pestañas o iframes disparaba la
  detección de reúso y revocaba todo). Arreglo en 16c9aec/552aa68/025f743: `apps/admin/lib/http.ts` refresca bajo un
  Web Lock entre pestañas y `apps/api/src/modules/auth/auth.service.ts` da 30 s de gracia al token recién rotado.
- Recorrido de interacción en producción con la sesión de Adam (Claude in Chrome, una sola pestaña, iframe oculto):
  43 pantallas, 0 botones o enlaces rotos, 0 errores. Encontró jerga en pantalla; corregida en dc5a786, 8b409b6, 99e8ab7
  (ENTRY/EXIT/SOLD/COMPLETED/WEB/TAQUILLA → español, estado del evento y del boleto con etiqueta).
- 06cc9b3: tarjeta de cliente sin portada teñida con su color de marca; filtros de Accesos en una sola fila.
- Despliegues (rollbacks, máximo 2 por parte): api + manager desde 40aff71 (06:28, `rollback-20261214-rutas`), manager
  desde 8b409b6 (06:40, `rollback-20261214-jerga`), api + manager desde 438b5c1 con el arreglo de «Armar con IA» 400
  «compiled grammar is too large» (7f6c2fe) y 99e8ab7/06cc9b3 (`rollback-20261214-ia`). Smoke: health 200,
  access/scans 401 sin sesión, login 200.
- Docker de la PC: se cae cuando la PC corta procesos; se relanza con `Docker Desktop.exe` (nunca Reset). RAM libre
  ~400 MB por procesos de otras sesiones (WSL 2.4 GB, llama-server 1 GB): no se tocan.
- Capataz de diseño completo (`auditar.sh --anchos todos`) no terminó (salida 4: el stack local se cayó con el corte).
- Pendiente: (ad).

## 2026-12-14 01:30–06:10 UTC · Página IA: ilustraciones propias, respaldo rico y sitio de varias rutas (claude-code, nube + PC de Adam)

- **Adam (03:10):** la página de `pruebapayasos` «está super chafa». Causa: esa página nunca se publicó (había
  borrador, `published` vacío) y producción enseñaba el respaldo de 3 bloques. Hecho: escenas ilustradas con los
  colores de la marca (`theme.scene`, 9 escenas en `apps/web/components/auto/AutoScenes.tsx`), respaldo rico en
  `apps/web/lib/tenant-page.ts`, regla `pagina-pobre` en el validador, cada foto una sola vez y plano dibujado
  (44bf111, 37bf58a, 0856e7f). Panel: barra «Publicar página» y aviso de borrador sin publicar (f3640ca, 9b340e5).
- **Decisión de Adam (03:27), imágenes:** «Las dos mejor»: ilustraciones propias ya, e imágenes generadas con IA
  después. La Puerta IA hoy solo pasa texto: para imágenes por cliente falta que Adam dé de alta un proveedor de
  imágenes y su llave en la Puerta. Mientras, banco pregenerado en la laptop (`C:\dev\tools\genera.py`), pendiente.
- **Decisión de Adam (05:11):** «no debe ser una landing page… multi ruta». 7b0c070: cada evento es un sitio con
  Inicio, El evento (`/evento`), Boletos, Cómo llegar (`/como-llegar`) y Preguntas (`/preguntas`). La IA escribe
  `info` en la ficha (párrafos, para quién, programa, formas de llegar, reglas, preguntas); sin ficha o con ficha
  vieja cada ruta sale con lo que sabe la base. Archivos: `apps/web/components/auto/AutoRoot.tsx`, `AutoPages.tsx`,
  `AutoPages.module.scss`, `apps/web/app/{evento,como-llegar,preguntas}/page.tsx`, `apps/web/lib/tenant-server.ts`,
  `packages/shared/src/storefront-page.ts`, `apps/api/src/modules/ai-studio/page/page-prompt.ts`.
  Pruebas: shared 63/63, ai-studio 81/81, tsc web y api limpios. Capataz local (copia vieja, sin reglas de riqueza)
  en las cuatro rutas y todos los anchos: 10/10 automático con ficha y con respaldo.
- Mapa de `prueba-noche` armado desde el panel con IA (US$0.00045). Las rutas nuevas dan 404 en la Feria (portada propia).
- **Despliegues:** web y api f3640ca en producción. 7b0c070 pedido: web a la sesión de la PC de Adam, api y manager
  al hilo del panel. Falta confirmar.
- Pendiente: (ac) en Pendientes vivos.

## 2026-12-14 02:13–02:45 UTC · Revisión de todo lo pedido y tres pendientes sin dueño (claude-code, nube)

- **Adam (02:12):** «Revisa todos los prompts… revisa que todo ya esté hecho. Si falta algo, enlístalo todo y comienza a
  implementarlo». Se leyó el chat completo (11 al 14-12), los hilos y esta bitácora; la lista de hecho / en curso /
  falta / depende de Adam quedó en el hilo «Revisar y completar todo lo pedido».
- 3af5d19: el detalle de orden enseña los datos del registro (`posOps.registro`: tipo, empresa, cargo, escuela,
  intereses, gafetes, otros). API `GET /admin/orders/:id` agrega `registration` (solo llaves conocidas; nunca
  terminal ni tarjeta; `apps/api/src/modules/admin/order-registration.ts` + spec 2/2). Admin: sección «Registro» en
  `/orders/[id]` y en la orden dentro del evento.
- 902ccca: Accesos y Escáner de la consola (sin cliente) muestran qué evento miran y dejan elegirlo; por omisión el
  que está pasando, el próximo o el más reciente (`apps/admin/lib/console-event.ts`). Con cliente en sesión no cambia.
- 6e2bb46: la web sirve `/.well-known/assetlinks.json` y `/.well-known/apple-app-site-association` desde
  `APP_ANDROID_SHA256` y `APP_APPLE_TEAM_ID` (vacíos = 404; `apps/web/lib/app-links.ts`, variables en
  `deploy/experiencebt-platform.yml` y `.env.example`). App: `autoVerify` en Android y dominio asociado en iOS.
- tsc de api, admin y web limpio. Web: en main, falta desplegar. API: en main, falta desplegar. Admin: en main, falta
  desplegar. Android/iOS: en main (CI).
- Pendiente: desplegar api, manager y web; Adam da la huella de firma de Play y el Team ID de Apple cuando existan.

## 2026-12-13 (17:00) a 2026-12-14 (02:20 UTC) · Panel del promotor y admin: nada cortado, cada enlace funciona, desplegado (claude-code, PC de Adam)

- **Adam:** «el capataz… riguroso con interacciones entre páginas y que todo lleve a lugares»; «no quede nada cortado,
  punteado»; «Asegúrate de ya haber desplegado todo porfa revisa».
- **En main:** 7de07d0 (tableta táctil, portada del admin), c4ebade (sin «…»; correos que bajan en la @ con
  `EmailText`; enlaces rotos: Mapa del recinto, Órdenes del evento, `/venues`, Marca/Organización/Equipo en la consola;
  Página de venta como tarjeta porque la tienda no se deja incrustar; API: `GET /access/scans` y `/access/devices`,
  marca legible para el promotor, el interceptor de tenant deduce el cliente del evento o la compra para el
  superadmin), 2ce2272 (el panel ya no enseña errores técnicos crudos: `lib/http.ts` los cambia por mensajes en
  español), fb2a7bd (la API no compilaba en Docker: tipos de `AdmitOutcome` y `willcall`), d1406cc (escaneos en
  español). Otra sesión quitó los mismos «…» en paralelo (90c9913); en el rebase me quedé con su versión.
- **Desplegado 14-12 02:05 UTC:** api + manager desde el clon limpio `C:\dev\temporal\ebt-main-1213` en fb2a7bd
  (incluye mapas 3D 9bfe893 y pasarela 21b76c8; la migración `payment_gateway_accounts` ya estaba aplicada). Respaldo
  `experiencebt-{api,admin}:rollback-20261214-enlaces` (+ `rollback-20261213-1848`; máximo 2). Script:
  `C:\dev\temporal\ebt-panel-db\desplegar.sh` (se detiene si un build falla). Verificado: `/access/scans` 401 sin
  sesión (antes 404), FICTI → Accesos carga en producción con la sesión de Chrome de Adam, Feria `/` y `/boletos` 200.
- **Capataz de interacción** (fuera de git): `C:\dev\temporal\ebt-panel-db\enlaces.mjs` en local (FICTI 19 páginas,
  Feria 14, 0 fallas) y un recorrido en el navegador contra producción (iframe del mismo origen, hasta 80 pantallas).
  Capataz de diseño: `texto-truncado` es grave aunque tenga title (`C:\dev\scripts\capataz\lib\medidor.js`).
- **Trampas:** Docker de la PC se cae cuando la PC se desconecta (relanzar `Docker Desktop.exe`, nunca Reset); el build
  del admin a veces falla por la fuente de Google (reintentar); `set -e` sin `pipefail` dejó pasar un build fallido.
- **Pendiente:** desplegar d1406cc (escaneos en español); ronda del capataz de diseño a 10/10 con la regla nueva;
  `/access` y `/scanner` de la consola miran el primer evento activo (falta selector claro); Mapa del recinto tarda en
  cargar; capturas finales para Adam.

## 2026-12-14 00:04–00:13 UTC · Compra con los colores de cada evento y boletos sin beneficios ajenos (claude-code, nube)

- **Adam (00:04, captura de prueba-noche /boletos; 00:05):** «siguen teniendo colores e interfaz de Pumpkin, no tienen
  personalizado cada uno de los eventos… todos son naranjas». (00:06) que la IA deje también una interfaz de venta
  personalizada; los mapas 3D de asientos van en otro hilo.
- Causa: las pantallas de compra leían variables (`--pz-*`, `--ink/--paper/--accent`, `--bl-*`) cuyo valor por defecto
  es el tema naranja, y además traían naranjas y cafés escritos a mano.
- Arreglo: `apps/web/lib/auto-brand-css.ts` llena esas variables desde la marca del evento (mismos colores y contrastes
  de su portada) y `apps/web/app/layout.tsx` lo inyecta para la marca `auto`; los colores a mano de boletos, selector de
  boletos, pago, orden, carrito, cuenta, login, legal, encabezado y pie pasan a variables. Encabezado con el nombre del
  evento (`components/SiteBrand.tsx`) y menú propio (Inicio, Boletos, Ayuda).
- `/boletos`: cada boleto muestra solo sus beneficios (`perksForOffer` en `apps/web/lib/tenant-page.ts`; antes el
  primero presumía «Preferente:» y «VIP:»); con venta cerrada no hay «Total $0», el botón dice «Venta en línea muy
  pronto» y el aviso ya no promete taquilla. Ayuda y pago sin jerga («holds», «sandbox»).
- Probado en local con API simulada, tema claro y oscuro, 390 y 1366: capturas en `/mnt/project-files/pagina-ia/compra/`.
  tsc de web limpio. La Feria conserva su `/boletos`; su pantalla de pago pasa de café a su morado (revisar con capataz).
- Web: en main, falta desplegar. API: sin cambios. Android/iOS: no aplica.
- Pendiente: desplegar, capataz en las pantallas de compra de cada evento (regla nueva: tachar colores por defecto) y
  en la Feria.

## 2026-12-13 22:45–22:48 UTC · CentumPay listo para conectar (claude-code, nube)

- **Adam (22:45):** «acomoda todo el código para que todo quede con la documentación y solo conectemos API y todo
  cuando me desocupe». No puede abrir el portal de CentumPay ahora.
- Proveedor CentumPay completo y probado contra un servidor falso (`packages/payments/src/providers/centumpay.provider.ts`,
  código temporal RFC 6238 en `centumpay/totp.ts`): cobro por liga, regreso a la tienda del cliente, aviso de pago con
  firma y consulta a la API, devolución. Lo único por llenar es `packages/payments/src/centumpay/contract.ts` (puntos
  `CONFIRMAR`); con `confirmed: false` no se registra ni cobra. Guía: `docs/PASARELAS.md`.
- API con `rawBody` para validar avisos de pago byte por byte. Tienda: textos sin «Mercado Pago» fijo (checkout con el
  nombre de la pasarela de cada tienda, ayuda, términos, cartelera); la orden retoma la liga de CentumPay igual que MP.
- Pruebas: payments 33/33, pasarela 9/9, tsc de web limpio. Sin desplegar.
- Web: en main, falta desplegar. API: en main, falta desplegar. Android/iOS: no aplica.
- Pendiente: (ab) en Pendientes vivos.

## 2026-12-13 17:30–22:18 UTC · Página con IA de calibre, «Comprar boletos» por subdominio y pasarela por cliente y evento (claude-code, nube + PC de Adam)

- **Adam (16:41–19:07):** el esqueleto «se ve horriblemente simple», la página con IA «debe ser casi del calibre que
  las principales mitigando lo más posible gastos de IA», y seguir «hasta diez de diez».
  - a8a8145 (nube): esqueleto rico (lineup, galería, banda, marquesina, variantes, pares de letra, tope de largo en
    teléfono) y 208dd1b (ficha de prueba con 5 secciones). Después la PC de Adam tomó `apps/web/components/auto/*`,
    `packages/shared/src/storefront-page.ts` y `apps/api/src/modules/ai-studio/page/*`: rondas 69ddcbb … 6eb883e
    (generación con Haiku por la Puerta IA, ~US$0.008–0.011 por página; fotos generadas en la laptop).
  - Capataz nuevo: prueba-ia y prueba-noche 5.5 → 7.6 → 8.6/8.0 → 9.7; queda un tachón menor (fotos del cierre en
    teléfono, arreglado en 6eb883e, falta volver a pasarlo). Producción en ronda 7 (23b6aa1), respaldos ronda5/6/7.
  - Adam (17:55): subdominio de ejemplo hecho por la IA desde admin → `prueba-ia` publicado (y `prueba-noche`).
- **Adam (21:51):** «Comprar boletos» mandaba a lo mismo en las dos páginas; «cada evento… su propia vista de pagos,
  que no anden ocupando cosas compartidas»; el capataz debió verlo (interacciones entre páginas).
  - Causa: el servidor web llamaba a la API por el dominio fijo de la Feria y Traefik cambiaba el host; la API buscaba
    el evento dentro de la Feria. fd1b82b: `SERVER_API_BASE` con `API_INTERNAL_URL=http://ebt-api:4000/api/v1`
    (`deploy/experiencebt-platform.yml`). Despliegue y verificación de `/boletos` por subdominio: en la PC de Adam.
  - Diagnóstico en producción: `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` vacíos (no hay pasarela conectada, tampoco la de
    Pumpkin); quedaban URLs y `MP_STATEMENT` de «terror» en `/opt/experiencebt/.env` (limpieza con copia: PC de Adam).
- **Adam (21:52–21:54):** prueba de usuario final desde el panel (show de payasos, 30-08-2027, funciones 15:00 y
  16:00, indicaciones vagas, imágenes de internet), calificar, pulir en ciclos y al final borrar las pruebas y dejar
  solo Feria y Ficti. En curso en la PC de Adam (sesión de admin abierta en su Chrome).
- **Adam (22:04):** «no vamos a utilizar Mercado Pago, vamos a utilizar esta pasarela mía» (CentumPay,
  https://centumpay.centum.mx/), primero homologada en la Feria; «cada quien puede tener su propia pasarela de pagos y
  debemos poder llenar todo… desde el panel y de cada evento»; puede haber predeterminada u otro proveedor.
  - 21b76c8: `PaymentGatewayAccount` (migración `20261213230000_payment_gateway_accounts`, enum `CENTUMPAY`); llaves
    cifradas con AES-256-GCM y llave maestra `PAYMENT_CREDENTIALS_KEY` (solo en el `.env` del servidor); orden al
    cobrar: evento → organización → predeterminada de la plataforma solo si la organización la elige; sin pasarela la
    venta en línea queda cerrada. Regreso del comprador y aviso de pago por el dominio del propio cliente
    (`/api/v1/payments/webhooks/:proveedor/:cuenta`). `/payments/config` responde por tienda (`onlineSales`). En
    producción se apaga la pasarela global por variables (`PAYMENTS_LEGACY_ENV_GATEWAY=0`).
  - Panel: Ajustes → Pagos («Pasarela de pagos») y Ajustes del evento → «Pasarela»
    (`apps/admin/components/payments/GatewayPanel.tsx`). API: `apps/api/src/modules/payment/payment-gateway.*`.
  - CentumPay está en el catálogo (`packages/payments/src/gateway/catalog.ts`): guarda API KEY, API SECRET y API TOTP;
    todavía no cobra. Su API no tiene documentación pública: está detrás del inicio de sesión («Pagos a distancia →
    Documentación»).
  - Pruebas: payments 27/27 (caja fuerte incluida), `payment-gateway.service.spec.ts` 9/9, tsc de api (archivos de
    pagos), web y admin limpio. Sin desplegar todavía.
- **Seguridad:** la captura que Adam mandó al chat muestra la contraseña de CentumPay: hay que cambiarla. Las llaves de
  la API las captura Adam en el panel; nadie las copia a archivos del repo.
- Web: en main, falta desplegar. API: en main, falta desplegar (migración + llave maestra). Android/iOS: no aplica.
- Pendiente: ver (aa) y (ab) en Pendientes vivos.

## 2026-12-13 16:40–17:30 UTC (10:40–11:30 CDMX) · Página sin cartel desplegada y capataz con reglas de riqueza (claude-code, PC de Adam)

- **Despliegue de d84e7db** (cartel tipográfico de rayos, botón con color, sin segundo «Ver boletos»): shared 47/47 y
  tsc de web limpio; respaldo `experiencebt-{api,feria-web}:rollback-20261213-sincartel`; build y push en serie
  (web y luego api; la api trae los mismos 8 errores TS viejos de access.service, salida 0); `remote-recreate.sh api web`.
  Smoke 200 en feria `/`, `/boletos`, health y prueba-ia. Disco: 94 % → 90 % tras borrar
  `experiencebt-api:rollback-20261213-{promotor,importar}` y `experiencebt-feria-web:{405bd4a,rollback-20261213-storefront}`;
  después del despliegue queda en 93 %.
- Capturas de la vista previa a 1366 y 390: `C:\dev\datos\capataz\experiencebt-prueba-ia\capturas-sin-cartel\`.
- **Adam (16:41–16:42):** «se ve horriblemente simple… haz pruebas con otros de la Feria de Puebla versus el de la
  Feria actual para ver qué le faltaría» y «haz mucho más riguroso el capataz, eso merece un 3 de 10». El rediseño del
  esqueleto (`apps/web/components/auto`, ficha y prompt) lo lleva la sesión de la nube; aquí, el capataz.
- **Capataz** (fuera de git, `C:\dev\scripts\capataz`; respaldo previo en
  `C:\dev\archivo\capataz-respaldo-2026-12-13-antes-rigor`): `lib/riqueza.js` con 9 reglas `riqueza-*` (fotos reales,
  portada con foto, secciones con imagen, capas, ritmo, largo, forma repetida, cartelera/mapa/galería) que ponen un tope
  de 10 − 0.7 × puntos; `--referencia <url>` con la sección «Comparación con la referencia»; casilla a ojo
  `no-se-ve-simple`. README y guía `CAPATAZ-DISENO.md` §2n.
- **Calibración** (tope por pobreza, 1366 + 390): vista previa de prueba-ia 3.7, feriapuebla 8.3, artaproducciones.com
  9.7, nexara.com.mx 9.3. Con todas las pantallas y la Feria de referencia la vista previa saca **3/10**
  (`C:\dev\datos\capataz\experiencebt-prueba-ia\2026-12-13_1124\INFORME.md`): 0 fotos frente a 3, 5 secciones frente a 7,
  sin capas, portada sin foto; además `escaparate-incompleto` a 844. No se desplegó nada más.
- Pruebas del capataz: casos nuevos `prueba/riqueza-pobre.html` (3/10) y `riqueza-rica.html` (0 reglas de riqueza);
  la suite completa falla solo en `boton-tapado` de `defectos.html` (tipo erp, donde riqueza no corre: no viene de este
  cambio). Copia para la nube: `C:\dev\temporal\capataz-13-12.zip` (sin node_modules; `npm install` en la carpeta).
- Pendiente: el esqueleto nuevo (nube) hasta 10 con la Feria de referencia; la nota total de arta y nexara sale baja por
  reglas viejas (`texto-se-sale` de 4 px, `elementos-encimados`, CLS) que conviene revisar como falsos positivos.

## 2026-12-13 15:57–16:20 UTC (09:57–10:20 CDMX) · Cliente de prueba «Prueba IA» y primera página con IA (claude-code, PC de Adam)

- Adam eligió «Sí, cliente de prueba» (crear `prueba-ia`, armar la página con IA sin publicar, costo, capturas y capataz).
- Sin sesión de SUPER_ADMIN en ningún navegador (Chrome desconectado; el login es de Adam): el alta y el armado se
  corrieron con los mismos servicios de la api dentro de `ebt-api` (script temporal, ya borrado): `AdminService.createPlatformClient`
  (Prueba IA, slug `prueba-ia`, sin promotor ni cajeros), `DomainAutomationService.provision` (solo tienda, baja al
  terminar el evento) y `PageStudioService.startGenerate/startEdit`. El evento se creó por Prisma: «Festival de Prueba
  IA 2027», 15–16 may 2027, DRAFT, sede «Parque de Prueba (sede de ejemplo)», boletos «General (prueba)» $150 y
  «Familiar 4 personas (prueba)» $400. Sin cartel ni logo.
- https://prueba-ia.experiencebt.com.mx: DNS en Cloudflare y HTTPS en minutos; abre con la página básica (sin Feria
  ni Pumpkin).
- **Bug encontrado y arreglado:** el primer armado dio 400 de la Puerta IA, «compiled grammar is too large»: la unión
  (`anyOf`) de 7 tipos de sección rebasa el tope de structured outputs (con 4 tipos pasa, con 5 ya no; medido contra la
  Puerta). Ahora la sección es un solo objeto con todos los campos (los que su tipo no usa van vacíos) e imagen/ícono
  como texto; el validador ya lee por tipo, quita imágenes vacías y cambia íconos desconocidos por «star». Pruebas
  nuevas en `packages/shared/scripts/storefront-page.test.cjs` (sin uniones, < 7,000 caracteres, ficha plana = ficha
  normal). shared 45/45, ai-studio 68/68. api desplegada (respaldo `experiencebt-api:rollback-20261213-esquema`).
- Armado (Sonnet 5.5, sin investigación ni links): 24 s, **US$0.0554** (379 in, 3,010 out, 6,134 a caché), sin avisos;
  secciones highlights, tickets, arrive y final; 6 pendientes para el cliente (horarios, qué incluye cada boleto,
  cómo llegar, programa, fotos/cartel, políticas). Cambio por chat «hero más corto»: **US$0.0189** (leyó el prompt de
  caché). Borrador sin publicar (la ruta pública da `page: null`).
- Capataz de la vista previa (`--anchos todos`): **6.9/10**
  (`C:\dev\datos\capataz\experiencebt-prueba-ia\2026-12-13_1010\INFORME.md`). Defectos del renderer
  `apps/web/components/auto` (no desplegados): (1) BLOQUEO `texto-cortado`: marca sin logo en el menú, `nav > a.navBrand
  > span.navWord` con 23 px de texto en 20 px; (2) grave `escaparate-incompleto` y (3) menor `ilustracion-vacia`: sin
  cartel la portada pinta un bloque oscuro con un boleto (`header.hero > figure.heroArt`), falta un respaldo con
  ilustración/tipografía grande; (4) menor `mayusculas-largas` en el pie (`footer p.brand` «FESTIVAL DE PRUEBA IA
  2027»); (5) menor `titulo-con-viuda` en `h1.heroTitle` (falta `text-wrap: balance`). A ojo: con la marca de respaldo
  (#c0c0c0) los botones principales quedan grises y poco visibles; el botón secundario de la portada repite «Ver boletos».
- Pendiente: arreglar esos 5 defectos del renderer y volver a pasar el capataz; subir cartel de prueba; decidir si se
  borra el cliente `prueba-ia` (y su DNS) al terminar.

## 2026-12-13 12:15–12:55 UTC (06:15–06:55 CDMX) · Página de venta con IA desplegada (claude-code, PC de Adam)

- Encargo del proyecto (Adam aprobó desplegar la página de venta armada por IA: 89a2fc4, e28c8cc, a841b79).
- Construido desde un clon limpio de `main` en `C:\dev\temporal\ebt-main-1213` (HEAD d6ecdc0), porque el checkout
  `C:\dev\apps\EXPERIENCEBT-app` tiene 49 archivos sin commitear del 12-12 (admin/shell/web, de otro agente; sin tocar,
  sin `salvar`) y estaba atrás de origin.
- Pruebas: shared 43/43, jest ai-studio 68/68, `tsc --noEmit` web y admin en verde.
- Respaldo: `experiencebt-{api,feria-web,admin}:rollback-20261213-pagina` (imágenes de antes). Desplegado con
  `rebuild-and-push.ps1` (api; web con `-ApiPublicBase https://feriapuebla…`; manager con `https://admin…`) →
  `remote-recreate.sh api web manager` (dry-run antes). El admin incluye también los commits del hilo de pulido del
  panel ya en main (a338322, 888fba3, d3b2522, a36e763).
- Verificado: feria `/`, `/boletos`, health y admin `/login` 200; la feria sigue con su portada propia;
  `GET /api/v1/tenant/storefront-page?slug=feriapuebla` → JSON (`page: null`); log de api sin errores; el contenedor
  api tiene `ANTHROPIC_BASE_URL`, `ANTHROPIC_API_KEY` y `AI_MODEL` (= claude-sonnet-5-5, no Opus: más barato).
- Prueba real con IA: **no se hizo**. En producción solo hay dos organizaciones: `feriapuebla` y `demo` (FICTI con
  datos reales, archivada); ninguna es de prueba y no se creó nada público. Falta un cliente de prueba.
- Capataz feria (`--anchos todos`): 9.4/10 (`C:\dev\datos\capataz\experiencebt-feria\2026-12-13_0643\INFORME.md`).
  No es por el despliegue: son dos reglas nuevas del capataz. (1) `enlace-partido` grave: el logo del menú apila
  «2027» bajo «Feria de Puebla» con palabras de colores en spans, y la regla lo lee como dos columnas; quité el flex
  (FeriaHome.module.scss, se ve idéntico) pero sigue marcándolo. (2) `pagina-larga` menor: 10.9 pantallas en teléfono
  (máximo 8). El pie nuevo («Compra» y «Legal» lado a lado) se ve bien. Web redesplegada con ese ajuste de CSS.
- Disco del servidor 93 % (5.6 GB libres) tras cargar imágenes; `docker image prune -f` hecho.
- Pendiente: decidir con Adam logo del menú (excepción o cambiar el lockup) y recorte de la página en teléfono;
  cliente de prueba para la primera página con IA y su capataz con `?preview`; liberar disco del servidor.

## 2026-12-13 09:50 UTC (03:50 CDMX) · Página de venta del subdominio armada por IA, construida (claude-code, hilo «Diseñar generación de tiendas con IA»)

- Adam: «perfeccionarlo de forma que queden de la forma más profesional posible y optimiza que no gasten tantos tokens,
  pero… que eso no afecte la calidad… ve cómo le hicimos para llegar a 10 de 10 con la página pública… contempla todos
  esos parámetros para que la IA los interprete… y todo dado de alta con el subdominio que sea de alta desde el sistema».
- Hecho:
  - `packages/shared/src/storefront-page.ts`: ficha de la página (tipos, esquema para la IA, validador con las reglas
    del capataz §2k/§2h/§2j/§4 y límites de la Feria 10/10, colores de la marca con contraste ≥ 4.5). 18 pruebas.
  - API `ai-studio/page/`: armar (Opus, esfuerzo alto, prompt en caché, links leídos en el servidor, búsqueda opcional
    con tope), una sola corrección barata si hace falta, cambios por chat, publicar/quitar, versiones (10) con su costo
    en US$, fotos (8). Guarda en `Organization.settings.storefrontPage` (sin migración). Ruta pública
    `GET tenant/storefront-page?slug=&preview=`.
  - Web `components/auto/AutoHome`: cualquier subdominio sin portada propia dibuja la ficha; sin ficha, página básica
    (portada, boletos con precio real, cómo llegar). Feria, Terror y Pumpkin siguen con la suya.
  - Admin: panel «Página de venta» en la ficha del cliente; el alta termina con «Armar su página de venta».
  - Capataz local (copia en el contenedor, API simulada): 10/10 automático en las 11 pantallas con 4 variantes (tipo
    Feria, noche elegante, moderna sin logo, básica) y revisión a ojo. Pie de página: en el teléfono «Compra» y
    «Legal» lado a lado (afecta también a la Feria; volver a pasar su capataz al desplegar).
- Commits a `main`: 89a2fc4 (ficha + estudio IA), e28c8cc (tienda + panel). Sin desplegar.
- Pendientes: desplegar api + web + admin (`rebuild-and-push.ps1`); primera corrida real con la Puerta IA y capataz en
  producción; subir el tope de la Puerta IA; ver el panel del admin a ojo con sesión.

## 2026-12-13 09:20 UTC (03:20 CDMX) · Importar datos de un evento con la IA, sin código (claude-code, hilo FICTI)

- Adam: «la integración de inteligencia artificial tiene que recibir también los datos para nada se lleve con
  código… que todo ya se customice desde el mismo sistema de datos… por medio del API de Claude». También: «ya debería
  mostrar todos los datos con anterioridad, no como si fuera el evento hoy».
- Hecho:
  - API `apps/api/src/modules/data-import/`: lee Excel (.xlsx sin dependencias), CSV/TSV, JSON y respaldos SQL
    (.sql/.sql.gz, también pg_dumpall con varias bases). La IA del servidor (Puerta IA, `AI_MODEL`, salida con esquema)
    propone qué hoja es registros, cuál es accesos y cuál se ignora, y qué columna va a qué dato; sin IA, por nombre de
    columna. La carga es una transacción: categorías → ofertas, órdenes con `posOps.registro`, gafetes/boletos,
    escaneos con zona, asistencia (primera entrada), fechas del evento y `metadata.importado`. Solo eventos vacíos y
    solo SUPER_ADMIN. Rutas `admin/platform/clients/:orgId/imports` (crear, subir binario, analizar, plan, cargar).
  - Admin: «Importar datos» en la ficha del cliente → `clients/[orgId]/importar`: elegir evento, subir, ver lo que
    entendió la IA (resumen, registros, asistencia, escaneos, categorías, avisos, primeras filas), corregir y cargar.
  - Barra superior: «Evento terminado» en vez de «En línea» y sin tiempo real cuando el evento del promotor ya pasó
    (`lib/event-window.ts`). El hilo «Pulir admin y panel del promotor» rehízo Resumen, Ventas, Reportes y Aforo con la
    ventana del evento (ebc169f, 8c13aff).
- Commits: 4259370, 335c5b6, (admin) «Importar datos en la ficha del cliente», ce8c9d6, la del nombre de hoja, a167323.
- Verificado: 10 pruebas (lectores, fechas, plan y una carga real contra Postgres desechable). Prueba en seco con el
  respaldo original de FICTI (`C:\Respaldos\EVENTO-ELISA-final-2026-11-14\eventos_demo_db-pg_dumpall.sql.gz`) y la IA
  real: 10,192 registros (5,192 empresarios, 5,000 estudiantes), 5,303 asistieron, 11,046 escaneos, 15-17 oct; igual que
  la carga a mano. ~13k tokens de entrada por análisis.
- Desplegado: API (imagen 08:57 UTC; respaldo `experiencebt-api:rollback-20261213-importar`). El admin lo sube el hilo de
  pulido desde main tras su capataz (ya incluye estos commits).
- Web/API: hecho (admin pendiente de su despliegue). Android/iOS: no aplica (solo plataforma).
- Pendiente: (r) resumir también tablas de impresiones y altas en sitio (hoy la IA las ignora); marca automática del
  cliente desde su sitio anterior al importar (hoy está en el estudio de marca aparte).
## 2026-12-13 09:20 UTC (03:20 CDMX) · App pública: ícono 3D propuesto y marca ExperienceBT en Inicio (claude-code, hilo de la app)

**Adam (relevado 08:22):** «Te falta todo de experience en ambas apps móviles. Básate mucho en los logos que tienen
Black Ticket, Nexara y Arta… logos 3D… hazlo muy bonito… el icono. Y continúa con las apps hasta que pasen 10 de 10».

- **Ícono 3D** (Blender local, sin créditos), fuera del repo en `C:\dev\datos\proyectos-claude\experiencebt\icono-3d\`
  (LEEME.md con la receta): el boleto oficial con la E, de frente, en plata pulida con bisel redondeado; E y puntos en
  negro en relieve. Silueta contra el logo plano: IoU 0.996, ancho/alto iguales ±2 px. Variantes `claro/` (recomendada)
  y `oscuro/`, cada una con iOS 1024 y Android adaptativo + monocromo. **Enseñado a Adam; espera su elección. No está
  instalado.** Para instalar: `python -I trabajo/instalar.py <claro|oscuro> <repo>/apps/mobile-public`.
- **Marca en la app** (650c801): encabezado «ExperienceBT · Boletos oficiales» con el boleto 3D arriba del Inicio en
  Android e iOS (quité la pastilla de marca dentro de la portada); `ebt_marca` ahora es el render 3D a 384 px.
- **Capataz iOS** (889d5e7): en iPhone SE la fecha y el título quedaban sobre la rueda clara (degradado más alto en
  teléfonos bajos); pastillas sin partirse («Teatro incluido» si no cabe); pie del boleto en una línea.
- CI 49088632681 y 49089931609 en verde (Android pruebas + APK, iOS simulador). Capturas en
  `C:\dev\datos\capataz\experiencebt-app-publica\ios-r3\`. Android no compiló en local por falta de RAM (otras
  sesiones con emuladores); lo compila CI.
- Nada se desplegó (las apps no van al servidor).

## 2026-12-13 08:55 UTC (02:55 CDMX) · Propuesta: página de venta del evento armada por IA, con costo (claude-code, hilo «Diseñar generación de tiendas con IA»)

- Adam: «que cuando crees un evento… darle las indicaciones o el arte del evento… que literalmente la IA con la API
  arme toda la página del subdominio de la venta de boletos… y dime qué costo tendría de API en dólares».
- Entregado: Claude Doc «Página de venta del evento armada por IA» (https://claude.ai/artifact/A9ahw3fgUbEqRADMi3mrhq).
- Propuesta: la IA no escribe código; llena una ficha JSON validada (structured outputs) que la web dibuja con un
  catálogo de secciones sacado de `FeriaHome.tsx`. Precios y fechas siempre de la base. Pasos: investigar (Opus 5.5 +
  búsqueda web, con fuentes) → armar ficha viendo el arte → revisión visual con capturas → vista previa, cambios por
  chat con versiones y publicar sin desplegar. Fotos faltantes: ComfyUI local o nube (~US$0.04 c/u).
- Costo (precios oficiales 13-12: Opus 5.5 US$4/US$20 por millón, búsqueda web US$10 por 1,000): ≈ US$1.85 la
  primera versión (US$1.50–3 con margen), US$0.10–0.25 por cambio; 20 eventos + 50 cambios ≈ US$70/mes. El tope de la
  Puerta IA para `experiencebt` es US$10/mes: hay que subirlo si se construye.
- Nada se programó ni desplegó.
- Pendiente: decisiones de Adam (ver punto (aa) de Pendientes vivos).

## 2026-12-13 08:30 UTC (02:30 CDMX) · Panel del promotor arreglado y promotor de solo lectura; botón «Sacar de internet» (claude-code, hilo FICTI)

- Adam: «me sale asi… abrelo ve todos los fallos y corrigelos porfa»; «El promotor no debería poder crear eventos,
  debe de solamente ver el tema del evento que ya se le creó… Nosotros se lo creamos… configúralas bien»; «sigue mal»
  (Aforo sin cargar, título casi invisible, «Reconectando»). Antes: «cuando acabe el evento puedas manualmente dar de
  baja el subdominio pero que el admin principal conserve los datos solo la pagina de boletaje salga de internet».
- Causas y arreglos:
  - Métricas daban 500: `metrics.module.ts` y `analytics.module.ts` no importaban `AuthModule` (EventScopeGuard). 9e65e24.
  - «Reconectando»: el SSE del panel en vivo perdía el tenant (RxJS fuera del AsyncLocalStorage); se captura y se
    vuelve a correr con `tenant.run`. 98ae448.
  - Promotor de solo lectura: PROMOTER = analytics:read, data:export, event:read, order:read, payment:read; RolesGuard
    le niega todo POST/PUT/PATCH/DELETE salvo rutas `@PromoterMayPost()` (liquidación y vistas previas). 23d5e6b.
    `GET admin/venues` pide `event:read` (alta sigue con venue:manage). 01dbe7f. Ningún promotor tiene AccessRole extra.
  - Admin: «Nuevo/Crear evento» solo con `event:write`; Aforo en claro (era tema oscuro: título blanco sobre blanco y
    tarjetas negras); Ventas repetía `metrics/orders` sin fin (hora exacta en la llave; ahora redondeada al minuto).
    71d8bfb, eee3d2c.
  - «Sacar de internet» / «Volver a publicar» en el detalle del cliente (plataforma): `PUT
    admin/platform/clients/:orgId/storefront`, `GET tenant/storefront-status`, el middleware de la web responde 410.
    970e7c8, f2ef64b. FICTI sigue publicado (no se apagó).
- Desplegado: API y admin (imágenes 08:13 y 08:19 UTC). Respaldos: `experiencebt-{api,admin}:rollback-20261213-promotor`
  y `-metricas` (2 por parte, viejos borrados). Docker local se cayó a media construcción: se levantó con
  `C:\dev\scripts\mantenimiento\docker-destrabar.ps1` desde una terminal real.
- Verificado en el Chrome de Adam con el promotor de FICTI: Resumen, Eventos (solo FICTI, sin «Crear evento»), Ventas,
  Reportes y Aforo cargan, sin 500 ni «Reconectando»; `POST admin/venues` → 403. El promotor de la Feria ve solo la Feria.
- Capataz: no corrido (no pasa del login); revisión a ojo en capturas.
- Web: hecho. API: hecho. Android/iOS: no aplica (la app pública no tiene panel de promotor).
- Pendiente: probar de punta a punta «Sacar de internet» (offline → 410 → publicar) en un cliente que Adam elija;
  ¿dominio `ficti.experiencebt.com.mx`? (espera respuesta de Adam).

## 2026-12-13 14:40 UTC (08:40 CDMX) · App pública: ícono oscuro instalado y capataz con la matriz completa (claude-code, hilo de la app)

- Adam: «el icono de fondo negro me gusto mas» y «continúa con las apps hasta que pasen 10 de 10… capataz super riguroso».
- Ícono 3D de fondo oscuro instalado en Android (adaptativo, monocromo, arranque) e iOS (d6ecdc0). Receta y fuentes en
  `C:\dev\datos\proyectos-claude\experiencebt\icono-3d\` (LEEME.md).
- CI con capturas de Android en emulador (`android/capturas-ci.sh`) e iOS en simulador, con la matriz del capataz §2g-bis:
  teléfono normal y chico, claro y oscuro, letra 1.3 y 2.0, tableta, horizontal, sin señal y sin boletos. Extras de
  lanzamiento solo en DEMO/DEBUG (`pestana`, `boleto`, `apariencia`, `vacio`, `sinRed`). Android va en vertical en
  teléfonos (como Ticketmaster/AXS).
- Arreglos de las rondas: portada compacta en teléfonos chicos (e47ece8), pie del boleto y botón de recordatorio en
  360 dp (270ee99, d8acabf), letra grande: barra de pestañas, portada y pase con tope como en iOS y nada partido
  (aacf7a8, 5326f16), aviso «Sin conexión» claro (aacf7a8, dd1c28d), tableta Android con ancho de lectura (dd1c28d).
- Verificado: corridas de CI en verde (49119584165 y la de dd1c28d); revisión a ojo de toda la matriz.
  Capturas en `C:\dev\datos\capataz\experiencebt-app-publica\r4\`. El capataz automático solo audita web; las
  apps se califican a ojo con el canon `movil` (guía §6).
- Pendiente: ver (z). Nada se desplegó (las apps no van al servidor).

## 2026-12-13 08:10 UTC (02:10 CDMX) · App pública: rediseño con el canon de NEXARA y ARTA (claude-code, hilo de la app)

- Adam: «mejora las apps aun no me encantan» y «basate en las apps de nexara y arta que son de mucha calidad».
- Hecho en las dos apps (`apps/mobile-public/`): color por sección (Inicio rosa, Comprar ámbar, Mis boletos
  turquesa, Info lavanda) en la barra inferior, la raya del título y los acentos; títulos grandes con raya; portada a
  pantalla con la foto de la feria, título en cromo y cuenta regresiva en vidrio; Mis boletos con pases tipo Wallet
  (foto, título en cromo, filo de cromo animado que se queda quieto con movimiento reducido); boleto abierto con fondo
  de la foto desenfocada y el pase completo (foto, QR, perforación, número de orden). iOS: barra flotante propia.
- Commits: 0b1a85a, cecba8c, 782d4c0 (portada de iOS se desbordaba: foto en overlay), b8c3e4a, 2410b72 (SE compacta).
- Verificado: Android compila y pasa pruebas en local y en CI; iOS compila en CI (corrida 49083712585). Capturas en
  `C:\dev\datos\capataz\experiencebt-app-publica\ios-r2\`.
- Pendiente: ver (z). Nada se desplegó (las apps no van al servidor).

## 2026-12-13 07:40 UTC (01:40 CDMX) · Respaldos del servidor a 2 por parte (claude-code, sesión de la PC)

**Adam (07:34 UTC):** «Guarda máximo 2 respaldos por parte y borra los viejos. Esto para que no andemos mezclando eventos».
Quedan en `/opt/experiencebt/backups` los 2 más recientes de base, `.env` y yml. Se retiraron 12 archivos (7 dumps de la
base del 07-12 al 12-12, 3 `.env`, 2 yml), copiados antes a la PC con md5 verificado: `C:\dev\datos\respaldos-experiencebt\retirados-20261213\`
y `.env` en `C:\dev\secrets\experiencebt\respaldos-env-retirados-20261213\`. Imágenes: ≤2 respaldos por parte, sin
colgantes; nada borrado. Anotado en RELEVO: `git pull` antes de desplegar (nombres `experiencebt-*`, 53ba9e2) y no recrear
`ebt-worker` sin construir su imagen.

---

## 2026-12-13 05:50 UTC (23:50 CDMX) · FICTI recuperado: 10,192 registros cargados, marca FICTI y resumen de registro (claude-code, hilo FICTI)

- **Pedido de Adam (05:00 UTC):** «no tenemos los datos de ficti… cárgala al de Ficti para que veamos cómo se ve en vivo»;
  a las 05:07: «sí cárgalos y asegúrate que la IA de la plataforma customice… los colores que llevaba el sitio… para el
  panel del promotor y para la operación que muestra nuestro admin».
- **Origen de los datos:** nunca estuvieron en `ebt-db`; salen del respaldo final del sistema viejo
  `C:\Respaldos\EVENTO-ELISA-final-2026-11-14\eventos_demo_db-pg_dumpall.sql.gz` (bd_demo).
- **Carga en producción** (evento `cmtnkcckq0005lju8pypy87gk`, org `demo`): respaldo previo
  `/opt/experiencebt/backups/ebt-db-20261213-preficti.dump`. 10,192 órdenes $0 + gafetes (código = folio impreso
  `EMPRESARIO-n` / `ALUMNO-n`), 5,303 entraron (USED, `checkedInAt` = primera entrada), 4,889 no; 11,046 `TicketScan`
  con dirección, zona (acreditación/VIP), operador y tiempos; 745 altas en sitio como canal TAQUILLA; datos de cada
  persona (empresa, cargo, sector, escuela, carrera, intereses, impresiones) en `Order.posOps.registro`. Ofertas
  Empresarios (5,192) y Estudiantes (5,000); fechas 15-17 oct 2026; aforo de zonas 2,500 / 180; `metadata.kind=registro`;
  recinto «FICTI · Puebla». Todo lo cargado lleva ids con prefijo `fx` (para quitarlo: borrar `Order`/`Ticket`/
  `TicketScan` con id `fx%` y la oferta `fxofferestudiantes2026`). Scripts: scratchpad de la sesión (`ficti/build_sql.py`,
  `ficti/load.sql`), ensayo con ROLLBACK antes de la carga real.
- **Marca:** la IA de la plataforma (`POST /ai-studio/branding/analyze`) con el logo FICTI y la paleta del sitio de
  registro propuso primario `#0c2228`, secundario `#ff0a8c`, acento `#00bfff`, modo claro. Aplicado en `TenantTheme` y
  `Organization`: logo a color (`logo-d9048adcf20d52c9.png`), marca cuadrada de eslabones (`logo-e47c9c0995afed61.png`,
  también favicon), portada (`cover-6cd09b9c1c6b8021.jpg`, también imagen del evento). **Reemplaza** el logo del Gobierno
  del Estado que se puso el 12-12 (`logo-a96c9272b67a3a08.png`, sigue en el volumen para regresarlo).
- **Código** (`1ea4753` y siguiente): resumen de evento de registro en el admin y el panel del promotor (registrados,
  entraron, no asistieron, gafetes impresos, altas en sitio, asistencia por tipo y por día en personas, empresas,
  escuelas, carreras, áreas y productos de interés, reporte CSV). `accessByDay` ahora agrupa en hora de México
  (antes los escaneos de la tarde caían en el día siguiente) y trae `people`. Pruebas: admin-event-report 5/5; tipos de
  admin limpios.
- **Despliegue:** api y manager (`rebuild-and-push.ps1 -Preset api|manager`, `remote-recreate.sh api manager`);
  rollback `pumpkin-{api,admin}:rollback-20261213-ficti`. Verificado en admin.experiencebt.com.mx con la sesión de Adam:
  reporte 200 con los números de arriba y la portada FICTI.
- **Desarchivado (06:00 UTC):** Adam: «aquí no aparece que ya hubo un evento pasado» (tarjeta de Clientes en 0). Se
  quitó `metadata.archivedAt` del evento (estaba archivado desde el 12-12 por ser demo vacío); ahora sale «1 pasado».
  Sigue COMPLETED, no se vende. El dominio que muestra la tarjeta, `demo.experiencebt.com.mx`, no existe en el DNS
  (se borró el 14-11); falta que Adam decida si pasa a `ficti.experiencebt.com.mx`.
- **Pendiente:** ver el panel con la cuenta del promotor de FICTI (no hay sesión mía; colores simulados en el admin se
  ven bien). Capataz no corre detrás del login. El detalle de cada orden aún no muestra los datos de `posOps.registro`.

## 2026-12-13 04:40 UTC (22:40 CDMX) · Ícono oficial de ExperienceBT en todos los hosts y sello en tiendas y paneles (claude-code, sesión de la PC)

**Adam:** «es mi logo oficial ese» (03:57, el boleto plateado con la E) y (04:02) «estaría bien que cada una de las
interfaces customizadas… tuvieran el tecnología desarrollada por Experience BT… y que el favicon de todos los
subdominios sea el mismo que el de Experience».

**Producción:**
- **web 405bd4a** (dfc7cee + mi arreglo): `favicon.ico?v=boleto` e íconos `brand/ebt-*` en todas las tiendas; sello
  «Tecnología desarrollada por ExperienceBT» en el pie. El capataz local dio 9.5 por contraste del sello (opacidad 0.8
  → 4.28:1); quité la opacidad (405bd4a). Contra producción: **portada 10/10 y ficha + /boletos 10/10**
  (`C:\dev\datos\capataz\experiencebt-feria-*-prod\2026-12-12_223*`). Revisado a ojo el pie a 390 y 1536. El
  favicon servido es el `ebt.ico` (md5 93a44395).
- **manager e2dddd4:** el admin entrega `ebt.ico` con cualquier Host (probado con admin, feriapuebla y panel.feriapuebla
  directo al contenedor), links `?v=ebt`; `/login` y `/dashboard` 200. El sello del menú en paneles con marca de
  cliente no se vio por dentro (requiere sesión).
- Trampa: otro agente subía el corporativo con el mismo `%TEMP%\ebt-images.tar` de `push-images-to-hetzner.ps1` y mi
  subida falló; subí con `docker save` a un tar propio + `scp` + `docker load`. **El script debería usar un nombre de
  archivo único** (pendiente, no tocado).

---

## 2026-12-13 03:50 UTC (21:50 CDMX) · Favicon con URL nueva en admin y taquilla (claude-code, sesión de la PC)

**Adam (03:32):** «no haz cambiado el favicon». El servidor ya daba el boleto cromado (md5 93a44395); Chrome guardaba
el viejo por URL. Desplegué **manager y taquilla desde main f5ea4ba** (`/favicon.ico?v=boleto`, `/icon-*.png?v=boleto`,
también en el manifest del admin); imágenes `:f5ea4ba`, los dos sanos. Verificado: el HTML de `/login` de admin y
taquilla trae los links `?v=boleto` y esas URL dan 200 con el ícono nuevo; `/events` y `/accounting` 200.

---

## 2026-12-13 03:00 UTC (21:00 CDMX) · Admin nuevo y su API en producción (claude-code, sesión de la PC)

**Qué decidió Adam:** tarjeta «¿Subo a producción el admin nuevo con sus cambios del API?» → «Sí, despliega» (02:38 UTC).

**Desplegado desde main c3a018f** (incluye 50b5710 api y 4e9da23/2f00054/e0258c0/8896ddc admin): imágenes
`pumpkin-api:c3a018f` y `pumpkin-admin:c3a018f` (también `:latest`), `remote-recreate.sh api` y `manager`; los dos sanos.
Antes: jest de admin 14/14; el diff del API sin migración, `/admin/platform/ledger` solo SUPER_ADMIN y el reporte del
evento con `assertOrganization`. tsc local da errores por paquetes resueltos contra el árbol sucio del repo principal
(los mismos 8 del API ya estaban en 938d956); la compilación en Docker pasó.

**Verificado sin sesión:** `/events`, `/clients/<feria>`, `/events/<feria>`, `/accounting` y `/login` → 200; 0 chunks
de `/_next` rotos; `/admin/events`, `/admin/events/<feria>/report` y `/admin/platform/ledger` → 401 (existen); sin 5xx
en el registro de la api. **No visto por dentro**: requiere la sesión de Adam. Capataz del admin con sesión pendiente.

---

## 2026-12-13 01:55 UTC (19:55 CDMX) · Portada de la Feria a 10/10, arreglo del inicio del admin y logo nuevo en producción (claude-code, sesión de la PC)

**Qué decidió Adam:** tarjeta «¿Rehago la portada de la feria con fotos e íconos?» → «Sí, rehacerla» (00:22);
«aqui aun aparece el logo anterior» (00:23) y «y algo salio mal me aparece» (00:23, captura del inicio del admin) →
subí admin/taquilla y la api; «Recuerda que tienes libre albedrío de diseños, imágenes, todo… mantener un poquito la
paleta de colores» (01:04).

**Producción:**
- **api 938d956** (`resolveOrganizationOrAll`: el inicio, el tablero y el reporte de ventas suman todos los clientes
  para el superadmin; solo lecturas). Admin jest 8/8; `ebt-api` sano, sin errores en el registro; sin sesión → 401.
  No se vio el inicio por dentro (requiere la sesión de Adam).
- **manager y taquilla 8708746** (favicon e íconos del boleto cromado): `/favicon.ico` de admin y taquilla es byte a
  byte el `ebt.ico` del repo, igual que `icon-192/512`; `sw.js` en `ebt-admin-shell-v5`. Chrome guarda el ícono de
  la pestaña aparte: hay que cerrar y abrir la pestaña. Adam (01:13) dice que el de la pestaña «aún no es el logo
  oficial»: si el oficial es otro, hay que cambiar el archivo, no el servidor.
- **web df600b7 + 6e485b4: portada de la feria rehecha.** Teatro del Pueblo, Palenque y Cómo llegar con foto, título
  y tres datos con ícono (52 px); las 18 tarjetas «Por anunciar» ahora son un calendario de noches (pastillas
  «JUE 22» que llevan a /boletos); el recuento 2026 pasó al Teatro del Pueblo; Cómo llegar con ícono por dato y
  preguntas que ya no se estiran; aviso con escudo; el hero acostado (844×390) pone la rueda al lado y deja título y
  botones en la primera pantalla; la rueda es un `figure` con trazos más gruesos; ritmo de 72 px en teléfono.
  Fotos **generadas en la PC** (ComfyUI + Z-Image, semillas teatro 11, palenque 77, llegar 37), sin logos ni
  carteles; `apps/web/public/feria/CREDITOS.txt` dice que son ilustrativas y que se cambian por las oficiales.
- **Capataz portada (landing):** 1.8 → 8.6 → 9.7 → 10/10 local; contra producción 9.5 (foto que se fundía a 3440)
  → filo claro → **10/10 en producción** (`C:\dev\datos\capataz\experiencebt-feria-portada-prod\2026-12-12_1939`).
  A ojo revisado a 390, 844 acostado, 1366 y 2560. Capturas para Adam: `C:\dev\temporal\portada-capturas\`.
  La compra no se tocó: ficha y /boletos 200.

**Otros:** sección «2k. Criterio visual de Adam» pegada en `C:\dev\scripts\ai-os\CAPATAZ-DISENO.md` (no es repo).
Referencias de ARTA para el admin en `.ai/referencias/arta/` (f2035a1; primera pantalla del entorno local de ARTA,
producción pide sesión). Ojo regla 9: 938d956 y otros llevan autor «Claude»; no se reescribió historia.

---

## 2026-12-13 01:50 UTC (19:50 CDMX) · Admin reestructurado: cliente → eventos → evento (claude-code, hilo de alta de promotores)

**Qué pidió Adam (01:13–01:19):** quitar Subdominios, Marcas, Dominios, Órdenes, Liquidaciones, Reportes, Pagos,
Organización activa y Auditoría; clientes con su ficha y sus eventos con arte como Arta; dentro del evento ventas
(taquilla, web), aforo y mapa o admisión general, entradas y salidas por día, órdenes, liquidación y reporte; el
promotor ve sus totales sin nuestro margen y nosotros margen vs cargo por servicio vs boleto; contabilidad
profesional; «muy visual, rápido, fácil», promotor con no más de 5 módulos; arreglar «no pudimos cargar los eventos».

**API (50b5710):** `/admin/events` y `/admin/orders` ya no piden `organizationId` al superadmin (esa era la causa del
error en producción), con arte y cliente en la lista. `/events/manage/:id/hub` deja entrar al superadmin a cualquier
evento. Nuevos `GET /admin/events/:id/report` (ventas por canal, zona y día, aforo, entradas/salidas por día, dinero;
vista interna con cargo por servicio, comisión y margen, vista del promotor sin ellos) y `GET /admin/platform/ledger`
(SUPER_ADMIN: cobrado, margen, saldo por liquidar por cliente, movimientos). Pruebas: admin 14/14; tsc sin errores nuevos.

**Admin (4e9da23, 2f00054, e0258c0):** menú de plataforma Inicio, Clientes, Eventos, Contabilidad. Promotor: Resumen,
Eventos, Ventas, Reportes, Aforo (Puerta solo para personal de acceso). Clientes en tarjetas con arte y ficha
`/clients/[orgId]` (eventos actuales y pasados, colores editables, dónde vende). Eventos como cartelera de carteles con
«+ Crear evento» (referencia: capturas de Arta en `.ai/referencias/arta/`). Evento con portada de su arte y pestañas
Resumen, Órdenes, Accesos, Página de venta, Configuración; el menú lateral ya no cambia al entrar al evento. Contabilidad
en `/accounting`. Botón principal en plata cromada (gancho `--bl-button-primary-*` en `@boletera/ui`).

**Capturas para Adam (sin desplegar):** `/mnt/project-files/admin-reestructura/` (01–09), con datos de ejemplo.

**Pendiente:** visto bueno de Adam a las capturas; luego desplegar api y manager desde main (los hace el hilo de la
minuta desde la PC). FICTI: no hay captura de su panel de estadísticas (falta sesión del admin en producción).

---

## 2026-12-12 23:50 UTC (17:50 CDMX) · Fila virtual probada, ficha de la Feria a 10/10, API y admin desplegados, FICTI con logo (claude-code, sesión de la PC)

**Qué decidió Adam (sus palabras):** «SI ARCHIVALA Y CONTINUA CON TODO LO DEMAS DE DESARROLLO» (21:34); «Sí, pero primero
despliega, ¿va?» (22:56, despliegue del admin nuevo); «Ya se ve bien, pero mejorarlo muchísimo más. Y revisa cómo va la
página pública» (23:15).

**Fila virtual (2f2e634):** pruebas 67 ok + 9/9 con Redis; carga local con 500 personas sin errores (alta p95 654 ms),
ritmo exacto de 1 turno por segundo; apartar sin pase → 403 (dbee743 le agrega `code`). Sala de espera revisada a 390 y
1536 (9496ea1). **Sigue apagada en todos los eventos**: encenderla es decisión de Adam.

**API en producción (74cbd22, con 97b4c06 y dbee743; luego 603ee48):** la ficha pública del evento ya no expone datos
privados del organizador (correo, RFC, banco, Stripe, comisión, KYC, settings): solo id, name, slug, logoUrl, bannerUrl,
verified. `/admin/terminals` sin sesión → 401 (antes 500). `queueEnabled: false`.

**«Casa del Terror» en la ficha:** venía del código, no de la base: `docker/web.Dockerfile` tenía
`NEXT_PUBLIC_EVENT_SLUG=terror` por omisión → ahora `feriapuebla`. Quitados «PUMPKIN ZONE» y el póster dibujado
(EventPosterArt/EventDiscoveryPanel usan el nombre y el banner de la organización).

**Ficha de la Feria (`/events/feria-puebla-2027`) y `/boletos` — capataz:** 1.6 → 6.9 → 9 → 9.5 → 10/10 automático
(ronda 9, las 11 pantallas, informe `C:\dev\datos\capataz\experiencebt-feria-tienda\2026-12-12_1748\INFORME.md`).
Arreglos (2882328, 74cbd22, 2349db7, 9ccef5f): hueco de `/boletos` en teléfono (150 → 64 px), texto claro sobre la foto
del encabezado (antes oscuro sobre oscuro), migas blancas, encabezado y «Entrar» legibles sobre la foto, menú del
celular como hoja sólida, objetivos de 44 px, letra mínima 12 px y cuerpo 16 px, confianza en una columna en teléfono,
barra de compra en una sola fila (~72 px) sin tapar el pie, una sola acción primaria, opción elegida como pastilla con
tinte, «Cómo llegar» subrayado, sin pedir el mapa 3D cuando el evento es entrada general (antes 400 en cada visita).
A ojo: encabezado, menú abierto, compra y políticas revisados a 390 y 1366. La captura larga de `/boletos` a 390 sigue
mostrando un vacío: medido en navegador real el hueco es de 64 px (artefacto de la captura).
**Portada `/` como landing: 7/10, igual que la portada en producción** (mismos tachones: secciones Teatro del Pueblo,
Palenque y Cómo llegar con 93–280 palabras sin nada visual, rueda de la fortuna casi vacía, primera pantalla sin botón a
844×390). No lo empeoró este despliegue; es trabajo de contenido aparte.

**Admin nuevo en producción:** manager desde 603ee48 y luego 38ad942 (incluye b89c711): letra M PLUS Rounded 1c también
en el login, botones en píldora, foto de perfil del evento. `/login` sin errores de `/_next` a 390 y 1536. El
`/dashboard` no se vio por dentro (requiere la sesión de Adam).

**FICTI / Tech Capital (org `cmtnkbvst0000ljt8stiwxmg1`):** respaldo
`/opt/experiencebt/backups/db-20261212-2327-pre-logo-ficti.sql.gz`; logo oficial del Gobierno del Estado bajado de
puebla.gob.mx (`Escudo_footer_2025.svg`, bloque escudo + «Gobierno del Estado 2024-2030», sin el lema), sobre azul
marino 1024×1024 → `/opt/experiencebt/tenant-assets/cmtnkbvst0000ljt8stiwxmg1/logo-a96c9272b67a3a08.png` (dueño 1001);
`Organization.logoUrl` y `TenantTheme.logoUrl` apuntan ahí. Copia local `C:\dev\temporal\ficti-logo\ficti-puebla-logo.png`.
Revisión de solo lectura: un evento (`demo-acreditacion`, COMPLETED, archivado), 0 órdenes, 0 boletos, 0 escaneos,
0 apartados, 1 oferta; no se vende ni aparece en la tienda (404); conserva 2 usuarios, 1 recinto y su tema.

**Notado, no tocado:** errores de tipos en `access.service` (AdmitOutcome, @boletera/crypto) son del otro hilo. 31575d5
trae trailers de coautoría de IA, contra la regla 9 (no se reescribió historia). Lo que queda con Pumpkin/Terror en la
web solo aparece si el tenant es ese (favicons del layout, HeroVideo, textos `isTerror`, configs en `lib/event-config`,
hosts en `next.config`).

**Despliegues:** api (74cbd22 → 603ee48), manager (603ee48 → 38ad942), web (9ccef5f). Verificación tras cada uno en
producción (ver abajo).

**Verificado en producción tras el último despliegue (web 9ccef5f, 00:01 UTC):** ebt-web, ebt-api y ebt-manager sanos;
la ficha no contiene «Casa del Terror» ni «PUMPKIN ZONE», `data-brand="feria"`, `og:site_name` «Feria de Puebla»; `/` y
`/boletos` 200; apartar sin datos sigue respondiendo 400 «seatIds or offerId+quantity required» (la compra no cambió).
**Capataz contra producción: 10/10 automático** en la ficha y `/boletos`, 11 pantallas
(`C:\dev\datos\capataz\experiencebt-feria-tienda-prod\2026-12-12_1801\INFORME.md`).
Limpieza local pendiente: contenedores `fila-api`, `fila-pg`, `fila-redis` y `web-local`, red `fila-net` y el proxy
local del puerto 443 (todo desechable, en la PC).


## 2026-12-12 22:30 UTC (16:30 CDMX) · Admin completo al nivel premium (claude-code, hilo de alta de promotores)

- Adam, 22:02: «el sistema de admmin sigue sin tener la calidad que estamos formando». Se pidió todo el admin (no solo
  el login) al nivel de la página pública y del login, con el capataz y `docs/IDENTIDAD-MARCA.md`, y capturas antes de desplegar.
- **Commit 4fdd123 en main (sin desplegar):** escala 12/13/14/16/28 en todo el admin y en `packages/ui` (`_variables.scss`,
  `theme.scss`); tokens claros ExperienceBT en `apps/admin/app/globals.scss` (fuera naranja, beige y reglas Terror);
  boleto cromado en la barra lateral; Clientes como lista limpia; Inicio de plataforma rehecho
  (`app/(platform)/dashboard/PlatformHome.tsx`: ventas de hoy, últimas compras, clientes); menú y textos sin jerga
  (`components/shell/nav-config.ts`: Subdominios, Marcas, Operación, Seguridad); sin eyebrows ni migas duplicadas;
  botones de 44 px en táctil (`packages/ui/src/components/Button.module.scss`); en el panel del promotor el texto en
  color de acento se oscurece hasta 4.5:1 (`lib/brand-color.ts` `readableAccentText`).
- Capataz local (API simulada) en 12 pantallas de plataforma, 4 del promotor y 390 px: 5 tamaños, sin desbordes, un h1.
  Capturas en la carpeta del proyecto `admin-premium/`.
- Pendiente: visto bueno de Adam a las capturas y desplegar `manager` (admin) desde main con el hilo de la minuta.
- 22:37 Adam: «Le quitaste el color de los iconos y muchas cosas que estaban bien». Se agregaron mosaicos de color en
  el menú y en los indicadores (`components/shell/icon-tones.ts`, `KpiCard` `iconColor`) y se regresó el filo de color
  de las tarjetas. Sin desplegar; se le preguntó qué más extraña.
- 22:44 Adam: «Algo que se vea más amigable… letra muy puntiaguda. Entre más redondeada». Letra del panel a M PLUS
  Rounded 1c (`apps/admin/app/layout.tsx`, Nunito de respaldo), radios más grandes en `packages/ui` (botones en píldora,
  tarjetas 16px). El capataz local suma «amigabilidad» (letra redondeada, botones y tarjetas redondos): 10/10. Sin desplegar.
- 22:55–23:15 Adam: foto de perfil con el arte del evento y encuadre correcto. bfb0d42 + c1e7b37: el alta saca la foto de
  perfil del arte (elemento completo, centrado en círculo con margen; logos completos; fotos llenan el círculo), la IA
  devuelve `profileCrop` {x,y,w,h} al subir el arte (`apps/api/src/modules/ai-studio/brand/brand-studio.service.ts`,
  `apps/admin/components/ai-studio/image-tools.ts`); el avatar de la cuenta del promotor usa el logo de su evento.
  Producción: 2 organizaciones (Feria con logo; FICTI / Tech Capital sin arte, evento archivado); la minuta busca el logo
  oficial de FICTI y despliega api + manager desde main.
- 23:18 la minuta desplegó api + manager desde 603ee48 (sanos; ai-studio 57/57). FICTI sin logo oficial claro: se dejó
  sin foto y archivado. 23:16 Adam: «Ya se ve bien, pero mejorarlo muchísimo más». b89c711: el cartel se funde con su
  fondo (sin recuadro), aro y sombra en la foto, iniciales para clientes sin arte, login con la letra redondeada y botón
  en píldora. Desplegado manager desde 38ad942 (23:28).
- 23:21 Adam: a FICTI ponerle el logo del Estado de Puebla y revisar que quedó bien archivado. Minuta: respaldo
  `/opt/experiencebt/backups/db-20261212-2327-pre-logo-ficti.sql.gz`; logo oficial de puebla.gob.mx sobre azul marino en
  `tenant-assets/cmtnkbvst0000ljt8stiwxmg1/logo-a96c9272b67a3a08.png` (Organization.logoUrl y TenantTheme.logoUrl).
  Revisión: un evento (`demo-acreditacion`, COMPLETED, archivado), 0 órdenes/boletos/escaneos, tienda 404, fuera de
  listados; la org conserva 2 usuarios, 1 recinto y su tema.

## 2026-12-12 21:35 UTC (15:35 CDMX) · Demo FICTI archivada (claude-code)

- Adam, 21:34: «SI ARCHIVALA Y CONTINUA CON TODO LO DEMAS DE DESARROLLO».
- Respaldo `/opt/experiencebt/backups/db-20261212-2134-pre-archivar-ficti.sql.gz`. Evento `demo-acreditacion` (COMPLETED,
  metadata NULL antes) con `metadata.archivedAt = 2026-12-12T21:34:43.270Z`; no se borró nada ni cambió el estado.
- El panel oculta los eventos con `metadata.archivedAt` (`apps/admin/lib/queries/events.ts`) y los muestra en «Archivados».
  **Para regresar:** botón «Desarchivar» en admin o `DELETE /api/v1/admin/events/<id>/archive`.

## 2026-12-12 21:10 UTC (15:10 CDMX) · Archivar eventos y arte de la Feria en producción (claude-code)

- **Despliegue:** api y manager desde main (incluye b7afb3c «archivar/desarchivar eventos» y 1d9251b). Pruebas api 59/59
  (incluye `admin-archive.spec.ts`). `POST /api/v1/admin/events/:id/archive` sin sesión → 401.
- **Arte de la Feria (pedido de Adam 19:52: «que literalmente traiga todo ese brandeado cuando se logueen la Feria de
  Puebla dentro de admin»):** respaldo `/opt/experiencebt/backups/db-20261212-2108-pre-arte-feria.sql.gz`. Archivos en
  `/opt/experiencebt/tenant-assets/cmxdqresd0000bf64jx5q7zeh/` (logo de `apps/web/public/brand/feria-512.png`, portada de
  `apps/web/public/og/feria.png`, nombres = sha256[0:16], dueño 1001). `Organization.logoUrl`, `Organization.bannerUrl` y
  `TenantTheme.logoUrl` pasaron de NULL a `/api/v1/tenant/assets/<orgId>/logo-3fa6e2087d71911f.png` y
  `.../cover-05085e8fce9d936a.png`. **Para regresar:** poner esas tres columnas en NULL.
- **Verificado:** `/api/v1/tenant/brand?slug=feriapuebla` devuelve `logoUrl` y `coverUrl`; los dos archivos 200 image/png.
- **Pendiente:** archivar la demo FICTI (`demo-acreditacion`) espera el sí directo de Adam; Adam entra con la cuenta del
  promotor de la feria para confirmar la marca dentro del panel.

## 2026-12-12 21:15 UTC (15:15 CDMX) · Archivar eventos en el admin (reversible)

- **Pedido de Adam (tarjeta en el hilo de minuta):** ocultar la demo FICTI de taquilla, venta y admin sin borrar nada.
- **Hecho:** `POST` / `DELETE /admin/events/:eventId/archive` (ADMIN, SUPER_ADMIN, PROMOTER con `event:write`; el
  promotor solo en su organización) guarda o quita `metadata.archivedAt` y deja auditoría `EVENT_ARCHIVED` /
  `EVENT_UNARCHIVED`. No cambia estado, boletos ni órdenes. En el admin, Eventos oculta los archivados y muestra
  «Archivados (n)» para verlos y «Desarchivar»; la acción masiva «Archivar» va junto a Exportar. Selectores de
  evento (cambiar evento, canales, accesos, escáner, paleta de comandos) ya no los listan; la página de un evento
  archivado sigue abriendo por su liga. Pruebas `apps/api/src/modules/admin/admin-archive.spec.ts` 4/4.
- **Para archivar FICTI tras el deploy de api y admin:** en Eventos, seleccionar «demo-acreditacion» → Archivar, o en
  la base: `UPDATE "Event" SET metadata = COALESCE(metadata,'{}'::jsonb) || jsonb_build_object('archivedAt', now())
  WHERE slug = 'demo-acreditacion';`

## 2026-12-12 20:45 UTC (14:45 CDMX) · Taquilla única y logins profesionales en producción (claude-code)

- **Qué:** desplegados api, manager y taquilla desde main. Respaldo previo `/opt/experiencebt/backups/db-20261212-1956-pre-taquilla-general.sql.gz`;
  `tenant-assets` creado (dueño 1001) y compose con `TENANT_ASSETS_DIR` subido (copia del anterior en `backups/`).
- **DNS/ruta:** A `taquilla.experiencebt.com.mx` → 5.78.215.109 en Cloudflare (sin proxy); ruta fija
  `/opt/traefik/config/ebt-taquilla.yml` (copia en `deploy/traefik/ebt-taquilla.yml` del snapshot; `/api` → ebt-api,
  resto → ebt-taquilla, letsencrypt). `taquilla.feriapuebla…` responde 308 a la general.
- **Taquilla:** `fix` de contraste y paleta de respaldo sin naranja (5029784, 03ad7a9); login nuevo igual al del panel
  (foto, logo de boleto cromado, formulario claro, sin reloj ni texto de más) en eb74f20; la barra de instalar solo sale
  con botón real o aviso de iOS. Service worker v7.
- **Admin:** desplegados 863d10d/385f26d/1d9251b del otro hilo: login universal ExperienceBT (también promotores).
- **Capataz en producción:** taquilla /login 9.3 → 10 → (login nuevo) 10/10 automático (informe
  `C:\dev\datos\capataz\experiencebt-taquilla-general\2026-12-12_1442\INFORME.md`); admin /login y /login/forgot
  6 → 10/10 automático (`C:\dev\datos\capataz\experiencebt-admin-login\2026-12-12_1443\INFORME.md`). A ojo ✅ a 390, 844,
  1366 y 3440.
- **Verificado:** `/api/v1/tenant/brand?slug=feriapuebla` 200 con `#1a0b3b`; api sin «Falta TENANT_ASSETS_DIR»; en la
  base solo existen las orgs `feriapuebla` y `demo` (FICTI, COMPLETED): no hay eventos de prueba Pumpkin/Terror que ocultar.
- **Estándares:** `docs/IDENTIDAD-MARCA.md` (456b79d) y §2j de `C:\dev\scripts\ai-os\CAPATAZ-DISENO.md` (marca por superficie, cero marcas de prueba).
- **Dominios:** zynoratek.com con NS de Cloudflare desde 20:00 UTC (Squarespace; originales ns-cloud-d1..d4.googledomains.com);
  MX Google, SPF, DKIM, DMARC y Brevo verificados en 1.1.1.1 y 8.8.8.8. acrobat.mx ya estaba en Cloudflare.
- **Pendiente:** verificar con una cuenta de promotor de la feria que dentro del panel salga su marca; registro de
  zynoratek.com y acrobat.mx a Cloudflare Registrar ~10-03 y ~24-03-2027.

## 2026-12-12 20:40 UTC (14:40 CDMX) · Login del admin al canon del capataz

- **Capataz en producción sobre 385f26d:** 6/10 (`C:\dev\datos\capataz\experiencebt-admin-login\2026-12-12_1425\INFORME.md`).
- **Hecho:** sin sesión ya no se llama a `/auth/me` (401) ni a `/auth/refresh` (403): `lib/use-session.ts` no consulta si
  no hay token ni cookie `boletera_csrf`. Controles de 36 px con ratón y 44 px táctiles (`pointer: coarse`); 5 tamaños de
  letra (13/14/16/28/40) en escritorio y 4 en teléfono, título de 18 px en teléfono, ayuda de campo a 13 px.
  Medido en local: 0 llamadas a la API en `/login` y `/login/forgot`, sin desbordes.
- **Pendiente:** redesplegar admin/manager y volver a medir con el capataz.

## 2026-12-12 20:20 UTC (14:20 CDMX) · Login universal de ExperienceBT

- **Decisión de Adam (20:10 UTC):** el login es uno solo de ExperienceBT para todos; la Feria de Puebla (y cualquier
  cliente) no tiene login propio. El promotor entra con las credenciales que le damos en el alta y ve su marca ya
  dentro del panel.
- **Hecho:** `AuthShell` siempre ExperienceBT (en cualquier host); fuera `?evento=`, el recuerdo en `localStorage` y
  «¿No eres de…?» (`lib/surface-brand.ts` solo da marca de evento con sesión de promotor). El alta muestra
  `admin.experiencebt.com.mx/login` sin parámetro y la vista previa es del panel, no del login. Docs:
  `docs/IDENTIDAD-MARCA.md`, `docs/IA-Y-DOMINIOS.md` §5.
- **Sin desplegar:** va con el próximo deploy de admin/manager.

## 2026-12-12 20:25 UTC · Login del admin rehecho (pantalla dividida, logo nuevo)

- **Pedido de Adam (19:58 UTC):** el login aún no le encanta; mejorar el logo, sin palabras de más, profesional, con
  las referencias de Arta y Nexara (arte a la izquierda, formulario limpio a la derecha). Correos en pausa. A las 20:00
  pidió usar a fondo los estándares de sus capataces.
- **Hecho:** `apps/admin/app/login/` con pantalla dividida a sangre: foto de escenario (`public/login/escena.jpg`,
  Unsplash, la misma del corporativo) con el logo nuevo de boleto cromado (`components/brand/EbtLogo.tsx`, copia de
  `apps/corporate/components/Logo.tsx`) y una línea; a la derecha «Iniciar sesión», correo, contraseña, recordarme y
  «Entrar». Fuera: tarjetas de cifras, listas, reloj, botones de Google/Microsoft (sin `GOOGLE_CLIENT_ID` ni
  `MICROSOFT_CLIENT_ID` en producción) y «Solicita acceso». El promotor (`?evento=`) ve el mismo diseño con el arte,
  el logo y los colores de su evento y la firma «Boletaje con ExperienceBT». Letra Geist (`app/login/layout.tsx`). El
  aviso «instalar app» ya no sale en `/login`.
- **Reglas del capataz aplicadas** (medidas en local con Playwright, no con el capataz de la PC): sin desbordes de 360 a
  1440 px, nada bajo 12 px, 8 tamaños de letra, bordes de campo 3.3:1, enlaces subrayados, objetivos de 44 px.
- **Sin desplegar:** va con el próximo deploy del servicio manager/admin. Capturas en
  `/mnt/project-files/capturas-alta-eventos/login-v3/`.

## 2026-12-12 20:05 UTC · Admin sin marcas de prueba (Terror, Pumpkin, Pasaje Siniestro)

- **Pedido de Adam (19:52 UTC):** esos eventos fueron pruebas y no deben aparecer; admin y taquilla con marca
  ExperienceBT, y solo el login/panel de cada cliente con su marca.
- **Hecho (admin):** el panel ya no toma marca de Terror/Pumpkin/demo/Pasaje Siniestro aunque la imagen se construya con
  `NEXT_PUBLIC_EVENT_SLUG` (ahora vacío por omisión en `docker/admin.Dockerfile`); sin iconos de Terror; login de
  ExperienceBT con texto nuevo (sin cifras inventadas ni jerga). La taquilla la limpia el hilo de minuta/IA.

## 2026-12-12 19:55 UTC · Taquilla general: el alta ya no crea subdominios de taquilla

- **Decisión de Adam (19:47 UTC):** una sola taquilla en `taquilla.experiencebt.com.mx` con todos los eventos y la
  marca de cada uno; nada de subdominios de taquilla por evento.
- **Hecho (alta/dominios del panel):** el administrador de Dominios solo da de alta la venta (`storefront`); el asistente
  dice que el usuario de taquilla entra a la taquilla general. La taquilla en sí la hace el hilo de minuta/IA
  (`apps/taquilla`, `host-routing.ts`, `ai-studio/domains`).

## 2026-12-12 19:30 UTC · Promotores por admin con su marca; venta en subdominio o dominio propio (GoDaddy)

- **Decisión de Adam (18:12 UTC):** todos los promotores entran por `admin.experiencebt.com.mx` (el mismo panel que
  nosotros) y adentro lo ven «como propio» con el arte de su evento. Cada evento tiene subdominio **solo para la venta**,
  o un dominio nuevo; todo desde el panel con la API de GoDaddy.
- **Hecho:** login de admin con la marca del evento por `?evento={slug}` o el último evento del equipo
  (`GET /tenant/brand`); con sesión de promotor, panel de organizador con colores, logo y tarjeta del arte de su evento;
  asistente con «Dónde se venden los boletos» (subdominio, dominio que ya tiene, comprar en GoDaddy); dominio propio con
  DNS automático si está en nuestra cuenta (`PUT /ai-studio/domains/:orgId/custom`); compra de dominios por GoDaddy v3
  con contratos y confirmación de precio (`domains/godaddy-registrar.ts`); la tienda reconoce dominios propios por Host.
  El administrador de Dominios ya solo ofrece venta, taquilla y acceso (sin manager/admin por evento).
- **Verificado:** 36 pruebas de ai-studio (6 nuevas: dominio propio y compra en GoDaddy) y 5 de arte en verde;
  typecheck de admin y web limpio, API con los mismos 57 previos; capturas del login central con `?evento=` y del panel
  de un promotor (API simulada).
- **Ojo:** comprar dominios pide que el token de GoDaddy tenga `domains.domain:create`, método de pago y datos del
  titular en la cuenta; sin probar contra GoDaddy real. Sin desplegar.
- Detalle en `docs/IA-Y-DOMINIOS.md` §5.

## 2026-12-12 18:45 UTC · Alta de eventos: perfil del promotor, arte del evento y subdominio automático

- **Pedido de Adam (17:57 UTC):** desde el admin, con nuestro rol, dar de alta a cada promotor y su evento: subir el
  arte del evento, que su login salga con la paleta y el arte de su evento («súper hiper profesional»), y que el
  subdominio de cada evento nuevo se cree desde el admin y quede conectado al servidor.
- **Asistente «Nuevo evento»** (`/clients/nuevo`, reescrito; antes sus estilos no existían): 4 pasos (evento y
  promotor → marca y arte → subdominio → listo). Sube cartel y logo, «Sacar colores del arte» con la IA (o paleta
  sin IA), vista previa del login, y al crear: org + tema, cuenta PROMOTER con contraseña temporal y liga de 7 días,
  arte guardado en el servidor y alta del subdominio con `provision` (DNS GoDaddy + Traefik). Botón para copiar el
  mensaje de acceso para el promotor.
- **Arte del evento en el servidor:** `apps/api/src/modules/tenant/tenant-assets.{service,controller,spec}.ts`.
  `POST /admin/platform/clients/:orgId/assets`, público `GET /tenant/assets/:orgId/:file`; `TENANT_ASSETS_DIR`
  (compose: `/opt/experiencebt/tenant-assets` → `/data/tenant-assets`). `GET /tenant/current` trae `coverUrl`.
- **Login con la marca del evento:** `apps/admin/app/login/_components/AuthShell.tsx` (`EventAuthShell`) +
  `login.module.scss`: en hosts de cliente con tema de colores, arte a sangre, logo, nombre, frase y botones con el
  acento del evento. `admin.experiencebt.com.mx` no cambia. `packages/shared/src/surface-brand.ts`: la marca ahora
  trae `palette` y `coverUrl`.
- **Verificado:** 5 pruebas nuevas (arte) y 30 de ai-studio en verde; typecheck de admin y web limpio, API con los
  mismos 57 errores previos; capturas del login (escritorio, sin arte y 390 px) y del asistente con API simulada.
- **Pregunta abierta a Adam:** si los promotores entran por su subdominio (`manager.{evento}`, recomendado) o además
  por un `app.experiencebt.com.mx` común. Sin desplegar: falta su visto bueno.
- Detalle en `docs/IA-Y-DOMINIOS.md` §5.
## 2026-12-12 19:35 UTC · Corporativo v3 desplegado + segunda ronda del capataz

- **Decisión de Adam (18:38 UTC):** «despliégalo, a ver qué tal queda».
- **Desplegado** desde la PC de Adam: solo el servicio `corporate`; respaldo previo en el servidor
  `experiencebt-corporate:rollback-20261212`. Primero 8dc9aa3 y luego 21c0811 (primeras correcciones). Smoke: 6
  páginas en 200, sin errores en `ebt-corporate`. Feria, api, admin, taquilla y Traefik sin cambios.
- **Capataz sobre producción (21c0811):** 0/10, 1 bloqueo, 67 graves, 93 menores
  (`C:\dev\datos\capataz\experiencebt-corporativo\2026-12-12_1300\INFORME.md`).
- **Segunda ronda (este commit):** velo más oscuro detrás de la marca y «BT» sin degradado propio (el bloqueo de
  blanco sobre blanco), sin zoom animado en la foto de portada, botón flotante de contacto oculto en teléfono y en
  horizontal (tapaba enlaces y campos), objetivos táctiles de 44 px, texto principal de 15 px, escala de letra de
  máximo 9 tamaños por página, medida de lectura de 42rem. Verificado en local: sin desbordes, sin contrastes
  bajo 4.5, sin textos de menos de 12 px, sin enlaces de menos de 44 px.
- **Pendiente:** redesplegar este commit y volver a pasar el capataz. La foto de portada mide 1600 px y en pantallas
  de 2K se estira: conviene una versión de 2560 px.

## 2026-12-12 19:10 UTC · Página corporativa, versión 3: negro y plata cromada

- **Decisión de Adam (18:24 UTC):** mandó la portada de Black Ticket como referencia: «en lugar de dorados
  plateados… mucho más bonito y que sea de ExperienceBT». Reemplaza a la versión 2 (blanca).
- **Hecho:** tokens oscuros con cromo (`--ebt-chrome`, `--ebt-metal`, `--ebt-metal-text`) y luz azul fría
  (`--ebt-ice`) en `app/layout.module.css`; portada nueva `components/BrandHero.tsx` (marca grande en cromo sobre foto
  de concierto a color, botones plateados); franja `components/EventTypes.tsx` con 7 íconos de línea propios en
  cromo (conciertos, ferias, palenques, teatro, deportes, congresos, experiencias); íconos de tarjetas como monedas
  de cromo; el carrusel ya no va en la portada (el componente sigue en el repo). Fotos a color; `sec-acceso.jpg`
  (blanco y negro de origen) entintada en azul acero.
- **Revisión:** 6 páginas × 8 anchos sin desbordes ni errores de consola; `next build` y `tsc` limpios.
- **Sin desplegar:** espera visto bueno de Adam.

## 2026-12-12 18:45 UTC · Página corporativa, versión 2: blanca y negra con color

- **Decisión de Adam (18:12 UTC):** no publicar la versión negro y plata: «sigues metiendo imágenes grises y todo se
  ve muy gris». Pidió base blanca y negra **con color**, como su panel de Arta (azul principal, íconos de colores),
  plateados solo como toque, y fotos a color.
- **Hecho:** tokens claros en `app/layout.module.css` (blanco, texto casi negro, azul `#0a6cff`, paleta de íconos
  azul/violeta/naranja/verde/rojo/turquesa, sombras suaves) y una clase `.ebt-dark` para carrusel, cierre y pie;
  botones azules; íconos en mosaicos de color (Tres capas, Piezas, Garantías); puntos de color en la franja; fotos a
  color (sin filtro gris). `sec-acceso.jpg` es blanco y negro de origen: se entinta en azul mientras llega una foto
  propia (se intentó generar una con Higgsfield, pero la cuenta no tiene créditos).
- **Revisión:** 6 páginas × 8 anchos sin desbordes ni errores; `next build` y `tsc` limpios.
- **Sin desplegar:** espera visto bueno de Adam.

## 2026-12-12 18:30 UTC · Rediseño de la página pública experiencebt.com.mx (negro y plata)

- **Pedido de Adam (17:47 UTC):** «nuestra página pública se ve horrible… paleta de colores y todo se ve muy mal»;
  que todo se vea «hiper profesional». Antes (11-12) había dicho que Experience va en negros y plateados.
- **Qué se hizo (solo `apps/corporate`):** paleta nueva (negro neutro `#08090b`, platino en texto, filetes y botón
  principal en plata metálica; se quitó el gris `#8f959f` que hacía ver los botones deshabilitados); tipografía Geist
  (títulos y texto) + Geist Mono en rótulos, en lugar de Syne; fotografía en blanco y negro; botones en caja normal
  con esquinas redondeadas; navegación en texto normal; aviso flotante de contacto en vidrio oscuro.
- **Arreglos:** se quitaron las animaciones ligadas al scroll (`animation-timeline: view()`) que dejaban secciones
  enteras en blanco; el pie enlazaba la tienda a terror, ahora a feriapuebla (`app/site.ts`); la portada no tenía
  `h1`; textos de menos de 11 px subidos a 11.5 px.
- **Nuevo:** franja de garantías bajo el carrusel (`components/TrustStrip.tsx`), tarjetas en «Tres capas», y
  encabezado común en Plataforma, Casos y Nosotros (`components/PageHero.tsx`).
- **Revisión:** 6 páginas × 8 anchos (360 a 2560 px) sin desbordes horizontales, sin errores de consola, un `h1`
  por página; `next build` y `tsc` limpios. El capataz de la PC no se corrió (sesión en la nube).
- **Sin desplegar:** el servicio es `corporate` en `deploy/experiencebt-platform.yml` (imagen
  `experiencebt-corporate`), deploy desde la PC de Adam. Espera su visto bueno.

## 2026-12-12 07:45 UTC · IA enlazada, deploy y seed de la feria

- **Decisión de Adam (07:08 UTC):** «el registro en el servidor siempre lo generas tú… solo enlázalo» y «corre el
  sitio de la feria sin tema»; el dominio está en GoDaddy.
- **Hecho:** `experiencebt` dado de alta en la Puerta IA (10 USD/mes, 30 rpm, tope 16000) y token enlazado en
  `/opt/experiencebt/.env` (modelo `claude-sonnet-5-5`); carpeta de rutas de Traefik montada y probada; api, web y
  manager desplegados; `seed-feria.ts` corrido: la feria ya no permite reingreso.
- **Respaldos:** `backups/ebt-db-20261212-0719-predeploy-ia.dump`, imágenes `rollback-20261212`, `.env` y compose.
- **Verificado:** sitios de la feria y admin en 200, IA responde desde el contenedor, capataz 10/10 automático.
- **No se pudo:** no hay llave de GoDaddy guardada, así que los subdominios automáticos siguen apagados.
- Detalle técnico en `.ai/RELEVO.md`.

## 2026-12-12 (17:45–19:35 UTC) · GoDaddy, panel sin estilos, Nunito, Cloudflare y migración de DNS

Claude Code en la PC de Adam (Remote Control). Commits en `main`: ed3c01a (GoDaddy PAT v1), 2040948 (service worker),
7f86336 (barrido de dominios), 27e291c (Cloudflare con Global API Key). Desplegados api, manager y taquilla.

- **GoDaddy conectado** (`GODADDY_PAT` en `/opt/experiencebt/.env`, llave en `C:\dev\secrets\godaddy\`).
  Se aprovisionaron `taquilla.`, `manager.` y `acceso.feriapuebla` con HTTPS de Let's Encrypt.
- **Panel «en Times New Roman»:** no era la letra; el service worker de admin y taquilla servía HTML viejo de caché
  que pedía `/_next/static` de builds anteriores (404). Ahora las páginas van primero a la red y la caché cambió de
  nombre (`ebt-admin-shell-v4`, `ebt-taquilla-shell-v6`). Con eso entró Nunito (9d74bf8 de otro hilo).
- **Barrido de dominios:** pregunta primero a los nameservers autoritativos (antes 1.1.1.1 guardaba la respuesta
  negativa ~25 min). Prueba en vivo y 50 pruebas en verde.
- **Taquilla:** su imagen apuntaba a `terror.experiencebt.com.mx` (sin DNS). Ahora se construye con
  `-ApiPublicBase ''` → `NEXT_PUBLIC_API_URL=/api/v1` (misma origen; así `tenant/current` resuelve la feria y no hay
  CORS). **Siempre construir taquilla así.**
- **Cloudflare:** Adam generó la Global API Key; archivo `C:\dev\secrets\cloudflare\production.env` (llave, correo,
  cuenta). En el servidor: `CLOUDFLARE_API_KEY`, `CLOUDFLARE_EMAIL`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`
  (experiencebt) y `DNS_PROVIDER=cloudflare`; `/ai-studio/status` → `dnsProvider: cloudflare`.
- **Migración de DNS** (Adam 19:13: «literalmente me migres todo a Cloudflare»; 19:23: que no cueste nada hasta
  renovar). Inventario y plan: `C:\dev\archivo\inventario-dominios-2026-12-12.md`.
  - experiencebt.com.mx: zona creada, 28 registros copiados, 25/25 iguales; nameservers cambiados por API a
    emely/roan.ns.cloudflare.com; registro .mx ya publica Cloudflare y la zona está **active**. Web y subdominios
    200 con HTTPS; MX, SPF, DKIM (M365 y Brevo), DMARC y autodiscover iguales en 1.1.1.1 y 8.8.8.8.
  - nexara.com.mx: zona creada, 28 registros, 22/22 iguales; nameservers cambiados a emely/roan; esperando al
    registro .mx.
  - Para revertir cualquiera: nameservers a `ns71.domaincontrol.com` y `ns72.domaincontrol.com`.
- **Capataz en producción (login):** admin 0/10, taquilla 5.7/10 (informes en `C:\dev\datos\capataz\experiencebt-*-login\`).
  Se desplegó igual porque el panel estaba roto sin estilos; falta la ronda de diseño (ver pendiente r).
- **Página corporativa:** no se tocó (la lleva otro hilo). Mi rediseño claro quedó archivado en
  `C:\dev\archivo\experiencebt-corporativo-claro-20261212\` y en `stash@{1}`.
- Nota: los commits 929e695, b5722ef y 8dc9aa3 (otra sesión, nube) traen Co-Authored-By, contra la regla 9.

## 2026-12-12 · Minuta de la boletera + estudio con IA y dominios automáticos

- **Pedido de Adam:** implementar lo de la minuta del 11-12 (junta de cierre NEXARA: boletera propia, acceso,
  servidor) y meter funciones con la IA universal del servidor: mapa desde prompt o plano, front igual a la marca
  del cliente desde su link o imagen, y DNS/dominios automáticos con vigencia, todo sin código ni Squarespace.
  Después pidió estudiar a las boleteras grandes («ingeniería inversa») para hacerlo más profesional.
- **IA:** la IA universal es la Puerta IA (`PUERTA-IA-app`, `http://puerta-ia:8080`). Nuevo módulo
  `apps/api/src/modules/ai-studio` con el SDK oficial `@anthropic-ai/sdk`, structured outputs y `x-proceso`
  (`ebt-mapa-recinto`, `ebt-branding`). Sin token todo funciona con reglas deterministas.
- **Mapa desde texto o plano:** `packages/venue-engine/src/layout-from-spec.ts` (especificación → geometría
  determinista; butacas, de pie, mesas). Panel: `/venues/:venueId/map` «Estudio de mapa» (el enlace «Layout» de
  Inventario antes daba 404).
- **Marca desde link o imagen:** lector anti-SSRF + extracción de colores/logo/tipografía; paleta de imagen en el
  navegador; la IA propone roles de color y textos. Panel: Personalización → «Copiar la marca del cliente».
- **Dominios automáticos:** Cloudflare DNS (Squarespace no tiene API) + archivo de Traefik por cliente que se
  escribe sólo cuando el DNS ya resuelve (no quema ACME) + vigencia (fin de evento + gracia, fecha o indefinido)
  con barrido cada 5 min + compra de dominios con confirmación de precio. Panel: Dominios → «Administrar».
  Estado en `Organization.settings.domains` (sin migración).
- **Minuta:** sin reingreso por evento (`Event.metadata.access.allowReentry=false`, fijado en `seed-feria.ts`);
  cargo por servicio por evento (`Event.metadata.serviceFee = {perTicket, rate, channels}`, por omisión sólo
  WEB/API); botón claro «Comprar N boletos · $total» al elegir asiento.
- **Comparativa:** `docs/BENCHMARK-BOLETERAS.md` (sólo fuentes públicas). Hallazgo principal: falta fila virtual
  para ventas masivas (la feria espera 10 mil+/día).
- **Archivos:** `apps/api/src/modules/ai-studio/**`, `packages/venue-engine/src/layout-from-spec.ts`,
  `apps/api/src/modules/{access,pricing,orders}`, `apps/admin/components/ai-studio/**`,
  `apps/admin/app/(platform)/{venues/[venueId]/map,domains,settings/branding}`, `apps/web/app/events/[slug]`,
  `deploy/experiencebt-platform.yml`, `deploy/experiencebt.env.example`, `docs/IA-Y-DOMINIOS.md`.
- **Verificado:** 26 pruebas nuevas de ai-studio, reingreso y cargo por servicio en verde; typecheck de admin y
  web limpio; API sin errores nuevos (siguen los 57 previos de admin.service, access.service, etc.).
- **Decisión de Adam (07:08):** el dominio está en **GoDaddy**, no en Squarespace → se agregó
  `domains/godaddy-dns.ts` y la plataforma usa la API de DNS de GoDaddy directo (`DNS_PROVIDER` opcional;
  Cloudflare queda sólo para comprar dominios). Adam aprobó dar de alta `experiencebt` en la Puerta IA, enlazar el
  token en el servidor y correr de nuevo `seed-feria.ts` en producción.
- **Sin desplegar.** Deploy sólo desde la PC de Adam (scripts PowerShell). La feria en producción necesita
  además `allowReentry=false` en su evento (correr de nuevo `seed-feria.ts` o fijarlo en metadata).

## 2026-12-11 · Bitácora creada

- **Qué se hizo:** se creó este archivo a petición de Adam con el resumen del 7 al 11 de diciembre como primera
  entrada. El mismo resumen se pasó al proyecto Experience-bt de claude.ai para que ambas sesiones lleven la bitácora.
- **Decisión de Adam:** la bitácora vive en el repo (`.ai/bitacora.md`), no en la memoria de una sesión.
- **Archivos:** `.ai/bitacora.md` (nuevo). Sin despliegues.

## 2026-12-09 · Correcciones de diseño en celular, 2K y ultrawide

- **Qué se hizo:** se redesplegó solo la web con correcciones en celular, 2K y ultrawide.
- **Boleto térmico 80 mm** de la feria: blanco y negro, estilo del de Pumpkin, unos 25 cm de largo (plantilla de
  taquilla en `PUMPKIN-app/apps/taquilla/lib/ticket-print.ts`). Entregado en PNG, PDF, PNG 203 dpi y SVG, con QR y
  folio de ejemplo. Falta aprobación de Adam (ver pendiente i).

## 2026-12-08 · Diseño de la feria a 10/10 y web redesplegada

- **Qué se hizo:** diseño claro inspirado en feria.puebla.gob.mx (menú morado, hero amarillo con cuenta regresiva,
  Teatro del Pueblo por noche, Palenque), a nivel profesional tipo Arta Producciones. Capataz 10/10 en 11 pantallas.
- **Botones honestos:** sin token de Mercado Pago el botón dice «Ver boletos · $50»; al abrir la venta vuelve a
  «Comprar…». Lógica en `apps/web/lib/sales.ts`.
- **Commits:** `6ad3f2e` (diseño), `c194453` (relevo).
- **Despliegue:** solo web (`rebuild-and-push.ps1 -Preset web` → `push-images-to-hetzner.ps1` →
  `remote-recreate.sh web`). Detalle en `.ai/RELEVO.md`.

## 2026-12-07 · Feria de Puebla en producción; terror y Pumpkin retirados

- **Qué se hizo:** Feria de Puebla 2027 en vivo con HTTPS. `/boletos` vende Entrada General $50, 20,000 boletos de
  preventa, 3 taquillas, QR por boleto.
- **Migración** `event_scoped_access` aplicada en producción con `pg_dump` previo
  (`/opt/experiencebt/backups/ebt-db-20261207-premigracion.dump`). Imágenes de rollback con etiqueta
  `rollback-20261207`.
- **Decisión de Adam:** eliminar terror y Pumpkin (rutas y datos de producción); la feria es el único evento activo.
  Copia de Pumpkin en `C:\dev\apps\PUMPKIN-app\.respaldos-prod\experiencebt-2026-12-07\`.
- **Seed:** `seed-feria.ts` en producción. Credenciales en `C:\dev\secrets\seeders\feriapuebla.txt` (nunca
  imprimirlas; conviene cambiarlas).
- **Commits:** `104a56b` (página de compra clara), `6d00ecd` (deploy feria, terror y pumpkin fuera de rutas y CORS).
- **Archivos:** `deploy/experiencebt-platform.yml` (respaldo del anterior en el servidor:
  `/opt/experiencebt/backups/experiencebt-platform.yml.20261207`).

---

## 2026-12-12 — Fila virtual para preventas masivas (hilo de la minuta)

- **Qué se hizo:** sala de espera propia (sin servicio externo) para la preventa de la feria. API: módulo
  `apps/api/src/modules/virtual-queue/` (turnos y pases firmados, Redis con ritmo fijo por minuto, 9 pruebas en verde
  incluida una contra Redis real). Los apartados (`/inventory/holds` y `best-available`) exigen el pase si el evento
  tiene la fila encendida. Tienda: `QueueGate` en `/events/[slug]` y `/boletos`; manda `X-Queue-Pass` al apartar.
  `getBySlug` expone `queueEnabled`. Guía completa en `docs/FILA-VIRTUAL.md`.
- **Decisiones:** Adam pidió seguir con todo el desarrollo pendiente; la fila se entrega **apagada** en todos los
  eventos. Se enciende por evento con `Event.metadata.queue.enabled=true` antes de la preventa.
- **Archivos:** `apps/api/src/modules/virtual-queue/*`, `inventory.controller.ts`, `discovery.service.ts`,
  `redis.service.ts`, `main.ts` (CORS `X-Queue-Pass`), `apps/web/components/QueueGate.*`, `apps/web/lib/queue.ts`,
  `deploy/experiencebt.env.example` (`QUEUE_SECRET` opcional).
- **Pendiente:** desplegar api y web; probar con un evento de prueba encendido y una prueba de carga corta; decidir
  con Adam el ritmo (`admitPerMinute`) para la feria.

---

## 2026-12-12 (21:55–23:45 UTC) · Capataz con «criterio visual de Adam» y corporativo 38ad942 en producción

- Adam: «nadie quiere ver tablas de texto o texto de más… la gente es muy visual, información de calidad antes de
  cantidad, como artaproducciones.com o nexara.com.mx; el mapa está muy vacío» y «utiliza el capataz riguroso… hazlo más
  inteligente… y luego checa que llegue a casi 10 una página hiper profesional».
- Capataz (`C:\dev\scripts\capataz`, fuera de git; respaldo previo en `C:\dev\scripts\capataz-respaldo-20261212`):
  9 reglas nuevas solo para `landing` en `lib/criterio-visual.js` (umbrales en `lib/canon.mjs` → `CRITERIO_VISUAL`):
  texto-de-mas, tabla-de-texto, tarjeta-habladora, foto-agrisada/foto-sin-color, pantalla-sin-visual, contenedor-apretado,
  ilustracion-vacia, secciones-repetidas y escaparate-incompleto. Pruebas `prueba/criterio.html` y `criterio-ok.html`;
  suite completa en verde.
- Calibración contra nexara.com.mx y artaproducciones.com: quedaron sin graves del criterio (3–4 menores). Se corrigieron
  falsos positivos (lienzo decorativo aria-hidden, columnas que no son listas, renglones de tarjeta, banda de 1440 px en
  2K/ultrawide, pósters B/N, mosaico de fotos como imagen grande).
- Despliegue: solo `corporate`, desde 38ad942 (copia limpia de main). Respaldo en el Hetzner `rollback-20261212f`
  (= f5ec708462d0). Imagen nueva 5ae010dc3df4, sana, 6/6 rutas en 200.
- Capataz calibrado (6 rutas, landing, 11 anchos): 3 → 5.9 → **6.0/10**. Informe
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-12_1742\INFORME.md`. Quedan 3 graves texto-de-mas
  (/plataforma «Las piezas que sostienen la operación», /casos «Cuatro operaciones distintas…», /nosotros «Para qué
  existimos»), escaparate en teléfono horizontal 844, imagen-se-funde en la portada (360–430 y 1180) y menores de tarjetas
  habladoras y pantallas de puro texto.
- Pendiente: texto §2k para CAPATAZ-DISENO.md (lo agrega el hilo de la minuta) y seguir rondas hasta casi 10.


## 2026-12-14 · Mapas 3D de zonas por evento (segundo modo de venta, opcional)

- Adam: «que sean dos tipos… siempre entrada general, pero también podemos generar el tema de mapas y que se genere
  con AI… copiar el código [de Black Ticket] y luego perfeccionarlo… que sea de cada evento… y que opcional. En Feria
  es acceso general, entonces ahí no cuenta».
- El código base es de Adam: repo propio `AdamPark7014/BOLETERA-app` (remoto de `C:\dev\apps\BOLETERA-app`). Se
  copió su motor y su visor 3D y se adaptaron; nada dorado (dorado es de Black Ticket): negro y plata, color del evento.
- Commits en main: b674413 (shared: `event-seat-map.ts`, regla zona del mapa = `Offer.zone`, modo `metadata.saleMode`),
  97252df (venue-engine de BT + paquete nuevo `packages/venue-stage`), 90fbe68 (`event-zone-plan.ts`: teatro, arena,
  palenque, estadio y foro con zonas a la capacidad real y paleta análoga), 83f496d (api
  `ai-studio/events/:eventId/seat-map`: la IA acomoda las zonas, con respaldo heurístico; publicar crea el mapa del
  evento y pone `saleMode=map`), dd7f66b (web: sección «Elige tu zona», plano SVG sin saltos y 3D bajo demanda, cada zona
  lleva a `/boletos?zona=`), 8916f17 (admin: «Modo de venta» en Ajustes del evento), 9bfe893 (toque invisible por
  asiento: antes 7 de cada 10 clics en el 3D se perdían). El hilo de tiendas montó la sección en AutoHome (8e189fd) y
  la preselección de `/boletos?zona=` (f7c890a).
- Pruebas: shared 60/60, venue-engine 31/31 + smoke de zonas, api 5/5, tsc web y admin limpios, `next build` de web OK.
  Capataz de compra en local: arena 4/4 zonas y teatro 3/3 desde el 3D, la agotada nunca; la lista de zonas liga cada
  una a su compra; 1366, 390 y 360 sin scroll horizontal.
- Sin desplegar. La Feria sigue en acceso general (no se tocó).
- 14-12 (02:30–19:10 UTC) capataz en producción sobre prueba-noche (desde la PC de Adam, script
  `C:\dev\datos\capataz\experiencebt-mapas\capataz-mapa.cjs`). Arreglos: 4c6c6a9 (la general de pie al fondo
  quedaba fuera de muros y cámara; bandas a la medida del aforo), f15b861 (un evento todo de pie salía vacío en el
  3D), f58d00b (encuadre en 360 y pastilla oscura en los rótulos). Corrida con web 438b5c1: 0 problemas, toques del
  3D en VIP, Preferente y General, CLS ≤0.034 (`...\2026-12-141857\`). Falta desplegar f58d00b (solo web).
- 14-12 19:19 UTC Adam: «el mapa 3D de rock está super equis, no se parece en nada»; eligió «explanada al aire libre».
  2a24d4e + d63f7fd: forma `explanada` (campo ancho, sin muros ni techo, cielo, valla, food trucks y torres de luz),
  la IA la elige para festival/explanada/parque/aire libre y sale en «Modo de venta». Probado en local: 3D llega a las
  3 zonas, plano bien en 390. Falta desplegar api, web y admin y rearmar el mapa de prueba-noche con «Explanada».

## Pendientes vivos

Actualizado: 29-12-2026, 21:26. En producción 8dd40552 en API, panel, taquilla y tienda (regreso: 1ecb6d00).

- **(30-12) CentumPay no confirma el registro de sus avisos de pago** desde las 03:17 UTC; el sistema reintenta cada hora. Si sigue de día, preguntarle a CentumPay.

- **(29-12) Respaldo diario de la base:** instalado (cron 09:17 UTC, 7 copias) y probado: la copia local y la de `respaldo-offsite` se restauran completas (30-12 03:00 UTC). Falta: ver en `/var/log/ebt-respaldo.log` que corrió solo; confirmar si la corrida de fuera de las 16:00 UTC está activa; decidir con Adam respaldar cada hora antes del 15 de enero.
- **(29-12) Revisión general (dependencias, marcos, 413, tipos):** en producción desde las 18:53 UTC con 3c0c4c24; `sharp` 0.35.5 probado dentro del contenedor de la API y `frame-ancestors 'self'` visto en vivo en panel y taquilla. Quedan como están, por ahora: `nodemailer` 10, `zod` 4 y el registro de FICTI (Next 14).
- **(30-12) Taquilla sin internet, panel con la conexión cortada y contraseña nueva para el equipo ExperienceBT:** en producción con 8dd40552. Probar una venta sin internet con la impresora real.
- **(30-12) Asientos con el mismo nombre en una zona:** corregido y en producción con 8dd40552. Un mapa hecho antes se corrige al volver a crear sus boletos; prueba-noche ya tiene ventas y se queda como está.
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
- **(30-12) Apps (en TestFlight y Play interna van público 1.9.7 y equipo 1.8.7):** ver «De dónde llegan las compras» con una cuenta real; ver el widget en un teléfono; probar el login con código (el servidor ya lo pide desde 1ecb6d00) y, con cuentas reales, reenviar boletos y la fila virtual; mandar `batchId` en las cortesías cuando se despliegue la API que lo acepta (antes la rechaza). Para cuando Adam quiera, no pedírselo ahora: ensayar la apertura sola con fila, impresora con papel real, y probar puerta y compra completa en teléfonos reales.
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
- **(d) DNS de la feria:** HECHO 12-12 (taquilla/manager/acceso con HTTPS).
- **(e) Datos oficiales 2027:** hoy 22 abr al 9 may, venta abre 15 ene 2027. Precio por confirmar con la Feria (Adam, 28-12): en vivo $1 de prueba; $50 era solo el anterior. Confirmar fechas y precio, y cerrar
  acuerdo con el organizador antes de cobrar.
- **(f) Mercado Pago:** descartado por Adam el 13-12 22:04; la venta en línea de la Feria irá con CentumPay, ver (ab).
- **(g) Org demo FICTI:** HECHO 12-12 21:34 (archivada en admin, fuera de taquilla y venta; reversible). 13-12: con
  los 10,192 registros reales, marca FICTI y resumen de registro.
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
- **(k) Dominios automáticos:** HECHO 12-12. La plataforma crea subdominios en Cloudflare (`DNS_PROVIDER=cloudflare`).
- **(l) Deploy del 12-12:** HECHO (api, web, manager; seed con `allowReentry=false`).
- **(o) `/boletos` a 390 px:** HECHO 12-12 (hueco real 150 → 64 px, medido en navegador; el vacío de la captura larga es artefacto). Ficha y `/boletos` 10/10 en producción.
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
- **(r) Capataz de los login en producción:** HECHO 12-12 20:45 (admin y taquilla 10/10 automático y a ojo en producción).
- **(s) nexara.com.mx a Cloudflare:** HECHO 12-12 (zona activa; MX de M365, Zoho de `comercial.`, SPF y DMARC iguales en 1.1.1.1 y 8.8.8.8; nexara.com.mx y app. con HTTPS).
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

## 2026-12-12 (19:35–19:50 UTC) · Taquilla 10/10 en curso y suscripciones de GoDaddy

- **Taquilla, login al canon del capataz** (0754116): escala de 5 tamaños ≥12 px, rejilla de 4 px, bordes de campos
  3:1, controles 36 px con ratón y 44 px táctil, barra «instalar» fija abajo con espacio reservado, reloj con lugar
  reservado (sin salto) y oculto en teléfono, tarjeta arriba en teléfono, placeholder sin marca vieja. Capataz local
  3.4 → 7.9 → 8.9 (lo que queda es del modo dev: overlay de Next y API local). Pruebas 6/6, tsc limpio. Imagen
  compilada con `-ApiPublicBase ''` y subida al Hetzner; falta recrear el contenedor y medir en producción.
- **GoDaddy leído en el Chrome de Adam** (solo lectura): 20 buzones M365 con fechas (ver punto u). Adam eligió
  Microsoft 365 directo.
- **Error mío corregido:** el commit 1f0d2bb dejó `.ai/bitacora.md` vacío (git show falló por la conversión de rutas de
  Git Bash y se subió el archivo vacío). Restaurado en el commit siguiente desde 0754116 con las entradas nuevas.
- **Squarespace (fase 2, 19:55–20:00):** leído en el Chrome de Adam: acrobat.mx (DNS ya en Cloudflare, vence 24-04-2027),
  zynoratek.com (vence 10-04-2027) y cerhan.online (vence 26-12-2026). zynoratek.com: zona creada en Cloudflare con el
  comando que Adam permitió, 31 registros, comparación 23/23 iguales, NS asignados byron/kay; **nameservers sin cambiar**
  (los cambia Adam a mano en Squarespace). cerhan.online: Adam eligió dejarlo vencer; nada nuestro depende de él (el
  sitio ya no responde). Detalle en `C:\dev\archivo\inventario-dominios-2026-12-12.md`.
  La zona en espera de cerhan.online se borró de Cloudflare a las ≈20:05 (Adam: dejarlo vencer).

## 2026-12-12 (20:00–20:20 UTC) · Corporativo: portada nueva y fotos propias

- Adam: el logo y el login deben verse mucho más profesionales, sin palabras de más; la página pública debe parecerse en
  estructura al sitio de Arta (titular grande, mosaico de fotos, tarjeta destacada) con identidad negra y plata; usar a
  fondo los capataces y estándares de C:\dev. Correo en pausa.
- Portada en dos columnas (`apps/corporate/components/BrandHero.*`): titular cromado «La boletería detrás del show.»,
  mosaico de 3 fotos y boleto validado de muestra. Commits 107c58b y siguientes.
- Graves de la ronda 3 del capataz corregidos (9e61abf). Ronda 3 en producción: 3.4/10, informe en
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-12_1354\INFORME.md`.
- Fotos propias generadas en la PC de Adam (ComfyUI + Z-Image Turbo, Real-ESRGAN), commit 99caf72; se quitó el filtro azul
  de sec-acceso.
- Logo nuevo compartido con el hilo del login del admin; reglas de identidad escritas por el hilo de la minuta en
  `docs/IDENTIDAD-MARCA.md` y en CAPATAZ-DISENO.md §2j.
- Pendiente: desplegar `corporate`, correr el capataz y llevarlo a 10.

## 2026-12-12 (21:50) a 2026-12-13 (02:30 UTC) · Corporativo: criterio visual de Adam y capataz de 0 a 8.9

- Adam: nadie quiere tablas ni texto de más («calidad antes que cantidad», como artaproducciones.com y nexara.com.mx); el
  mapa estaba vacío (operamos en toda la República, sede en Puebla); hacer más inteligente al capataz y llegar a casi 10;
  libertad total de diseño e imágenes, predominando los plateados.
- Capataz (C:\dev\scripts\capataz, **no está en git**; respaldo en C:\dev\scripts\capataz-respaldo-20261212): 9 reglas de
  «criterio visual de Adam» (texto de más, tablas de texto, tarjetas habladoras, fotos agrisadas, pantallas de puro texto,
  contenedor apretado, ilustración vacía, secciones repetidas, escaparate), calibradas contra Arta y Nexara. Texto para la
  guía (§2k) entregado al hilo de la minuta.
- Corporativo, rondas 4 a 14 (commits 31667bd … ronda 14): /plataforma en 6 pasos horizontales y seguridad en mosaico,
  /casos sin tabla (dos tarjetas frente a frente, 4 casos en 2×2), mapa con retícula de cobertura nacional, servicios con
  fichas cortas en fila de 4, ritmo vertical 64/96 px, fotos con marco claro y srcset 720/1080/1440, íconos de línea
  plateados de 50 px, boleto bajo el mosaico en teléfono.
- Causa raíz de secciones «apretadas»: `.main li { max-width: 33rem }` en `app/layout.module.css` alcanzaba a las tarjetas;
  ahora solo aplica a `li` y `dd` sin clase.
- Imágenes propias nuevas (ComfyUI + Z-Image Turbo en la PC de Adam, commit 20b5978): arte-boletos-cromo, casos-teatro,
  casos-arena, nosotros-operacion, con WebP de 720/1080/1440.
- Notas del capataz en producción: 0 → 3.4 → 5.5 → 7.8 (canon viejo); con el criterio visual: 3 → 6.0 → 5.6 → 8.3 → 7.7 →
  7.8 → 8.9. Informes en `C:\dev\datos\capataz\experiencebt-corporativo\`. Respaldos de imagen en el servidor:
  `experiencebt-corporate:rollback-20261212` a `…k`.
- Commits sin Co-Authored-By desde 99caf72 (regla 9); f02afb4, 107c58b y 9e61abf sí lo traen.

## 2026-12-13 (03:20–04:55 UTC) · Corporativo: rondas 13 a 16 en producción, capataz 10/10

- Rondas desplegadas solo en `corporate` (build desde copia limpia de main, `push-images-to-hetzner.ps1`,
  `remote-recreate.sh corporate`, imagen verificada y smoke de las 6 rutas en 200):
  fadeee4 (8.9) → 20c6c1a (6.6: el correo del cierre se salía a 844) → 118cb43 (favicon `?v=boleto`, verificado 200 y
  boleto cromado) → e81988d (9.9: hueco de 351 px en /nosotros) → **8567b6c (10/10)**.
- Capataz calibrado, `--tipo landing --anchos todos`: 10/10, 0 bloqueos, 0 graves, 0 menores. Informe:
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-12_2250\INFORME.md`. El único «revisar»
  (texto-sobre-imagen del botón flotante «Contacto» a 1180) se revisó a ojo en /plataforma, /casos y /nosotros con 4
  posiciones de scroll: píldora oscura sólida con texto blanco, se lee sobre fotos y fondo; sin defecto.
- Imágenes nuevas (commit 20b5978): arte-boletos-cromo, casos-teatro, casos-arena y nosotros-operacion, generadas en la
  PC de Adam con ComfyUI + Z-Image Turbo (3 candidatas cada una) y Real-ESRGAN x4plus; JPG + WebP 720/1080/1440;
  CREDITOS.txt actualizado. En la arena se descartó la semilla con mantas de seudotexto; en la mesa de operación se
  suavizó el seudotexto de la interfaz.
- Respaldos de imagen en el servidor: `experiencebt-corporate:rollback-20261212k` (antes de fadeee4) y
  `rollback-20261213a` a `…d` (antes de 20c6c1a, 118cb43, e81988d y 8567b6c). Para volver:
  `docker tag experiencebt-corporate:rollback-20261213d experiencebt-corporate:latest` y `remote-recreate.sh corporate`.
- Pendiente: revisión a ojo de Adam; si quiere que la plata predomine más, el rojo de las butacas de casos-teatro
  puede desaturarse.

## 2026-12-13 (04:57–05:50 UTC) · App pública nativa de iOS y Android (hilo de la app pública)

- Adam (04:57 UTC): «Igual empieza a implementar la app pública… que sean nativas de iOS y de Android, que estén súper
  bien hechas y profesionales y que lleguen a 10». La web pública es de otro hilo; aquí no se tocó.
- Revisado antes de construir: cómo se hacen las apps de Nexara, Arta y Boletera y el capataz de apps (§2g/§2h).
- Hecho: `apps/mobile-public/` con Android (Kotlin, Compose, Material 3, Geist) e iOS (SwiftUI, iOS 17, XcodeGen),
  id `mx.experiencebt.boletos`, separada de la app de operación. Cuatro pestañas: Inicio, Comprar, Mis boletos, Info;
  boleto con QR a pantalla completa sin señal; pago en Mercado Pago dentro de la app; claro por omisión y oscuro.
  Consume la API real de la feria (precio $50, venta cerrada hasta el 15 ene 2027: muestra cuenta regresiva y «Recordármelo»).
- Verificado: `gradlew testDebugUnitTest assembleDebug` en verde; rondas 1 y 2 del capataz a ojo en emulador con datos
  de producción, claro y oscuro (≈ 9/10). iOS: comprobación estática sin problemas; compilación real en el flujo nuevo
  `.github/workflows/mobile-public.yml` (Android + iOS).
- Pendiente: ver pendiente (z). Restos de pumpkin en `apps/web/lib/event-config.ts` (notado, no tocado: es de la web).
- Paridad: Web no aplica (otro hilo) · API sin cambios · Android hecho · iOS escrito, falta su compilación en CI.

## 2026-12-13 (06:54–07:30 UTC) · Repo público, CI verde y limpieza de contraseñas

- Adam hizo público el repo (06:54: «ya te hice repo publico apra que compiles las apps»). Antes se escaneó todo el
  historial (gitleaks + `blobs.py`/`deep.py`): sin llaves; sí contraseñas de demo y seeds viejos, correos reales de
  una prueba de registros e IP del servidor, solo en historial salvo el smoke del panel demo.
- Producción: de 5 cuentas, las 2 del panel demo (`admin@`/`promotor@demo.experiencebt.com.mx`) usaban la contraseña
  expuesta; cambiada (nueva en `C:\dev\secrets\experiencebt\panel-demo.txt`). La de los seeds viejos no la usa nadie.
- `.ai/_smoke_accesos_panel.mjs` lee las contraseñas de variables (9726150). El código actual ya no trae contraseñas.
- CI de la app pública: Android sin `setup-android` (fallaba el sdkmanager), iOS con capturas en el simulador
  (`-pestana`, `-boleto`, `-apariencia` como argumentos de lanzamiento en DEBUG). Corrida 49079382376 verde.
- Regla general nueva (Adam 06:55: «que suban los seeders por otro medio pero nunca por github al server»): regla 10 del
  contrato en CORE-RULES, AGENT-POLICY, ~/.claude/CLAUDE.md, ~/.codex/AGENTS.md y regla de Cursor; guía
  `C:\dev\scripts\ai-os\SEEDERS-FUERA-DE-GITHUB.md`.
- Pendiente: pasar los datos de `seed.ts`, `seed-feria.ts` y `seed-demo-client.ts` a `C:\dev\secrets\seeders\experiencebt`;
  decisión de Adam sobre reescribir el historial (forzar push con los demás hilos en pausa).

## 2026-12-13 (05:10–07:20 UTC) · Corporativo ronda 17 (pase de celular) y capataz de celular

- Adam: «siento que la web en móvil aún no merece un diez» (el capataz daba 10/10 a la ronda 16).
- Ronda 17, commit 1f1e354 (cambios en teléfono): fichas de servicio por botón, tipos de evento en 4×2 con Festivales,
  capas en renglones, piezas de plataforma en 2×3, pie corto, márgenes laterales de 20 px y BT en plata clara.
- Despliegue solo de `corporate`: build desde copia limpia de main, `push-images-to-hetzner.ps1`,
  `remote-recreate.sh corporate`; imagen 8433ef69e072 igual en el servidor, sana, 6 rutas en 200. Respaldo:
  `experiencebt-corporate:rollback-20261213e` (ae0922144746 = ronda 16). Para volver: `docker tag
  experiencebt-corporate:rollback-20261213e experiencebt-corporate:latest` y `bash scripts/remote-recreate.sh corporate`.
- Capataz (C:\dev\scripts\capataz, fuera de git; respaldo previo en C:\dev\scripts\capataz-respaldo-20261213): pase de
  celular, solo a ≤ 480 px, en `lib/criterio-visual.js` §10 con umbrales en `lib/canon.mjs`: franja-vacia-arriba (grave,
  > 96 px), fila-huerfana, margen-lateral-desparejo (cuenta el borde de tarjetas y viñetas), listas-seguidas,
  pagina-larga (> 8 pantallas), pie-largo (> 1.5 pantallas), etiqueta-repetida, signo-suelto (menores) y enlace-partido
  (grave). Caso sembrado `prueba/criterio-movil.html`; suite PRUEBA OK (las 9 detectadas, 0 falsos en criterio-ok.html,
  no corre a 1366). Calibración: nexara.com.mx y artaproducciones.com quedan con 3–5 menores reales cada una (rejilla
  de 5 en filas de 2, 15 pantallas de alto, pie de 1.6–1.8 pantallas).
- Nota en producción (ronda 17, 6 páginas × 11 anchos, sin ventana): **7.1/10**, ninguna regla nueva falla. Lo que
  resta viene de reglas que ya existían, sobre piezas nuevas de la ronda 17: 9 objetivos-pegados (pestañas
  «Incluye / Para quién / Arranque / No incluye» de /servicios a 4 px, 360–430), sin-respuesta-al-presionar
  (button.m940zW_tab), cuerpo de 18 px en / contra 15 en las demás (grave), controles de 64 px en /servicios contra 47
  (menor) y una pantalla de texto en /plataforma@390. Informe:
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-13_0011\INFORME.md`.
- La ronda 16 con las reglas nuevas (medida en local): ≈ 8.1 — franja vacía arriba (126 px en /, 99 en las demás),
  enlace de WhatsApp partido en /contacto, etiqueta «Casos de uso» repetida, fila huérfana de 7 tipos, márgenes de 16 px y
  páginas de 8.7 pantallas; la ronda 17 corrigió todo eso.

## 2026-12-13 (07:16–07:45 UTC) · Corporativo ronda 18 en producción: 9.7/10

- Commit ff59ae2: pestañas de /servicios a 8 px entre sí, 48 px de alto y con :active; texto de los tres momentos de la
  portada a 15 px en celular; monedas de 52 px en los seis pasos de /plataforma.
- Despliegue solo de `corporate` (Docker Desktop de la PC estaba apagado: se relanzó, sin Reset): imagen d1e262ff9d85
  igual en el servidor, sana, 6 rutas en 200. El renombre pumpkin → experiencebt-* (53ba9e2) no toca a corporate.
- Capataz con pase de celular, 6 páginas × 11 anchos, sin ventana: **9.7/10**, 0 bloqueos, 0 graves, 1 menor
  (movil-pantalla-sin-visual, /servicios@430, pantalla 4). Ya no hay inconsistente-entre-paginas: cuerpo de 15 px en las
  6 páginas a 360/390/430; controles 44–50 px. Informe:
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-13_0119\INFORME.md`.
- Respaldos de corporate (regla de Adam del 13-12: máximo 2 por parte): en el servidor quedan solo
  `experiencebt-corporate:rollback-20261213f` (8433ef69e072 = ronda 17) y `rollback-20261213e` (ae0922144746 = ronda 16);
  las etiquetas viejas (20261212…, 20261213a–d) ya no estaban. Para volver a la ronda 17: `docker tag
  experiencebt-corporate:rollback-20261213f experiencebt-corporate:latest` y `cd /opt/experiencebt && bash
  scripts/remote-recreate.sh corporate`.

## 2026-12-13 (07:40–07:58 UTC) · Corporativo ronda 19 en producción: 10/10 con el pase de celular

- Commit aefa8be: la sección «Base común» de /servicios lleva un ícono de línea de 50 px por pieza (quita la última
  pantalla de puro texto, /servicios@430).
- Docker Desktop de la PC no arrancaba («unable to start»): se destrabó con
  `pwsh -NoProfile -File C:\dev\scripts\mantenimiento\docker-destrabar.ps1` desde una terminal real (sin Reset).
- Despliegue solo de `corporate`: imagen b966369767a8 igual en el servidor, sana, 6 rutas en 200. Ningún otro
  contenedor tocado (el worker tampoco).
- Capataz con pase de celular, 6 páginas × 11 anchos, sin ventana: **10/10**, 0 bloqueos, 0 graves, 0 menores; el único
  «revisar» es el botón flotante «Contacto» a 1180 (ya revisado a ojo en la ronda 16: píldora oscura sólida, se lee).
  Revisión a ojo de /servicios a 430: «Base común» con 4 íconos de línea, limpio. Informe:
  `C:\dev\datos\capataz\experiencebt-corporativo\2026-12-13_0152\INFORME.md`.
- Respaldos de corporate (máximo 2 por parte, regla de Adam del 13-12): se borró `rollback-20261213e` (ningún
  contenedor la usaba); quedan `experiencebt-corporate:rollback-20261213g` (d1e262ff9d85 = ronda 18) y
  `rollback-20261213f` (8433ef69e072 = ronda 17). Para volver a la ronda 18: `docker tag
  experiencebt-corporate:rollback-20261213g experiencebt-corporate:latest` y `cd /opt/experiencebt && bash
  scripts/remote-recreate.sh corporate`.

## 2026-12-16 20:10–21:00 UTC (claude-code, nube): Palco4 vs ExperienceBT y fase 1 «Venta y compra»

- Recorrido de solo lectura del backoffice de Palco4 (palco4.newticket.com.mx, versión v25.12.237) en el Chrome de
  Adam con su sesión de Gerente. Hallazgo: Black Ticket corre sobre Palco4 (136 eventos con promotor BLACK TICKET).
  No se guardó ni creó nada allá. Comparativo y plan en 7 fases: https://claude.ai/artifact/FmbwuedquF8h6S61vZVoB6 ;
  notas crudas (42 interfaces DWR, informes, canales) en project files `palco4/notas-crudas.md`.
- Fase 1 en main, sin desplegar (no necesita migración; vive en `Event.metadata.saleSettings`):
  `packages/shared/src/sale-settings.ts` (regla única + 79 pruebas en verde), API `GET/PUT
  /events/manage/:eventId/sale-settings`, la orden respeta estado de venta en línea y topes por compra y por correo
  (`orders.service.ts` `assertSaleSettingsAllow`; taquilla y admin no se cierran por estado), discovery manda
  `sale.message`, `sale.countdownTo` y `storefront` (SEO, píxeles, términos), tienda `events/[slug]` con píxeles
  (`components/storefront/TrackingPixels.tsx`), meta descripción y términos; panel Ventas → «Venta y compra»
  (`components/event-workspace/SaleSettingsPanel.tsx`).
- Pendiente: datos y preguntas por boleto se guardan pero el checkout aún no los pide (fase 1b); píxeles solo en
  `events/[slug]`, falta la portada por tenant (`components/auto`); no visto en navegador ni pasado por capataz.
- tsc de api, admin y web sin errores nuevos (los 24 de `*.spec.ts` ya estaban).

- 21:00–21:30 UTC, fase 1B: el checkout en línea pide nombre del titular, INE o pasaporte y hasta 2 preguntas por
  boleto cuando el evento lo pide (`apps/web/app/checkout/AttendeeFields.tsx`, consulta pública
  `GET /discovery/checkout-fields/:idOrSlug`). El API los revisa con la misma regla (`validateAttendees`), los guarda en
  `Order.attendees` y pone el nombre del titular en cada boleto. **Migración aditiva nueva**
  `20261216210000_order_attendees`: el despliegue de api necesita `prisma migrate deploy`. Verificar correo sigue
  pendiente. 82 pruebas de shared en verde; tsc de api, admin y web sin errores nuevos; no visto en navegador.
- Ideas de eficiencia (duplicar evento, funciones en una frase, semáforo «listo para vender», cortesías por lista,
  códigos en una frase, buscador universal, cambios masivos, corte explicado, liquidación sola) agregadas al documento.
- 21:30–21:50 UTC: «Duplicar en otra fecha» (idea 1 del documento). API `POST /events/manage/:eventId/duplicate`
  {startDate, title?}: copia zonas, precios, fases, página y ajustes de venta, recorre todas las fechas lo mismo y deja
  el nuevo evento en DRAFT; no copia boletos, ventas ni campañas con códigos. Lógica pura en
  `event-management/event-duplicate.ts` (3 pruebas en verde). Panel: Configuración → General → «Duplicar en otra
  fecha» (`DuplicateEventPanel.tsx`). Sin migración. No visto en navegador.
- 22:00–23:00 UTC: «Cortesías por lista» (idea 4). Se pega la lista (de Excel o escrita: nombre, correo y cantidad en
  cualquier orden, separada por coma, punto y coma, tabulador o `|`); se ve en vivo cuántas personas y boletos salen,
  los errores por renglón y si alcanza el cupo, y se confirma en dos pasos. API `POST /events/manage/:eventId/comps`
  {offerId, list, reason?, dryRun?} (`apps/api/src/modules/comps`), cada persona recibe una orden de cortesía con su
  nombre en el boleto y llave de idempotencia; si un renglón falla los demás siguen y en el panel quedan solo los que
  fallaron. Regla compartida `packages/shared/src/comp-list.ts` (máx. 200 personas, 10 boletos c/u). Panel:
  Configuración → «Cortesías» (`CompsPanel.tsx`). Sin migración. Envío por WhatsApp pendiente (solo correo).
- Ajustes: los topes de boletos ya no aplican a cortesías y se revisan antes que los datos del titular; órdenes sin
  datos de titular (taquilla, cortesías) guardan `attendees` vacío; duplicar un evento «Agotado» lo regresa a
  «Automático» con aviso.
- Probado contra Postgres local con el API compilado: ajustes de venta (400 con errores, normaliza IDs), cortesías
  (simulación y envío real, también con el evento agotado), duplicar, venta web bloqueada si está agotado, titular
  obligatorio y tope por compra. 86 pruebas de shared y 4 de duplicar en verde; tsc sin errores nuevos. Panel de
  cortesías y «Venta y compra» vistos en navegador (escritorio y 390 px). Falta capataz. Nada desplegado.
- 21:26–21:52 UTC (claude-code, PC de Adam): **despliegue a producción de main c6bcc73** por el «súbelo» de Adam
  (21:25 UTC, en respuesta a «Las cortesías por lista ya están en main, sin subir»).
  - Respaldo `/opt/experiencebt/backups/ebt-db-20261216-2127-predeploy-b.dump` (54 tablas, md5 fc2fb634…), copia en
    `C:\dev\datos\respaldos-experiencebt\20261216-b\`. Imágenes que corrían (api/admin/web f9085d9, taquilla dc64951)
    etiquetadas `rollback-20261216b`.
  - Migraciones aplicadas 21:28 UTC: `20261216120000_station_credentials` y `20261216210000_order_attendees` (solo crean
    tabla y columna; eran las únicas pendientes).
  - api f099cc0ade74, admin ac88e9c1b7b5, web 020808bcd4ec, taquilla e475381fbcb9, todas de c6bcc73, arriba 21:47 UTC.
  - Revisado: health 200, admin /login 200 (claro y oscuro), feriapuebla / y /boletos 200, payasos /, /evento y /boletos
    200, experiencebt.com.mx 200, taquilla /login 200 y cambia de tema, `/taquilla/events` 401 sin sesión y el código
    corriendo trae `hasSeatMap`. Logs sin 5xx en los primeros minutos.
  - Disco del servidor al 97 % tras subir: borré solo las imágenes `rollback-20261215`; queda en 94 %. Hace falta limpiar.
  - Regresar un servicio: `docker tag experiencebt-<s>:rollback-20261216b experiencebt-<s>:latest` y
    `bash scripts/remote-recreate.sh <servicio>`.
