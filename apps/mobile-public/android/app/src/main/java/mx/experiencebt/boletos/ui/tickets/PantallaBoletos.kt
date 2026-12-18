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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.VerifiedUser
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.components.BotonCromo
import mx.experiencebt.boletos.ui.components.BotonVidrio
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.FormaBoleto
import mx.experiencebt.boletos.ui.components.IconoTinta
import mx.experiencebt.boletos.ui.components.Perforacion
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.Geist
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Instant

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
                .padding(horizontal = 20.dp)
                .padding(bottom = 120.dp),
        ) {
            Spacer(Modifier.height(18.dp))
            mx.experiencebt.boletos.ui.components.TituloSeccion(
                "Boletos oficiales", mx.experiencebt.boletos.ui.Pestana.Boletos.color,
                subtitulo = "${c.nombre} ${c.edicion} · ${c.fechas}",
            )
            Spacer(Modifier.height(20.dp))

            if (!abierta) {
                Tarjeta(Modifier.fillMaxWidth()) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconoTinta(Icons.Outlined.Schedule, mx.experiencebt.boletos.ui.Pestana.Boletos.color, lado = 44.dp)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(c.ventaCerradaTitulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                                Text(c.ventaCerradaTexto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            }
                        }
                        Spacer(Modifier.height(14.dp))
                        BotonVidrio(
                            if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 380) "Recordármelo" else "Recordármelo en mi calendario",
                            onClick = {
                                Acciones.agendar(ctx, "Abre la venta: ${c.nombre} ${c.edicion}", listo?.evento?.ventaInicia ?: Instant.parse("2027-01-15T16:00:00Z"), c.web + "/boletos")
                            },
                            icono = Icons.Outlined.CalendarMonth,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
                Spacer(Modifier.height(16.dp))
            }

            when {
                carga is Carga.Cargando && listo == null -> Esqueleto()
                carga is Carga.Error -> Tarjeta(Modifier.fillMaxWidth()) {
                    Column {
                        Text(
                            if ((carga as Carga.Error).sinRed) "Sin conexión" else "No pudimos cargar los boletos",
                            style = MaterialTheme.typography.titleMedium, color = p.texto,
                        )
                        Spacer(Modifier.height(4.dp))
                        Text((carga as Carga.Error).mensaje, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                        Spacer(Modifier.height(14.dp))
                        BotonCromo("Reintentar", onClick = modelo::recargar, modifier = Modifier.fillMaxWidth())
                    }
                }
                oferta != null -> BoletoGeneral(oferta, cantidad, abierta, c.beneficios) { cantidad = it }
            }

            Spacer(Modifier.height(18.dp))
            Row(verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.VerifiedUser, null, tint = p.exito, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Text(c.avisoExclusividad, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.Lock, null, tint = p.apagado, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Text("Pago seguro en la página de cobro del evento: tarjeta, SPEI u OXXO.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            }
        }

        // Barra de compra fija sobre la navegación.
        Row(
            Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .background(p.superficie)
                .drawBehind { drawLine(p.linea, androidx.compose.ui.geometry.Offset(0f, 0f), androidx.compose.ui.geometry.Offset(size.width, 0f), 1.dp.toPx()) }
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Total", style = MaterialTheme.typography.labelMedium, color = p.apagado)
                Text(
                    pesos((oferta?.precio ?: 50.0) * cantidad),
                    fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, color = p.texto,
                )
            }
            BotonCromo(
                if (abierta) "Continuar" else "Abre el 15 ene",
                onClick = { hoja = true },
                habilitado = abierta && oferta != null,
                modifier = Modifier.width(190.dp),
            )
        }
    }

    if (hoja && oferta != null) {
        ModalBottomSheet(onDismissRequest = { if (compra !is Compra.Apartando) hoja = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = p.superficie) {
            HojaDatos(modelo, cantidad, oferta)
        }
    }

    EstadoCompra(compra, modelo, verBoleto)
}

@Composable
private fun BoletoGeneral(oferta: Oferta, cantidad: Int, abierta: Boolean, beneficios: List<String>, cambiar: (Int) -> Unit) {
    val p = LocalPaleta.current
    val forma = FormaBoleto(corteY = 0.66f)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(forma)
            .background(Cromo.brocha(1100f, 700f))
            .border(1.dp, Color(0xFF8F97A2).copy(alpha = 0.6f), forma)
            .padding(22.dp),
    ) {
        Etiqueta("Acceso general", color = Color(0xFF2A2F36))
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.Bottom) {
            Text(oferta.nombre, style = MaterialTheme.typography.headlineSmall, color = Color(0xFF07080A), modifier = Modifier.weight(1f))
            Text(pesos(oferta.precio), fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 34.sp, color = Color(0xFF07080A))
        }
        Spacer(Modifier.height(12.dp))
        beneficios.forEach {
            Row(Modifier.padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.CheckCircle, null, tint = Color(0xFF1E2329), modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(it, style = MaterialTheme.typography.bodyMedium, color = Color(0xFF1E2329))
            }
        }
        Spacer(Modifier.height(22.dp))
        // Perforación punteada a la altura de las muescas.
        Perforacion(Color(0xFF07080A).copy(alpha = 0.4f))
        Spacer(Modifier.height(14.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Cantidad", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
                Text("Máximo ${oferta.maxPorOrden} por compra", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
            }
            val colores = IconButtonDefaults.filledIconButtonColors(
                containerColor = Color(0xFF07080A), contentColor = Color.White,
                disabledContainerColor = Color(0xFF07080A).copy(alpha = 0.15f), disabledContentColor = Color(0xFF07080A).copy(alpha = 0.4f),
            )
            FilledIconButton(onClick = { cambiar(cantidad - 1) }, enabled = cantidad > 1, colors = colores, modifier = Modifier.size(48.dp).semantics { contentDescription = "Quitar un acceso" }) {
                Icon(Icons.Outlined.Remove, null)
            }
            Text("$cantidad", fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, color = Color(0xFF07080A), modifier = Modifier.padding(horizontal = 16.dp))
            FilledIconButton(onClick = { cambiar(cantidad + 1) }, enabled = cantidad < oferta.maxPorOrden, colors = colores, modifier = Modifier.size(48.dp).semantics { contentDescription = "Agregar un acceso" }) {
                Icon(Icons.Outlined.Add, null)
            }
        }
        if (!abierta) {
            Spacer(Modifier.height(10.dp))
            Text("Arma tu compra desde hoy; el pago se habilita al abrir la venta.", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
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

    Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp).navigationBarsPadding().imePadding().padding(bottom = 16.dp)) {
        Text("¿A nombre de quién?", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(4.dp))
        Text("Te mandamos los QR a tu correo y quedan en Mis boletos.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        Spacer(Modifier.height(18.dp))
        OutlinedTextField(
            value = nombre, onValueChange = { nombre = it }, label = { Text("Nombre completo") }, singleLine = true,
            isError = intento && !nombreOk, supportingText = if (intento && !nombreOk) ({ Text("Escribe tu nombre") }) else null,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
            colors = campos, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = correo, onValueChange = { correo = it }, label = { Text("Correo electrónico") }, singleLine = true,
            isError = intento && !correoOk, supportingText = if (intento && !correoOk) ({ Text("Revisa tu correo") }) else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done),
            colors = campos, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(14.dp))
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(p.superficie2).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("$cantidad × ${oferta.nombre}", style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f))
            Text(pesos(oferta.precio * cantidad), style = MaterialTheme.typography.titleMedium, color = p.texto)
        }
        Spacer(Modifier.height(12.dp))
        Text(
            "Al pagar aceptas los términos y el aviso de privacidad",
            style = MaterialTheme.typography.labelMedium.copy(textDecoration = TextDecoration.Underline),
            color = p.apagado,
            modifier = Modifier
                .clip(RoundedCornerShape(8.dp))
                .clickable { Acciones.abrirWeb(ctx, modelo.catalogo.web + "/terminos") }
                .padding(vertical = 12.dp),
        )
        Spacer(Modifier.height(14.dp))
        BotonCromo(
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
        Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp).navigationBarsPadding().padding(bottom = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            val (icono, color, titulo, texto) = when (compra) {
                is Compra.Revisando -> Cuatro(Icons.Outlined.HourglassTop, p.foco, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
                is Compra.Pendiente -> Cuatro(Icons.Outlined.Schedule, p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
                is Compra.Lista -> Cuatro(Icons.Outlined.CheckCircle, p.exito, "¡Listo, ya tienes tus boletos!", "Tus QR están guardados y funcionan sin señal.")
                is Compra.Fallo -> Cuatro(Icons.Outlined.Schedule, p.error, "No se completó la compra", compra.mensaje)
                else -> return@Column
            }
            IconoTinta(icono, color, lado = 64.dp)
            Spacer(Modifier.height(14.dp))
            Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto)
            Spacer(Modifier.height(6.dp))
            Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.apagado)
            Spacer(Modifier.height(20.dp))
            AnimatedVisibility(compra !is Compra.Revisando) {
                BotonCromo(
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

private data class Cuatro(val icono: androidx.compose.ui.graphics.vector.ImageVector, val color: Color, val titulo: String, val texto: String)

@Composable
private fun Esqueleto() {
    val p = LocalPaleta.current
    Box(Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(22.dp)).background(p.superficie2))
}

