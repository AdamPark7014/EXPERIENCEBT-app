# App pública (comprador) · ronda 6: jerarquía de app nativa y QR dinámico

Adam (20-12-2026): «La UI/UX de teléfonos y jerarquía visual de un móvil nativo app tiene un 2 de 10… utiliza
múltiples capataces». Meta: que se sienta como Wallet/Ticketmaster/AXS, no como una página web metida en un teléfono.

## Diagnóstico de la ronda 5 (capturas `C:\dev\datos\capataz\experiencebt-app-publica\r5\`)

1. **Arcoíris por pestaña** (rosa, ámbar, turquesa, lavanda) en raya del título, pastilla activa y acentos: cada pantalla
   parece de otra app. «Cromo y escenario» (web y panel) es monocromo con el cromo como único brillo.
2. **Todo pesa lo mismo.** Inicio: «Recordármelo» y «Ver precios» son dos botones gemelos de cápsula plateada; ninguno
   es el primario. Comprar: aviso de venta con su propio botón + tarjeta de precio + barra inferior con otro botón
   deshabilitado: tres llamados a la acción.
3. **Tarjetas dentro de tarjetas y bordes en todo.** Filas de lista con borde, tarjeta con borde, botón con borde.
4. **Tipografía sin escala.** Título del héroe «Feria de Puebla» negrita y «2027» delgado en otra línea; 6–7 tamaños
   por pantalla; datos (fechas, folios, cuenta regresiva) en la misma letra que el texto.
5. **Insignia «1» roja** en Mis boletos siempre, incluso estando en esa pestaña: ruido.
6. **El QR del boleto es fijo**, y desde el 19-12 los boletos en línea **solo entran con QR dinámico** (API
   `GET /api/v1/orders/:publicId/passes?token=…`). La app hoy deja al comprador en la puerta con un QR que el torniquete
   rechaza. Es el bloqueo n.º 1.

## Canon de la ronda 6 (las dos plataformas igual)

**Tema.** Claro por omisión (regla de Adam para sus apps); oscuro y «sistema» desde Info. El oscuro es «negro de sala».

**Color.** Neutros: fondo, superficie, superficie elevada, línea, texto, texto apagado. Un solo acento de marca de la
Feria: **rosa mexicano** (`#E6007E` en claro, `#FF3FA4` en oscuro) solo para el botón primario de cada pantalla y el
foco. Verde (`exito`) solo para «Válido / a la venta». Cromo (degradado plata del logo) solo para: nombre del evento en
el pase, el filo del pase, la marca. Se quitan los colores por sección (raya de título, pastilla de pestaña, íconos de
color pastel). Íconos de filas en tinta, sobre círculo neutro.

**Tipografía** (OFL, de `github.com/google/fonts`, se reemplaza Geist):
- Inter Tight 800 para titulares (título grande de pantalla 34, héroe 40–44, tracking −2 %).
- Inter 400/500/600 para todo el texto (cuerpo 16, secundario 14 mínimo, etiqueta 13 en mayúsculas con +6 %).
- JetBrains Mono 500 para datos: fechas cortas, folio, orden, cuenta regresiva, «cambia en 12 s», precios del total.
- Máximo 4 tamaños por pantalla. Nada bajo 13. Respeta la letra del sistema hasta 2.0 sin partir palabras.

**Espacio y forma.** Escala 4/8/12/16/24/32. Márgenes laterales 20. Radios 12 (filas, campos), 16 (tarjetas), 24
(pase y héroe), cápsula solo en botones. Sin bordes en tarjetas sobre fondo: separa por superficie y sombra suave en
claro; en oscuro, superficie más clara y línea 1 px al 8 %. Listas agrupadas tipo «Ajustes» (una superficie, divisores
con sangría), nunca filas con borde propio.

**Botones.** Un primario por pantalla: relleno rosa, texto blanco, alto 52, ancho completo. Secundario: tonal neutro
(superficie elevada, texto tinta). Terciario: texto. Objetivos ≥ 48 dp/pt. Estado presionado visible (escala 0.98 o
capa) y háptico ligero en primarios.

**Barra inferior.** Monocroma: activo en tinta con indicador neutro (Android: pastilla `superficie2`; iOS: barra
flotante con el activo en tinta), inactivos en apagado. Sin insignia numérica: un punto rosa solo cuando hay un boleto
nuevo sin abrir, y desaparece al abrir Mis boletos.

**Movimiento.** Transiciones cortas (180–240 ms), respeta movimiento reducido.

## Pantallas

**Inicio.** Encabezado de marca compacto (boleto 3D 28 + «ExperienceBT»). Si el comprador ya tiene boletos, primero
una tarjeta «Tu acceso» (pase miniatura, «Abrir QR» primario) arriba del héroe. Héroe: foto, fecha en mono, «Feria de
Puebla 2027» en un solo bloque Inter Tight 800 (el año no cambia de peso), cuenta regresiva en mono sobre vidrio. Debajo,
**un** primario: «Comprar boletos» si la venta está abierta, «Avisarme cuando abra» si no; «Ver precios» pasa a botón de
texto. Luego «Qué vivir» y «En la feria» como carruseles/listas limpias.

**Comprar.** Título grande. Si la venta está cerrada: una franja informativa (ícono reloj, «La venta abre el 15 de enero,
10:00», sin botón propio). Tarjeta del boleto (cromo sutil está bien, es el producto), beneficios con palomitas en tinta,
selector de cantidad con botones de 48. Barra inferior fija: total en mono a la izquierda, primario a la derecha
(«Pagar $N» abierto; «Avisarme» cerrado, que agenda en calendario). Nada de primario deshabilitado gris como único
llamado.

**Mis boletos.** Título grande + «Agregar» como botón de texto/ícono en la barra superior. Pase tipo Wallet por orden
(foto, nombre en cromo, fecha en mono, «2 accesos», chip verde «QR dinámico listo» o gris «Sin descargar»). Debajo,
lista agrupada «Para el día de la feria».

**Boleto abierto (QR dinámico).** Pantalla completa, brillo al máximo. Pase: cabecera con foto y nombre; tipo de acceso
y «Acceso 1 de 2»; QR grande (≥ 240 dp, quiet zone blanca siempre, también en oscuro); debajo, **reloj en vivo con
segundos** (contra capturas) y barra/anillo «Cambia en N s»; folio y orden en mono; estado «Usado» tachado si la API lo
dice. Paginador entre accesos. Texto de ayuda corto: «Funciona sin señal. No sirven capturas: el código cambia cada
15 s.»

**Info.** Lista agrupada: Cómo llegar (tarjeta con foto + «Abrir en Mapas» tonal), Fechas y horario (filas con dato en
mono), Preguntas (acordeón sin bordes por fila), Apariencia (segmentado Claro/Oscuro/Sistema), Ayuda.

## QR dinámico (receta de la API, igual que `apps/web/lib/dynamic-qr.ts`)

- `GET {api}/orders/{publicId}/passes?token={token}` → `{ publicId, eventTitle?, startsAt?, rotationSeconds,
  serverTime, algorithm, passes: [{ ticketId, eventId, key, status, section?, row?, seatNumber? }] }`.
- Desfase de reloj: `offset = serverTime − ahoraLocal` al recibir; guardarlo con la copia.
- `w = floor((ahoraLocal + offset) / (rotationSeconds·1000))`.
- `sig = hex(HMAC-SHA256(llave = UTF-8 de key, msj = "${ticketId}:${eventId}:${w}"))` primeros 32 caracteres.
- QR = `{"t":"<ticketId>","e":"<eventId>","s":"<sig>","v":2}` (JSON compacto, en ese orden).
- Guardar la respuesta en el almacenamiento local de la cartera (cifrado si ya lo está) para abrir sin señal; al abrir
  el boleto y al volver a primer plano, refrescar en segundo plano si hay red. Si nunca se descargó: estado «Conéctate
  una vez para activar tu QR» con botón reintentar; nunca mostrar el QR fijo viejo como si sirviera.
- Prueba unitaria con un vector fijo (key, ticketId, eventId, w → sig esperado) calculado con la misma receta.
