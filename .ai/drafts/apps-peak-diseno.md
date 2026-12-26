# Apps móviles: rediseño y eficiencia (26-12-2026)

Pedido de Adam: «Todo está aún muy feo y poco ineficiente, entonces trata de llevarlo a su peak».
Maqueta: `.ai/maquetas/maqueta-10-apps-claro.jpg` y `-oscuro.jpg`. iPhone y Android quedan iguales en orden, textos y medidas.

## Lenguaje (las cuatro apps)
1. **Fondo blanco (oscuro: 0A0B0D), no gris con tarjetas.** Secciones planas separadas por espacio y una línea de 1 px. Nada de sombra salvo el boleto. Borde de 1 px solo donde se agrupan campos o filas que se tocan. No hay tarjeta dentro de tarjeta.
2. **El arte manda.** Donde hay evento, su foto va a sangre bajo la barra de estado, con botones redondos oscuros de 44 encima.
3. **Un solo color de acción por pantalla.** Verde a azul en ExperienceBT y equipo; color del cliente dentro de su evento. Lo elegido se marca con tinta (borde de 2.5 o relleno negro/blanco), nunca con rojo ni violeta. Fuera el héroe morado de equipo: la cifra grande va en tinta.
4. **Íconos 3D solo en categorías, lanzadores de módulo y pantallas vacías.** En filas, barras y formularios, ícono de línea de un color.
5. **Barra inferior** acoplada, 4 o 5 pestañas, íconos de línea y pastilla de cromo en la activa. Nunca tapa contenido.
6. **Encabezado de una línea.** Sin subtítulo que repita, sin renglón de estado si todo está bien (solo se avisa cuando falla).
7. Texto de apoyo solo si ayuda a decidir. Mínimo 13. Zona táctil mínima 44/48. Letra grande del sistema sin cortes.
8. Movimiento corto (150 a 250 ms), con respeto a «reducir movimiento». Vibración ligera al sumar, elegir lugar y cobrar.
9. Fuera los avisos de relleno («Boletos oficiales», «Pago seguro»).

## Público
- **Inicio:** título corto, franja del próximo boleto (abre el QR en un toque), cartel grande, categorías y carriles. El cartel lleva «Desde $X», no botón.
- **Evento:** foto a sangre + hoja con nombre, fecha, lugar. **Los boletos se eligen aquí mismo.** Admisión general: evento → pagar (desaparece la página Comprar intermedia). La barra inferior muestra el total final.
- **Lugares numerados:** una sola pantalla con vista, zonas en pastillas y plano. Al entrar ya están elegidos los mejores lugares juntos; tocar otros los cambia. Letra de fila y escenario siempre a la vista; tomados casi invisibles. Recorrer en 3D queda a un toque.
- **Precio:** siempre con cargos cuando la API ya dé el dato (cotización); si no se sabe todavía, se dice «más cargos». Nunca se inventa.
- **Pagar:** nombre y correo ya puestos (cuenta o última compra), código plegado, total en el botón.
- **Mis boletos:** con un solo próximo evento el QR se ve sin abrir nada. Funciona sin red. El boleto abierto conserva QR dinámico, brillo y aviso de capturas.

## Equipo
- **Escanear:** abre en cámara a pantalla completa. Arriba una pastilla «zona · Entrada», que abre una hoja para cambiarla. Zona recordada por evento; si hay varias y ninguna guardada, la hoja sale sobre la cámara. Abajo: dentro, aforo, teclear, historial.
- **Lectura continua:** el veredicto ya no apaga la lectura. Válido: marco y tarjeta verdes ~700 ms; rechazo: rojo hasta 2.5 s. En ambos casos **el siguiente código distinto se acepta de inmediato** y reemplaza el veredicto. El mismo código sigue filtrado 2 s. Una petición a la vez salvo que ya haya respuesta; nunca dos veredictos cruzados. Cola sin red e idempotencia intactas.
- **Taquilla:** todo en una pantalla: boleto, cantidad, forma de pago, recibido y cambio, Cobrar. «Exacto» viene elegido. «Otro» abre el teclado. El apartado se pide al cobrar o en segundo plano, sin pantalla extra. Al terminar: folio, cambio, imprimir y «Nueva venta».
- **Evento y Plataforma:** foto a sangre, cifra, gráfica, dos acciones y filas. Menú y resumen se funden en una sola pantalla.

## Velocidad
- Imágenes decodificadas al tamaño en que se ven, en memoria y disco, fuera del hilo principal; una sola descarga por dirección.
- Pantalla con lo guardado al instante y red en segundo plano; adelantar el detalle del evento al tocar.
- Listas perezosas con llaves estables; sin lecturas de estado que recompongan la pantalla entera; relojes aislados.
- Fuera las esperas fijas (450 ms): encadenar con el cierre real de la hoja.
- Android: perfil de arranque / profileinstaller si cabe sin emulador nuevo.

## No se toca
Contratos de la API, QR dinámico, cobro, cola sin red, permisos por rol, configuración por cliente y build de la Feria.
