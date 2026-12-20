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
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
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
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.components.BotonCalendario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Grupo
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
fun PantallaBoletos(modelo: AppModelo, verBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    val oferta: Oferta? = listo?.evento?.ofertas?.firstOrNull { it.disponible }
    val abierta = listo?.ventaAbierta == true
    val cotizacion by modelo.cotizacion.collectAsStateWithLifecycle()
    val fila by modelo.fila.collectAsStateWithLifecycle()
    val abrirHoja by modelo.abrirHoja.collectAsStateWithLifecycle()
    var cantidad by rememberSaveable { mutableIntStateOf(modelo.cotizacion.value.cantidad) }
    var hoja by rememberSaveable { mutableStateOf(false) }
    var pagoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Total de la API para la cantidad actual; null mientras carga o si nunca se pudo calcular (ronda 8 §4.1).
    val desglose = cotizacion.desglose?.takeIf { it.cantidad == cantidad }

    LaunchedEffect(cantidad, oferta?.id, listo?.evento?.id) {
        if (oferta != null) modelo.cotizar(cantidad)
    }
    // Turno de la fila (o evento sin fila): se abre la hoja de datos.
    LaunchedEffect(abrirHoja) {
        if (abrirHoja) {
            hoja = true
            modelo.hojaAbierta()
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
            // Las fechas van como una sola pieza: si no caben, bajan enteras (antes quedaba «2027» huérfano a letra 1.3).
            TituloGrande("Comprar", subtitulo = "${c.nombre} ${c.edicion} · ${sinCortes(c.fechas)}")

            // Solo con la carga lista: mientras carga no sabemos si la venta está abierta ni cuándo abre.
            if (listo != null && !abierta) {
                val tituloApertura = listo.evento.ventaInicia
                    ?.let { "La venta abre el " + it.atZone(ZonaEvento).format(FormatoApertura) }
                    ?: c.ventaCerradaTitulo
                Franja(Icons.Outlined.Schedule, tituloApertura, texto = c.ventaCerradaTexto)
                BotonCalendario(modelo, Modifier.padding(top = Medidas.xs))
                Spacer(Modifier.height(Medidas.s))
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
                oferta != null -> {
                    BoletoGeneral(oferta, cantidad, abierta, c.beneficios) { cantidad = it }
                    if (desglose != null && desglose.conExtras) Resumen(desglose)
                }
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
                    ControlAviso(modelo, primario = true, modifier = Modifier.fillMaxWidth())
                } else {
                    // Mientras se calcula el total, una raya (la barra no brinca); el primario sigue activo.
                    Column(
                        Modifier.weight(1f).semantics(mergeDescendants = true) {
                            contentDescription = desglose?.let { "Total ${pesos(it.total)}" } ?: "Total por calcular"
                        },
                    ) {
                        Etiqueta("Total")
                        Text(desglose?.let { pesos(it.total) } ?: "—", style = Dato.medio, color = p.texto, maxLines = 1)
                    }
                    Spacer(Modifier.width(Medidas.m))
                    when {
                        abierta && oferta != null -> BotonPrimario(
                            desglose?.let { "Pagar ${pesos(it.total)}" } ?: "Pagar", onClick = modelo::pedirPagar,
                            modifier = Modifier.widthIn(min = 160.dp),
                        )
                        abierta -> BotonTonal("Actualizar", onClick = modelo::recargar, modifier = Modifier.widthIn(min = 140.dp))
                        else -> ControlAviso(modelo, primario = true, compacto = true, modifier = Modifier.widthIn(min = 140.dp))
                    }
                }
            }
        }
    }

    if (hoja && oferta != null) {
        ModalBottomSheet(
            onDismissRequest = { if (compra !is Compra.Apartando) hoja = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = p.superficie,
        ) {
            HojaDatos(modelo, cantidad, oferta, desglose)
        }
    }

    EstadoCompra(compra, modelo, verBoleto)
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
private fun HojaDatos(modelo: AppModelo, cantidad: Int, oferta: Oferta, desglose: Desglose?) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val lugar by modelo.lugar.collectAsStateWithLifecycle()
    var nombre by rememberSaveable { mutableStateOf("") }
    var correo by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val nombreOk = nombre.trim().length >= 3
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    val campos = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
        unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
    )
    val formaCampo = RoundedCornerShape(Medidas.radioFila)

    Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().imePadding().padding(bottom = Medidas.l)) {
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
        Spacer(Modifier.height(Medidas.m))
        Row(
            Modifier.fillMaxWidth().clip(formaCampo).background(p.superficie2).padding(Medidas.l),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("$cantidad × ${oferta.nombre}", style = MaterialTheme.typography.bodyLarge, color = p.texto)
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
                if (nombreOk && correoOk) modelo.comprar(cantidad, nombre, correo)
            },
            cargando = compra is Compra.Apartando,
            modifier = Modifier.fillMaxWidth(),
        )
        // Bajo el primario, como lo piden las tiendas y PROFECO: términos y privacidad a la vista, con enlace.
        val enlace = TextLinkStyles(SpanStyle(color = p.texto, textDecoration = TextDecoration.Underline, fontWeight = FontWeight.SemiBold))
        val legal = buildAnnotatedString {
            append("Al pagar aceptas los ")
            withLink(LinkAnnotation.Clickable("terminos", enlace) { Acciones.abrirWeb(ctx, modelo.catalogo.web + "/terminos") }) {
                append("Términos")
            }
            append(" y el ")
            withLink(LinkAnnotation.Clickable("privacidad", enlace) { Acciones.abrirWeb(ctx, modelo.catalogo.web + "/privacidad") }) {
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
