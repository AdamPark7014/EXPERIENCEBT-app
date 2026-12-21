package mx.experiencebt.boletos.ui.tickets

import android.util.Patterns
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.TimerOff
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Asistente
import mx.experiencebt.boletos.data.CamposCompra
import mx.experiencebt.boletos.data.Codigo
import mx.experiencebt.boletos.data.FaseApartado
import mx.experiencebt.boletos.data.LectorMapa
import mx.experiencebt.boletos.data.RelojApartado
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.EstadoApartado
import mx.experiencebt.boletos.ui.EstadoPromo
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.components.BotonCalendario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.TextoHoja
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.FormaBoleto
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.Perforacion
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.sinCortes
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** La fecha de apertura se dice en la hora de Puebla, sin importar la zona del teléfono: «15 de enero, 10:00». */
private val ZonaEvento: ZoneId = ZoneId.of("America/Mexico_City")
private val FormatoApertura: DateTimeFormatter = DateTimeFormatter.ofPattern("d 'de' MMMM, HH:mm", Locale.forLanguageTag("es-MX"))

/** Tinta del boleto sobre el cromo plata (tema claro; también el ícono de los botones de cantidad en oscuro). */
private val TintaBoleto = Color(0xFF07080A)
private val TintaBoletoSuave = Color(0xFF2A2F36)

/** Tinta del boleto sobre cromo grafito (tema oscuro). */
private val TintaGrafito = Color(0xFFF4F6F8)
private val TintaGrafitoSuave = Color(0xFFB9C0C9)

/**
 * Comprar: título grande, franja informativa si la venta está cerrada (sin botón propio), la tarjeta del boleto con
 * cantidad, y una barra fija abajo con el total en mono y el único primario («Pagar $N» o «Avisarme»).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaBoletos(modelo: AppModelo, verBoleto: (String) -> Unit, cerrar: (() -> Unit)? = null) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val campos by modelo.campos.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    val oferta: Oferta? = listo?.evento?.ofertas?.firstOrNull { it.disponible }
    val abierta = listo?.ventaAbierta == true
    val cotizacion by modelo.cotizacion.collectAsStateWithLifecycle()
    val fila by modelo.fila.collectAsStateWithLifecycle()
    val abrirHoja by modelo.abrirHoja.collectAsStateWithLifecycle()
    val apartado by modelo.apartado.collectAsStateWithLifecycle()
    val promo by modelo.promo.collectAsStateWithLifecycle()
    val mapaCrudo by modelo.mapa.collectAsStateWithLifecycle()
    var cantidad by rememberSaveable { mutableIntStateOf(modelo.cotizacion.value.cantidad.coerceAtLeast(1)) }
    var hoja by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla == "datos-asistentes") }
    var pagoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Total de la API para la cantidad actual; null mientras carga o si nunca se pudo calcular (ronda 8 §4.1).
    val desglose = cotizacion.desglose?.takeIf { it.cantidad == cantidad }

    // Compra genérica (ronda 9 §1.6): varias ofertas, datos por boleto u otro evento que no es el principal. La
    // Feria (una oferta, sin datos por boleto) sigue con su tarjeta de boleto de siempre.
    val principal = modelo.activoEsPrincipal
    val generico = listo != null &&
        (listo.evento.ofertas.count { it.disponible } > 1 || campos.pideAsistentes || !principal || listo.evento.extra.modoMapa)
    // Mapa de zonas (§2.1): solo si el evento vende por mapa y alguna zona está ligada a un boleto; si no, la lista.
    val mapa = remember(mapaCrudo, listo?.evento?.ofertas) {
        if (listo?.evento?.extra?.modoMapa == true) LectorMapa.leer(mapaCrudo, listo.evento.ofertas) else null
    }
    val butacas by modelo.butacas.collectAsStateWithLifecycle()
    // Preventa con código (§2.4): el código es el primer paso; sin él no se paga.
    val pideCodigo = listo?.evento?.pideCodigo == true
    val codigoListo = !pideCodigo || modelo.codigoVenta != null
    val tope = modelo.topePorCompra()
    var carrito by remember(listo?.evento?.id) { mutableStateOf(carritoInicial(listo, modelo.cotizacion.value.carrito)) }
    val enCarrito = carrito.values.sum()
    val desgloseCarrito = cotizacion.desglose?.takeIf { cotizacion.carrito == carrito.filterValues { it > 0 } && it.cantidad == enCarrito }
    val total = if (generico) desgloseCarrito else desglose
    val webEvento = if (principal) c.web else "https://${modelo.eventoHost}"
    val hojaLista = if (generico) enCarrito > 0 && listo != null else oferta != null
    // Lo que se aparta al abrir la hoja de datos.
    val carritoCompra = if (generico) carrito.filterValues { it > 0 } else oferta?.let { mapOf(it.id to cantidad) }.orEmpty()

    LaunchedEffect(cantidad, oferta?.id, listo?.evento?.id, generico) {
        if (oferta != null && !generico) modelo.cotizar(cantidad)
    }
    LaunchedEffect(carrito, generico) {
        if (generico) modelo.cotizarCarrito(carrito)
    }
    // Turno de la fila (o evento sin fila): se abre la hoja de datos.
    LaunchedEffect(abrirHoja) {
        if (abrirHoja) {
            hoja = true
            modelo.hojaAbierta()
        }
    }
    // Apartado con reloj (§2.3): se aparta al abrir la hoja de datos.
    LaunchedEffect(hoja, hojaLista) {
        if (hoja && hojaLista) modelo.apartar(carritoCompra)
    }
    // El apartado se perdió (venció, se pagó o falló): la hoja de datos se cierra.
    var huboApartado by remember { mutableStateOf(false) }
    LaunchedEffect(apartado) {
        when (apartado) {
            EstadoApartado.Pidiendo, is EstadoApartado.Listo -> huboApartado = true
            else -> if (huboApartado) {
                huboApartado = false
                hoja = false
            }
        }
    }
    // Salir de la compra (otra pestaña, volver) suelta el apartado; girar o cambiar de tema no.
    DisposableEffect(Unit) {
        onDispose { if (actividad(ctx)?.isChangingConfigurations != true) modelo.soltarApartado() }
    }
    // Disponibilidad de las zonas mientras se ve el mapa: sondeo de 10 s (respaldo del SSE de la web).
    LaunchedEffect(mapa != null, listo?.evento?.id) {
        if (mapa != null) {
            while (true) {
                delay(10_000)
                modelo.refrescarDisponibilidad()
            }
        }
    }
    // La fila tapa la pantalla: la hoja se cierra para no quedar debajo.
    LaunchedEffect(fila) {
        if (fila !is PasoFila.Fuera) hoja = false
    }

    // El cobro se abre en la pestaña del sistema; al volver a la app revisamos el pago.
    LaunchedEffect(compra) {
        val c2 = compra
        // «El total cambió»: la hoja de datos se cierra para no quedar debajo de la pregunta.
        if (c2 is Compra.TotalCambio) hoja = false
        if (c2 is Compra.EnPago && pagoAbierto != c2.publicId) {
            pagoAbierto = c2.publicId
            hoja = false
            Acciones.abrirWeb(ctx, c2.url)
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        val c2 = compra
        if (c2 is Compra.EnPago && pagoAbierto == c2.publicId) modelo.revisar(c2.publicId)
    }

    Box(Modifier.fillMaxSize()) {
        Column(
            Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .statusBarsPadding()
                .padding(horizontal = Medidas.margen)
                .padding(bottom = 112.dp),
        ) {
            if (cerrar != null) {
                IconButton(onClick = cerrar, modifier = Modifier.padding(top = Medidas.s).offset(x = (-12).dp)) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Volver", tint = p.texto)
                }
            }
            // Las fechas van como una sola pieza: si no caben, bajan enteras (antes quedaba «2027» huérfano a letra 1.3).
            val subtitulo = if (principal || listo == null) {
                "${c.nombre} ${c.edicion}".trim() + " · " + sinCortes(c.fechas)
            } else {
                listOfNotNull(listo.evento.titulo, listo.evento.inicia?.let { sinCortes(Fechas.diaYHora(it)) }).joinToString(" · ")
            }
            TituloGrande("Comprar", subtitulo = subtitulo)

            // Solo con la carga lista: mientras carga no sabemos si la venta está abierta ni cuándo abre.
            if (listo != null && !abierta) {
                val tituloApertura = listo.evento.ventaInicia
                    ?.let { "La venta abre el " + it.atZone(ZonaEvento).format(FormatoApertura) }
                    ?: c.ventaCerradaTitulo
                if (principal) {
                    Franja(Icons.Outlined.Schedule, tituloApertura, texto = c.ventaCerradaTexto)
                    BotonCalendario(modelo, Modifier.padding(top = Medidas.xs))
                } else {
                    Franja(
                        Icons.Outlined.Schedule,
                        listo.evento.extra.mensajeVenta ?: tituloApertura,
                        texto = "Puedes armar tu compra; el pago se habilita cuando abra la venta.",
                    )
                }
                Spacer(Modifier.height(Medidas.s))
            }

            if (listo != null && abierta && pideCodigo) {
                PasoCodigo(modelo)
                Spacer(Modifier.height(Medidas.xl))
            }

            when {
                carga is Carga.Cargando && listo == null -> Esqueleto()
                carga is Carga.Error -> {
                    val e = carga as Carga.Error
                    Tarjeta(Modifier.fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconoCirculo(Icons.Outlined.WifiOff)
                            Spacer(Modifier.width(Medidas.m))
                            Text(
                                if (e.sinRed) "Sin conexión" else "No pudimos cargar los boletos",
                                style = MaterialTheme.typography.titleMedium, color = p.texto,
                            )
                        }
                        Spacer(Modifier.height(Medidas.s))
                        Text(e.mensaje, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                        Spacer(Modifier.height(Medidas.l))
                        BotonTonal("Reintentar", onClick = modelo::recargar, modifier = Modifier.fillMaxWidth())
                    }
                }
                generico && listo != null -> {
                    if (principal && c.beneficios.isNotEmpty()) Beneficios(c.beneficios)
                    if (mapa != null) {
                        val elegida = carrito.filterValues { it > 0 }.keys.singleOrNull()
                        ElegirZona(
                            mapa = mapa, crudo = mapaCrudo, ofertas = listo.evento.ofertas, nombre = listo.evento.titulo,
                            elegida = elegida, cantidad = elegida?.let { carrito[it] } ?: 0,
                            maximo = { z ->
                                val o = listo.evento.ofertas.first { it.id == z.ofertaId }
                                minOf(tope, o.maxPorOrden.coerceAtLeast(1), if (o.restantes > 0) o.restantes else Int.MAX_VALUE)
                            },
                            butacas = elegida?.let { butacas[it] }.orEmpty().takeIf { it.size == carrito[elegida] }.orEmpty(),
                            cambiar = { z, n ->
                                carrito = if (n > 0) mapOf(z.ofertaId to n) else emptyMap()
                                modelo.elegirButacas(z.ofertaId, emptyList())
                            },
                            cargarButacas = modelo::cargarButacas,
                            elegirButacas = { z, l ->
                                carrito = mapOf(z.ofertaId to l.size)
                                modelo.elegirButacas(z.ofertaId, l)
                            },
                        )
                    } else {
                        OfertasEvento(listo.evento.ofertas, carrito, tope, abierta) { carrito = it }
                    }
                    if (desgloseCarrito != null && desgloseCarrito.conExtras) Resumen(desgloseCarrito)
                    if (abierta) CodigoPromo(modelo, promo)
                    if (campos.pideAsistentes) {
                        Spacer(Modifier.height(Medidas.l))
                        Nota(Icons.Outlined.Badge, "Te pediremos los datos de cada asistente antes de pagar.")
                    }
                }
                oferta != null -> {
                    BoletoGeneral(oferta, cantidad, abierta, c.beneficios) { cantidad = it }
                    if (desglose != null && desglose.conExtras) Resumen(desglose)
                    if (abierta) CodigoPromo(modelo, promo)
                }
                listo != null -> Franja(Icons.Outlined.Info, "Boletos agotados", texto = "Ya no quedan boletos a la venta para este evento.")
            }

            Spacer(Modifier.height(Medidas.xl))
            Nota(Icons.Outlined.VerifiedUser, c.avisoExclusividad)
            Spacer(Modifier.height(Medidas.m))
            Nota(Icons.Outlined.Lock, "Pago seguro con tarjeta en la página de cobro del evento. Nunca guardamos los datos de tu tarjeta.")
        }

        // Barra de compra fija: total en mono a la izquierda, el único primario a la derecha.
        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(p.superficie)) {
            Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
            Row(
                Modifier.fillMaxWidth().padding(horizontal = Medidas.margen, vertical = Medidas.m),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                // Sin catálogo (sin señal o error) no hay total que mostrar: antes salía «Total $50» inventado. Queda
                // solo el primario a todo lo ancho; mientras carga, el total es una raya para que la barra no brinque.
                if (carga is Carga.Error && oferta == null) {
                    if (principal) {
                        ControlAviso(modelo, primario = true, modifier = Modifier.fillMaxWidth())
                    } else {
                        BotonTonal("Reintentar", onClick = modelo::recargar, modifier = Modifier.fillMaxWidth())
                    }
                } else {
                    // Mientras se calcula el total, una raya (la barra no brinca); el primario sigue activo.
                    Column(
                        Modifier.weight(1f).semantics(mergeDescendants = true) {
                            contentDescription = total?.let { "Total ${pesos(it.total)}" } ?: "Total por calcular"
                        },
                    ) {
                        Etiqueta("Total")
                        Text(
                            total?.let { pesos(it.total) } ?: if (generico && enCarrito == 0) pesos(0.0) else "—",
                            style = Dato.medio, color = p.texto, maxLines = 1,
                        )
                    }
                    Spacer(Modifier.width(Medidas.m))
                    // Con letra grande el botón dice solo «Pagar»: el total ya está a la izquierda y así no se corta.
                    val letraGrande = LocalDensity.current.fontScale >= 1.5f
                    val anchoPagar = if (letraGrande) 120.dp else 160.dp
                    when {
                        generico && abierta -> BotonPrimario(
                            total?.takeIf { !letraGrande }?.let { "Pagar ${pesos(it.total)}" } ?: "Pagar", onClick = modelo::pedirPagar,
                            habilitado = enCarrito > 0 && codigoListo, modifier = Modifier.widthIn(min = anchoPagar),
                        )
                        generico && !principal -> Text(
                            if (listo?.evento?.venta?.puedeComprar == true) "Venta en línea no disponible" else "Venta no disponible",
                            style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.End,
                            modifier = Modifier.widthIn(max = 180.dp),
                        )
                        abierta && oferta != null -> BotonPrimario(
                            desglose?.takeIf { !letraGrande }?.let { "Pagar ${pesos(it.total)}" } ?: "Pagar", onClick = modelo::pedirPagar,
                            habilitado = codigoListo, modifier = Modifier.widthIn(min = anchoPagar),
                        )
                        abierta -> BotonTonal("Actualizar", onClick = modelo::recargar, modifier = Modifier.widthIn(min = 140.dp))
                        else -> ControlAviso(modelo, primario = true, compacto = true, modifier = Modifier.widthIn(min = 140.dp))
                    }
                }
            }
        }
    }

    if (hoja && hojaLista) {
        ModalBottomSheet(
            onDismissRequest = {
                if (compra !is Compra.Apartando) {
                    hoja = false
                    modelo.soltarApartado()
                }
            },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = p.superficie,
        ) {
            val reapartar = { modelo.apartar(carritoCompra) }
            if (generico && listo != null) {
                val porId = listo.evento.ofertas.associateBy { it.id }
                val lineas = carrito.filterValues { it > 0 }.mapNotNull { (id, n) -> porId[id]?.let { it to n } }
                HojaDatos(modelo, lineas, desgloseCarrito, campos, webEvento, apartado, reapartar) { nombre, correo, asistentes ->
                    modelo.pagar(nombre, correo, asistentes)
                }
            } else if (oferta != null) {
                HojaDatos(modelo, listOf(oferta to cantidad), desglose, CamposCompra(), webEvento, apartado, reapartar) { nombre, correo, _ ->
                    modelo.pagar(nombre, correo, emptyList())
                }
            }
        }
    }

    if (apartado is EstadoApartado.Vencido) ApartadoVencido(modelo)

    EstadoCompra(compra, modelo, verBoleto)
}

/** La actividad detrás del contexto de Compose (para no soltar el apartado al girar o cambiar de tema). */
private fun actividad(ctx: android.content.Context): android.app.Activity? {
    var c: android.content.Context? = ctx
    while (c is android.content.ContextWrapper) {
        if (c is android.app.Activity) return c
        c = c.baseContext
    }
    return null
}

/** «Se liberaron tus boletos» (§2.3): el apartado venció sin pagar. */
@Composable
private fun ApartadoVencido(modelo: AppModelo) {
    HojaSimple(onCerrar = modelo::cerrarVencido) {
        IconoCirculo(Icons.Outlined.TimerOff, lado = 64.dp)
        Spacer(Modifier.height(Medidas.l))
        TituloHoja("Se liberaron tus boletos")
        Spacer(Modifier.height(Medidas.s))
        TextoHoja("Pasó el tiempo del apartado y los boletos volvieron a la venta. Puedes intentarlo de nuevo; no se hizo ningún cargo.")
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario("Volver a intentarlo", onClick = modelo::reintentarApartado, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(Medidas.s))
        BotonTexto("Cerrar", onClick = modelo::cerrarVencido, modifier = Modifier.fillMaxWidth())
    }
}

/**
 * Barra superior del apartado (§2.3): «Tus boletos están apartados · 14:32» con el reloj en mono. A los 2 minutos,
 * háptico y «Te quedan 2 minutos» (el lector de pantalla lo anuncia una vez, no cada segundo).
 */
@Composable
private fun BarraApartado(expira: Instant) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    var ahora by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(expira) {
        while (true) {
            ahora = Instant.now()
            if (!ahora.isBefore(expira)) break
            delay(1_000)
        }
    }
    val quedan = RelojApartado.restantes(expira, ahora)
    val fase = RelojApartado.fase(quedan)
    LaunchedEffect(fase) {
        if (fase == FaseApartado.ULTIMOS) Hapticos.aviso(vista)
    }
    val ultimos = fase != FaseApartado.VIGENTE
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(Medidas.radioFila))
            .background(if (ultimos) p.aviso.copy(alpha = 0.12f) else p.superficie2)
            .heightIn(min = 48.dp)
            .padding(horizontal = Medidas.l, vertical = Medidas.m)
            .clearAndSetSemantics {
                contentDescription = RelojApartado.titulo(quedan)
                liveRegion = LiveRegionMode.Polite
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Timer, null, tint = if (ultimos) p.aviso else p.texto, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Medidas.s))
        Text(
            RelojApartado.titulo(quedan) + " · ", style = MaterialTheme.typography.bodyMedium,
            color = if (ultimos) p.aviso else p.texto, modifier = Modifier.weight(1f, fill = false),
        )
        Text(RelojApartado.reloj(quedan), style = Dato.chico, color = if (ultimos) p.aviso else p.texto)
    }
}

/** Mientras llega el apartado (o si no se pudo pedir): la hoja no enseña el formulario sin boletos apartados. */
@Composable
private fun EsperaApartado(pidiendo: Boolean, reintentar: () -> Unit) {
    val p = LocalPaleta.current
    Column(
        Modifier.fillMaxWidth().padding(vertical = Medidas.xl),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (pidiendo) {
            CircularProgressIndicator(Modifier.size(32.dp), color = p.texto, strokeWidth = 3.dp)
            Spacer(Modifier.height(Medidas.l))
            Text(
                "Apartando tus boletos…", style = MaterialTheme.typography.bodyLarge, color = p.texto,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        } else {
            Text("Aún no apartamos tus boletos.", style = MaterialTheme.typography.bodyLarge, color = p.texto)
            Spacer(Modifier.height(Medidas.l))
            BotonTonal("Apartar mis boletos", onClick = reintentar, modifier = Modifier.fillMaxWidth())
        }
    }
}

/**
 * Primer paso de una preventa con código (§2.4): «Esta preventa necesita un código». El código se manda como
 * `saleCode` al apartar; si la API lo rechaza, el campo lo dice.
 */
@Composable
private fun PasoCodigo(modelo: AppModelo) {
    val p = LocalPaleta.current
    var texto by rememberSaveable { mutableStateOf(modelo.codigoVenta.orEmpty()) }
    var intento by rememberSaveable { mutableStateOf(false) }
    val listo = modelo.codigoVenta
    val invalido = intento && !Codigo.valido(texto)
    Tarjeta(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconoCirculo(Icons.Outlined.Key)
            Spacer(Modifier.width(Medidas.m))
            Text(
                "Esta preventa necesita un código", style = MaterialTheme.typography.titleMedium, color = p.texto,
                modifier = Modifier.semantics { heading() },
            )
        }
        Spacer(Modifier.height(Medidas.s))
        Text(
            "Escríbelo tal como te llegó. Lo revisamos al apartar tus boletos.",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado,
        )
        Spacer(Modifier.height(Medidas.m))
        OutlinedTextField(
            value = texto,
            onValueChange = {
                texto = it.take(Codigo.MAX)
                if (listo != null || modelo.codigoRechazado) modelo.usarCodigoVenta(null)
            },
            label = { Text("Código de preventa") }, singleLine = true,
            isError = invalido || modelo.codigoRechazado,
            supportingText = when {
                modelo.codigoRechazado -> ({ Text(Codigo.PREVENTA_INVALIDO) })
                invalido -> ({ Text("Revisa el código: de 3 a 64 letras o números.") })
                listo != null -> ({ Text("Código listo. Ya puedes elegir tus boletos.") })
                else -> null
            },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
            colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(Medidas.s))
        BotonTonal(
            if (listo != null) "Código listo" else "Usar código",
            icono = if (listo != null) Icons.Outlined.Check else null,
            onClick = {
                intento = true
                if (Codigo.valido(texto)) modelo.usarCodigoVenta(texto)
            },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/** «¿Tienes un código?» (§2.4): plegable; el código de promoción se valida con la API y baja el total. */
@Composable
private fun CodigoPromo(modelo: AppModelo, promo: EstadoPromo) {
    val p = LocalPaleta.current
    var abierto by rememberSaveable { mutableStateOf(promo.aplicado != null) }
    var texto by rememberSaveable { mutableStateOf(promo.aplicado.orEmpty()) }
    Column(Modifier.fillMaxWidth().padding(top = Medidas.l)) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .clip(RoundedCornerShape(Medidas.radioFila))
                .clickable(role = androidx.compose.ui.semantics.Role.Button) { abierto = !abierto }
                .padding(horizontal = Medidas.l, vertical = Medidas.m)
                .semantics { stateDescription = if (abierto) "Abierto" else "Cerrado" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.LocalOffer, null, tint = p.texto, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(Medidas.m))
            Text(
                promo.aplicado?.let { "Código aplicado · $it" } ?: "¿Tienes un código?",
                style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f),
            )
            Icon(if (abierto) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, null, tint = p.apagado)
        }
        AnimatedVisibility(abierto) {
            Column(Modifier.padding(horizontal = Medidas.l)) {
                if (promo.aplicado != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            promo.mensaje ?: "Código aplicado.", style = MaterialTheme.typography.bodyMedium, color = p.exito,
                            modifier = Modifier.weight(1f),
                        )
                        BotonTexto("Quitar", onClick = {
                            texto = ""
                            modelo.quitarPromo()
                        })
                    }
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = texto, onValueChange = { texto = it.take(Codigo.MAX) },
                            label = { Text("Código") }, singleLine = true, isError = promo.error,
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
                            colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.weight(1f),
                        )
                        Spacer(Modifier.width(Medidas.s))
                        BotonTonal("Aplicar", onClick = { modelo.aplicarPromo(texto) }, cargando = promo.validando)
                    }
                    if (promo.mensaje != null) {
                        Text(
                            promo.mensaje, style = MaterialTheme.typography.bodyMedium,
                            color = if (promo.error) p.error else p.apagado,
                            modifier = Modifier.padding(top = Medidas.xs).semantics { liveRegion = LiveRegionMode.Polite },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun coloresCampo() = LocalPaleta.current.let { p ->
    OutlinedTextFieldDefaults.colors(
        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
        unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
    )
}

@Composable
private fun Nota(icono: ImageVector, texto: String) {
    val p = LocalPaleta.current
    Row(verticalAlignment = Alignment.Top) {
        Icon(icono, null, tint = p.apagado, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Medidas.m))
        Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
    }
}

/**
 * «Resumen» bajo la tarjeta del boleto, solo si hay cargos, IVA o descuento: el total que se cobra, sin sorpresas.
 */
@Composable
private fun Resumen(d: Desglose) {
    val p = LocalPaleta.current
    Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Resumen") {
        Fila("Boletos (${d.cantidad})", dato = pesos(d.subtotal))
        if (d.cargos > 0.004) Fila("Cargo por servicio", dato = pesos(d.cargos), divisor = true)
        if (d.iva > 0.004) Fila("IVA", dato = pesos(d.iva), divisor = true)
        if (d.descuento > 0.004) Fila("Descuento", dato = "−" + pesos(d.descuento), divisor = true)
        Divisor()
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Total", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
            Text(pesos(d.total), style = Dato.normal.copy(fontWeight = FontWeight.Bold), color = p.texto)
        }
    }
}

/** El producto: boleto en cromo sutil con muescas, beneficios con palomitas en tinta y la cantidad (botones de 48). */
@Composable
private fun BoletoGeneral(oferta: Oferta, cantidad: Int, abierta: Boolean, beneficios: List<String>, cambiar: (Int) -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    val forma = FormaBoleto(radio = Medidas.radioTarjeta, corteY = 0.64f)
    // En oscuro el boleto es cromo grafito con tinta clara: el cromo plata era una placa blanca que deslumbraba en
    // «negro de sala». Lleva el filo de 1 px de las tarjetas oscuras.
    val tinta = if (p.oscuro) TintaGrafito else TintaBoleto
    val tintaSuave = if (p.oscuro) TintaGrafitoSuave else TintaBoletoSuave
    Column(
        Modifier
            .fillMaxWidth()
            .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
            .clip(forma)
            .background(if (p.oscuro) Cromo.grafito else Cromo.suave)
            .padding(Medidas.xl),
    ) {
        Etiqueta("Acceso general", color = tintaSuave)
        Spacer(Modifier.height(Medidas.s))
        Row(verticalAlignment = Alignment.Bottom) {
            Text(oferta.nombre, style = MaterialTheme.typography.headlineSmall, color = tinta, modifier = Modifier.weight(1f))
            Spacer(Modifier.width(Medidas.m))
            Text(pesos(oferta.precio), style = Dato.medio, color = tinta)
        }
        Spacer(Modifier.height(Medidas.l))
        beneficios.forEach {
            // Palomita arriba, a la altura del primer renglón (centrada contra dos renglones se veía suelta).
            Row(Modifier.padding(vertical = Medidas.xs), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.Check, null, tint = tinta, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(Medidas.s))
                Text(it, style = MaterialTheme.typography.bodyMedium, color = tinta)
            }
        }
        Spacer(Modifier.height(Medidas.xl))
        Perforacion(tinta.copy(alpha = 0.35f))
        Spacer(Modifier.height(Medidas.l))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Cantidad", style = MaterialTheme.typography.titleMedium, color = tinta)
                Text("Máximo ${oferta.maxPorOrden} por compra", style = MaterialTheme.typography.bodyMedium, color = tintaSuave)
            }
            val colores = IconButtonDefaults.filledIconButtonColors(
                containerColor = tinta, contentColor = if (p.oscuro) TintaBoleto else Color.White,
                disabledContainerColor = tinta.copy(alpha = 0.12f), disabledContentColor = tinta.copy(alpha = 0.4f),
            )
            FilledIconButton(
                onClick = { Hapticos.seleccion(vista); cambiar(cantidad - 1) }, enabled = cantidad > 1, colors = colores,
                modifier = Modifier.size(48.dp).semantics { contentDescription = "Quitar un acceso" },
            ) { Icon(Icons.Outlined.Remove, null) }
            Text(
                "$cantidad", style = Dato.medio, color = tinta, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 48.dp).semantics {
                    contentDescription = if (cantidad == 1) "1 acceso" else "$cantidad accesos"
                    liveRegion = LiveRegionMode.Polite
                },
            )
            FilledIconButton(
                onClick = { Hapticos.seleccion(vista); cambiar(cantidad + 1) }, enabled = cantidad < oferta.maxPorOrden, colors = colores,
                modifier = Modifier.size(48.dp).semantics { contentDescription = "Agregar un acceso" },
            ) { Icon(Icons.Outlined.Add, null) }
        }
        if (!abierta) {
            Spacer(Modifier.height(Medidas.m))
            Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.", style = MaterialTheme.typography.bodyMedium, color = tintaSuave)
        }
    }
}

@Composable
private fun HojaDatos(
    modelo: AppModelo,
    lineas: List<Pair<Oferta, Int>>,
    desglose: Desglose?,
    datos: CamposCompra,
    web: String,
    apartado: EstadoApartado,
    reapartar: () -> Unit,
    pagar: (nombre: String, correo: String, asistentes: List<Asistente>) -> Unit,
) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val lugar by modelo.lugar.collectAsStateWithLifecycle()
    var nombre by rememberSaveable { mutableStateOf(if (BuildConfig.DEMO && Demo.pantalla == "datos-asistentes") "Persona de Prueba" else "") }
    var correo by rememberSaveable { mutableStateOf(if (BuildConfig.DEMO && Demo.pantalla == "datos-asistentes") "prueba@ejemplo.com" else "") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val nombreOk = nombre.trim().length >= 3
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    // Un bloque por boleto, en el orden en que se apartan (ronda 9 §1.6): «Boleto 1 · General».
    val etiquetas = lineas.flatMap { (o, n) -> List(n) { o.nombre } }
    var asistentes by remember(etiquetas) { mutableStateOf(List(etiquetas.size) { Asistente() }) }
    val asistentesOk = !datos.pideAsistentes || asistentes.all { it.completo(datos) }
    val cantidad = lineas.sumOf { it.second }
    val campos = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
        unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
    )
    val formaCampo = RoundedCornerShape(Medidas.radioFila)

    Column(
        Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
            .padding(horizontal = Medidas.margen).navigationBarsPadding().imePadding().padding(bottom = Medidas.l),
    ) {
        // Sin apartado vivo no se piden datos: primero los boletos (§2.3).
        val ap = (apartado as? EstadoApartado.Listo)?.a
        if (ap == null) {
            EsperaApartado(apartado is EstadoApartado.Pidiendo, reapartar)
            return@Column
        }
        BarraApartado(ap.expira)
        // Zona numerada (§2.2): los lugares que eligió la API, en mono.
        mx.experiencebt.boletos.data.Lugares.resumen(ap.lugares)?.let { lugares ->
            Spacer(Modifier.height(Medidas.s))
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.semantics(mergeDescendants = true) { }) {
                Text("Tus lugares  ", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                Text(lugares, style = Dato.chico, color = p.texto)
            }
        }
        Spacer(Modifier.height(Medidas.l))
        Text("¿A nombre de quién?", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(Medidas.xs))
        Text("Te mandamos los QR a tu correo y quedan en Mis boletos.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        // Con turno de la fila virtual: cuánto le queda al pase para apartar.
        lugar?.expira?.takeIf { lugar?.pase != null }?.let { TurnoRestante(it) }
        Spacer(Modifier.height(Medidas.l))
        OutlinedTextField(
            value = nombre, onValueChange = { nombre = it }, label = { Text("Nombre completo") }, singleLine = true,
            isError = intento && !nombreOk, supportingText = if (intento && !nombreOk) ({ Text("Escribe tu nombre") }) else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
            colors = campos, shape = formaCampo, modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(Medidas.s))
        OutlinedTextField(
            value = correo, onValueChange = { correo = it }, label = { Text("Correo electrónico") }, singleLine = true,
            isError = intento && !correoOk, supportingText = if (intento && !correoOk) ({ Text("Revisa tu correo") }) else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done),
            colors = campos, shape = formaCampo, modifier = Modifier.fillMaxWidth(),
        )
        if (datos.pideAsistentes) {
            Spacer(Modifier.height(Medidas.l))
            Text(
                "Datos de los asistentes", style = MaterialTheme.typography.titleLarge, color = p.texto,
                modifier = Modifier.semantics { heading() },
            )
            Text(
                "Cada boleto va a nombre de quien entra.", style = MaterialTheme.typography.bodyMedium, color = p.apagado,
            )
            etiquetas.forEachIndexed { i, oferta ->
                BloqueAsistente(
                    titulo = "Boleto ${i + 1} · $oferta", datos = datos, valor = asistentes[i], intento = intento,
                    colores = campos, forma = formaCampo,
                ) { nuevo -> asistentes = asistentes.toMutableList().also { it[i] = nuevo } }
            }
        }
        Spacer(Modifier.height(Medidas.m))
        Row(
            Modifier.fillMaxWidth().clip(formaCampo).background(p.superficie2).padding(Medidas.l),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    lineas.joinToString(" · ") { (o, n) -> "$n × ${o.nombre}" }.ifEmpty { "$cantidad boletos" },
                    style = MaterialTheme.typography.bodyLarge, color = p.texto,
                )
                if (desglose != null && desglose.conExtras) {
                    Text("Incluye cargos e IVA", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                }
            }
            Text(desglose?.let { pesos(it.total) } ?: "—", style = Dato.normal, color = p.texto)
        }
        Spacer(Modifier.height(Medidas.l))
        BotonPrimario(
            desglose?.let { "Pagar ${pesos(it.total)}" } ?: "Pagar",
            onClick = {
                intento = true
                if (nombreOk && correoOk && asistentesOk) pagar(nombre, correo, asistentes)
            },
            cargando = compra is Compra.Apartando,
            modifier = Modifier.fillMaxWidth(),
        )
        // Bajo el primario, como lo piden las tiendas y PROFECO: términos y privacidad a la vista, con enlace.
        val enlace = TextLinkStyles(SpanStyle(color = p.texto, textDecoration = TextDecoration.Underline, fontWeight = FontWeight.SemiBold))
        val legal = buildAnnotatedString {
            append("Al pagar aceptas los ")
            withLink(LinkAnnotation.Clickable("terminos", enlace) { Acciones.abrirWeb(ctx, "$web/terminos") }) {
                append("Términos")
            }
            append(" y el ")
            withLink(LinkAnnotation.Clickable("privacidad", enlace) { Acciones.abrirWeb(ctx, "$web/privacidad") }) {
                append("Aviso de privacidad")
            }
            append(".")
        }
        Text(
            legal, style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = Medidas.m),
        )
    }
}

/** Un bloque de «Datos de los asistentes»: nombre, identificación y las preguntas del evento (límites de la API). */
@Composable
private fun BloqueAsistente(
    titulo: String,
    datos: CamposCompra,
    valor: Asistente,
    intento: Boolean,
    colores: androidx.compose.material3.TextFieldColors,
    forma: androidx.compose.ui.graphics.Shape,
    cambiar: (Asistente) -> Unit,
) {
    val p = LocalPaleta.current
    Spacer(Modifier.height(Medidas.l))
    Etiqueta(titulo, Modifier.semantics { heading() }, color = p.texto)
    Spacer(Modifier.height(Medidas.xs))
    if (datos.nombreTitular) {
        val ok = valor.nombre.trim().length >= 3
        OutlinedTextField(
            value = valor.nombre, onValueChange = { cambiar(valor.copy(nombre = it.take(CamposCompra.MAX_NOMBRE))) },
            label = { Text("Nombre completo") }, singleLine = true,
            isError = intento && !ok, supportingText = if (intento && !ok) ({ Text("Escribe el nombre de quien entra") }) else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
            colors = colores, shape = forma, modifier = Modifier.fillMaxWidth(),
        )
    }
    if (datos.identificacion) {
        val ok = valor.identificacion.isNotBlank()
        OutlinedTextField(
            value = valor.identificacion, onValueChange = { cambiar(valor.copy(identificacion = it.take(CamposCompra.MAX_ID))) },
            label = { Text("Identificación") }, singleLine = true,
            isError = intento && !ok, supportingText = if (intento && !ok) ({ Text("Escribe su identificación") }) else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Next),
            colors = colores, shape = forma, modifier = Modifier.fillMaxWidth().padding(top = Medidas.xs),
        )
    }
    datos.preguntas.forEachIndexed { i, q ->
        val respuesta = valor.respuestas.getOrNull(i).orEmpty()
        val ok = !q.requerida || respuesta.isNotBlank()
        OutlinedTextField(
            value = respuesta,
            onValueChange = { nuevo ->
                val r = List(datos.preguntas.size) { j -> valor.respuestas.getOrNull(j).orEmpty() }.toMutableList()
                r[i] = nuevo.take(CamposCompra.MAX_RESPUESTA)
                cambiar(valor.copy(respuestas = r))
            },
            label = { Text(if (q.requerida) q.etiqueta else "${q.etiqueta} (opcional)") }, singleLine = true,
            isError = intento && !ok, supportingText = if (intento && !ok) ({ Text("Responde esta pregunta") }) else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
            colors = colores, shape = forma, modifier = Modifier.fillMaxWidth().padding(top = Medidas.xs),
        )
    }
}

/** Carrito con el que abre la compra genérica: una oferta disponible arranca en 1; varias, vacío (o la captura). */
private fun carritoInicial(listo: Carga.Listo?, guardado: Map<String, Int>): Map<String, Int> {
    val ofertas = listo?.evento?.ofertas.orEmpty().filter { it.disponible }
    if (guardado.isNotEmpty() && guardado.keys.all { id -> ofertas.any { it.id == id } }) return guardado
    return if (ofertas.size == 1) mapOf(ofertas[0].id to 1) else emptyMap()
}

/** Beneficios del evento principal (palomitas en tinta), arriba de las ofertas. */
@Composable
private fun Beneficios(beneficios: List<String>) {
    val p = LocalPaleta.current
    Column(Modifier.padding(bottom = Medidas.l)) {
        beneficios.forEach {
            Row(Modifier.padding(vertical = Medidas.xs), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.Check, null, tint = p.texto, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(Medidas.s))
                Text(it, style = MaterialTheme.typography.bodyMedium, color = p.texto)
            }
        }
    }
}

/**
 * Ofertas del evento con un selector por oferta (botones de 48): precio final de la API, «Quedan N» cuando quedan
 * pocos y las agotadas al final con «Agotado». El tope por compra se reparte entre todas (ronda 9 §1.6).
 */
@Composable
private fun OfertasEvento(ofertas: List<Oferta>, carrito: Map<String, Int>, tope: Int, abierta: Boolean, cambiar: (Map<String, Int>) -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    val total = carrito.values.sum()
    val ordenadas = ofertas.sortedBy { if (it.disponible && it.restantes != 0) 0 else 1 }
    Grupo(
        encabezado = "Boletos",
        pie = if (abierta) "Máximo $tope boletos por compra." else "Arma tu compra desde hoy; el pago se habilita al abrir la venta.",
    ) {
        ordenadas.forEachIndexed { i, o ->
            val agotada = !o.disponible || o.restantes == 0
            val n = carrito[o.id] ?: 0
            val maxOferta = minOf(o.maxPorOrden.coerceAtLeast(1), if (o.restantes > 0) o.restantes else Int.MAX_VALUE, n + (tope - total))
            if (i > 0) Divisor()
            Row(
                Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(
                    Modifier.weight(1f).semantics(mergeDescendants = true) {
                        contentDescription = buildString {
                            append(o.nombre).append(", ").append(pesos(o.precio))
                            if (agotada) append(", agotado") else if (o.restantes in 1..Cartelera.ULTIMOS) append(", quedan ${o.restantes}")
                        }
                    },
                ) {
                    Text(o.nombre, style = MaterialTheme.typography.titleMedium, color = if (agotada) p.apagado else p.texto)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(pesos(o.precio), style = Dato.chico, color = if (agotada) p.apagado else p.texto)
                        when {
                            agotada -> Text("  ·  Agotado", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            o.restantes in 1..Cartelera.ULTIMOS -> Text("  ·  Quedan ${o.restantes}", style = MaterialTheme.typography.bodyMedium, color = p.aviso)
                        }
                    }
                }
                if (!agotada) {
                    val colores = IconButtonDefaults.filledIconButtonColors(
                        containerColor = p.superficie2, contentColor = p.texto,
                        disabledContainerColor = p.superficie2.copy(alpha = 0.5f), disabledContentColor = p.apagado.copy(alpha = 0.5f),
                    )
                    FilledIconButton(
                        onClick = { Hapticos.seleccion(vista); cambiar(carrito + (o.id to n - 1)) }, enabled = n > 0, colors = colores,
                        modifier = Modifier.size(48.dp).semantics { contentDescription = "Quitar un boleto ${o.nombre}" },
                    ) { Icon(Icons.Outlined.Remove, null) }
                    Text(
                        "$n", style = Dato.medio, color = p.texto, textAlign = TextAlign.Center,
                        modifier = Modifier.widthIn(min = 40.dp).semantics {
                            contentDescription = "$n ${o.nombre}"
                            liveRegion = LiveRegionMode.Polite
                        },
                    )
                    FilledIconButton(
                        onClick = { Hapticos.seleccion(vista); cambiar(carrito + (o.id to n + 1)) }, enabled = n < maxOferta, colors = colores,
                        modifier = Modifier.size(48.dp).semantics { contentDescription = "Agregar un boleto ${o.nombre}" },
                    ) { Icon(Icons.Outlined.Add, null) }
                }
            }
        }
    }
}

/** «Tu turno vence en 9:41»: la cuenta regresiva del pase de la fila, en mono. */
@Composable
private fun TurnoRestante(expira: Instant) {
    val p = LocalPaleta.current
    var ahora by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(expira) {
        while (ahora.isBefore(expira)) {
            delay(1_000)
            ahora = Instant.now()
        }
    }
    val quedan = Duration.between(ahora, expira).seconds
    if (quedan <= 0) return
    Spacer(Modifier.height(Medidas.s))
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clearAndSetSemantics { contentDescription = "Tu turno de la fila sigue vigente" }) {
        Icon(Icons.Outlined.Timer, null, tint = p.texto, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Medidas.s))
        Text("Tu turno vence en ", style = MaterialTheme.typography.bodyMedium, color = p.texto)
        Text(EstadoFila.reloj(quedan), style = Dato.chico, color = p.texto)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EstadoCompra(compra: Compra, modelo: AppModelo, verBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    // Háptico de éxito al confirmar la compra.
    LaunchedEffect(compra is Compra.Lista) {
        if (compra is Compra.Lista) Hapticos.exito(vista)
    }
    if (compra is Compra.TotalCambio) {
        ModalBottomSheet(onDismissRequest = modelo::rechazarTotal, containerColor = p.superficie) {
            Column(
                Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                IconoCirculo(Icons.Outlined.ErrorOutline, lado = 64.dp, tinta = p.aviso)
                Spacer(Modifier.height(Medidas.l))
                Text(
                    if (compra.habiaTotal) "El total cambió a ${pesos(compra.total)}" else "Tu total es ${pesos(compra.total)}",
                    style = MaterialTheme.typography.headlineSmall, color = p.texto,
                    textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
                )
                Spacer(Modifier.height(Medidas.s))
                Text(
                    if (compra.habiaTotal) {
                        "El total final de tu compra, con cargos e impuestos, es distinto al que te mostramos. Revisa antes de pagar."
                    } else {
                        "Es el total final de tu compra, con cargos e impuestos. Revísalo antes de pagar."
                    },
                    style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(Medidas.xl))
                BotonPrimario("Pagar ${pesos(compra.total)}", onClick = modelo::aceptarTotal, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(Medidas.s))
                BotonTexto("Cancelar", onClick = modelo::rechazarTotal, modifier = Modifier.fillMaxWidth())
            }
        }
        return
    }
    val visible = compra is Compra.Revisando || compra is Compra.Pendiente || compra is Compra.Lista || compra is Compra.Fallo
    if (!visible) return
    ModalBottomSheet(onDismissRequest = { if (compra !is Compra.Revisando) modelo.terminarCompra() }, containerColor = p.superficie) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val (icono, color, titulo, texto) = when (compra) {
                is Compra.Revisando -> Cuatro(Icons.Outlined.HourglassTop, p.texto, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
                is Compra.Pendiente -> Cuatro(Icons.Outlined.Schedule, p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
                is Compra.Lista -> Cuatro(Icons.Outlined.CheckCircle, p.exito, "¡Listo, ya tienes tus boletos!", "Tus QR quedan guardados en este teléfono y funcionan sin señal.")
                is Compra.Fallo -> Cuatro(Icons.Outlined.ErrorOutline, p.error, "No se completó la compra", compra.mensaje)
                else -> return@Column
            }
            IconoCirculo(icono, lado = 64.dp, tinta = color)
            Spacer(Modifier.height(Medidas.l))
            Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center)
            Spacer(Modifier.height(Medidas.s))
            Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center)
            Spacer(Modifier.height(Medidas.xl))
            AnimatedVisibility(compra !is Compra.Revisando) {
                BotonPrimario(
                    when (compra) {
                        is Compra.Lista -> "Ver mis boletos"
                        is Compra.Pendiente -> "Revisar de nuevo"
                        else -> "Entendido"
                    },
                    onClick = {
                        when (compra) {
                            is Compra.Lista -> { modelo.terminarCompra(); verBoleto(compra.publicId) }
                            is Compra.Pendiente -> modelo.revisar(compra.publicId)
                            else -> modelo.terminarCompra()
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

private data class Cuatro(val icono: ImageVector, val color: Color, val titulo: String, val texto: String)

@Composable
private fun Esqueleto() {
    val p = LocalPaleta.current
    Column(verticalArrangement = Arrangement.spacedBy(Medidas.m)) {
        Box(Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)).background(p.superficie2))
        Box(Modifier.width(200.dp).height(16.dp).clip(CircleShape).background(p.superficie2))
    }
}
