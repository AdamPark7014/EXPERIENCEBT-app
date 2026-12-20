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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.Compra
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
import mx.experiencebt.boletos.ui.home.AperturaVenta
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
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
    var cantidad by rememberSaveable { mutableIntStateOf(1) }
    var hoja by rememberSaveable { mutableStateOf(false) }
    var pagoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    val apertura = listo?.evento?.ventaInicia ?: AperturaVenta
    val agendar = { Acciones.agendar(ctx, "Abre la venta: ${c.nombre} ${c.edicion}", apertura, c.web + "/boletos") }

    // El cobro se abre en la pestaña del sistema; al volver a la app revisamos el pago.
    LaunchedEffect(compra) {
        val c2 = compra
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
                Spacer(Modifier.height(Medidas.l))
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
                oferta != null -> BoletoGeneral(oferta, cantidad, abierta, c.beneficios) { cantidad = it }
            }

            Spacer(Modifier.height(Medidas.xl))
            Nota(Icons.Outlined.VerifiedUser, c.avisoExclusividad)
            Spacer(Modifier.height(Medidas.m))
            Nota(Icons.Outlined.Lock, "Pago seguro en la página de cobro del evento: tarjeta, SPEI u OXXO.")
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
                    BotonPrimario("Avisarme cuando abra", onClick = agendar, icono = Icons.Outlined.CalendarMonth, modifier = Modifier.fillMaxWidth())
                } else {
                    Column(Modifier.weight(1f)) {
                        Etiqueta("Total")
                        Text(oferta?.let { pesos(it.precio * cantidad) } ?: "—", style = Dato.medio, color = p.texto, maxLines = 1)
                    }
                    Spacer(Modifier.width(Medidas.m))
                    when {
                        abierta && oferta != null -> BotonPrimario(
                            "Pagar ${pesos(oferta.precio * cantidad)}", onClick = { hoja = true },
                            modifier = Modifier.widthIn(min = 160.dp),
                        )
                        abierta -> BotonTonal("Actualizar", onClick = modelo::recargar, modifier = Modifier.widthIn(min = 140.dp))
                        else -> BotonPrimario("Avisarme", onClick = agendar, icono = Icons.Outlined.CalendarMonth, modifier = Modifier.widthIn(min = 140.dp))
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
            HojaDatos(modelo, cantidad, oferta)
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

/** El producto: boleto en cromo sutil con muescas, beneficios con palomitas en tinta y la cantidad (botones de 48). */
@Composable
private fun BoletoGeneral(oferta: Oferta, cantidad: Int, abierta: Boolean, beneficios: List<String>, cambiar: (Int) -> Unit) {
    val p = LocalPaleta.current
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
                onClick = { cambiar(cantidad - 1) }, enabled = cantidad > 1, colors = colores,
                modifier = Modifier.size(48.dp).semantics { contentDescription = "Quitar un acceso" },
            ) { Icon(Icons.Outlined.Remove, null) }
            Text(
                "$cantidad", style = Dato.medio, color = tinta, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 48.dp).semantics { contentDescription = "$cantidad accesos" },
            )
            FilledIconButton(
                onClick = { cambiar(cantidad + 1) }, enabled = cantidad < oferta.maxPorOrden, colors = colores,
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
private fun HojaDatos(modelo: AppModelo, cantidad: Int, oferta: Oferta) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val compra by modelo.compra.collectAsStateWithLifecycle()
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
            Text("$cantidad × ${oferta.nombre}", style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f))
            Text(pesos(oferta.precio * cantidad), style = Dato.normal, color = p.texto)
        }
        Text(
            "Al pagar aceptas los términos y el aviso de privacidad",
            style = MaterialTheme.typography.bodyMedium.copy(textDecoration = TextDecoration.Underline),
            color = p.apagado,
            modifier = Modifier
                .padding(vertical = Medidas.xs)
                .clip(RoundedCornerShape(Medidas.s))
                .clickable { Acciones.abrirWeb(ctx, modelo.catalogo.web + "/terminos") }
                .padding(vertical = Medidas.m),
        )
        Spacer(Modifier.height(Medidas.s))
        BotonPrimario(
            "Pagar ${pesos(oferta.precio * cantidad)}",
            onClick = {
                intento = true
                if (nombreOk && correoOk) modelo.comprar(cantidad, nombre, correo)
            },
            cargando = compra is Compra.Apartando,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EstadoCompra(compra: Compra, modelo: AppModelo, verBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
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
