package mx.experiencebt.boletos.ui.tickets

import android.util.Patterns
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.ExperimentalFoundationApi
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
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Asistente
import mx.experiencebt.boletos.data.CamposCompra
import mx.experiencebt.boletos.data.Codigo
import mx.experiencebt.boletos.data.Desglose
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.FaseApartado
import mx.experiencebt.boletos.data.Lugar
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.RelojApartado
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.EstadoApartado
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.EstadoPromo
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.sinCortes
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Instant
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.layout.widthIn

/**
 * Comprar, paso Pagar: una pantalla completa (no una hoja) con el resumen del evento y de los lugares apartados, tus
 * datos, el código (si tienes uno), el desglose que manda la API y, abajo, el único primario «Pagar $total». El reloj
 * del apartado va en el encabezado; sin apartado vivo no se piden datos. El cobro sigue siendo el de siempre: la
 * página segura del evento en una pestaña del sistema.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun PantallaPagar(
    modelo: AppModelo,
    evento: Evento,
    portada: String?,
    lineas: List<Pair<Oferta, Int>>,
    desglose: Desglose?,
    datos: CamposCompra,
    web: String,
    apartado: EstadoApartado,
    promo: EstadoPromo,
    reapartar: () -> Unit,
    cerrar: () -> Unit,
    pagar: (nombre: String, correo: String, asistentes: List<Asistente>) -> Unit,
) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val compra by modelo.compra.collectAsStateWithLifecycle()
    val lugar by modelo.lugar.collectAsStateWithLifecycle()
    val demo = BuildConfig.DEMO && (Demo.pantalla == "datos-asistentes" || Demo.pantalla == "comprar-pagar")
    var nombre by rememberSaveable { mutableStateOf(if (demo) "Persona de Prueba" else "") }
    var correo by rememberSaveable { mutableStateOf(if (demo) "prueba@ejemplo.com" else "") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val nombreOk = nombre.trim().length >= 3
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    // Un bloque por boleto, en el orden en que se apartan (ronda 9 §1.6): «Boleto 1 · General».
    val etiquetas = lineas.flatMap { (o, n) -> List(n) { o.nombre } }
    var asistentes by remember(etiquetas) { mutableStateOf(List(etiquetas.size) { Asistente() }) }
    val asistentesOk = !datos.pideAsistentes || asistentes.all { it.completo(datos) }
    val campos = coloresCampo()
    val formaCampo = RoundedCornerShape(Medidas.radioFila)
    val desplazamiento = rememberScrollState()
    val alcance = rememberCoroutineScope()
    val rqDatos = remember { BringIntoViewRequester() }
    val rqAsistentes = remember { BringIntoViewRequester() }
    val ap = (apartado as? EstadoApartado.Listo)?.a

    PantallaCompleta(cerrar) {
        Column(Modifier.fillMaxSize().wrapContentWidth(Alignment.CenterHorizontally).widthIn(max = 760.dp).fillMaxWidth().statusBarsPadding().imePadding()) {
            CabeceraPagar(ap?.expira, cerrar)
            if (ap == null) {
                Box(Modifier.weight(1f).fillMaxWidth().padding(horizontal = Medidas.margen), contentAlignment = Alignment.Center) {
                    EsperaApartado(apartado is EstadoApartado.Pidiendo, reapartar)
                }
                return@Column
            }
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(desplazamiento)
                    .padding(horizontal = Medidas.margen).padding(top = Medidas.s, bottom = Medidas.l),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                TarjetaEvento(evento, portada, lineas, ap.lugares)

                // Tus datos.
                Column(
                    Modifier.fillMaxWidth().superficie(24.dp).padding(Medidas.l).bringIntoViewRequester(rqDatos),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icono3D(Modulo.Cuenta, lado = 40.dp)
                        Spacer(Modifier.width(Medidas.m))
                        Column(Modifier.weight(1f)) {
                            Text(
                                "¿A nombre de quién?", style = MaterialTheme.typography.titleMedium, color = p.texto,
                                modifier = Modifier.semantics { heading() },
                            )
                            Text(
                                "Te mandamos los QR a tu correo y quedan en Mis boletos.",
                                style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                            )
                        }
                    }
                    // Con turno de la fila virtual: cuánto le queda al pase para apartar.
                    lugar?.expira?.takeIf { lugar?.pase != null }?.let { TurnoRestante(it) }
                    Spacer(Modifier.height(Medidas.m))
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
                }

                if (datos.pideAsistentes) {
                    Column(Modifier.fillMaxWidth().superficie(24.dp).padding(Medidas.l).bringIntoViewRequester(rqAsistentes)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icono3D(Modulo.Equipo, lado = 40.dp)
                            Spacer(Modifier.width(Medidas.m))
                            Column(Modifier.weight(1f)) {
                                Text(
                                    "Datos de los asistentes", style = MaterialTheme.typography.titleMedium, color = p.texto,
                                    modifier = Modifier.semantics { heading() },
                                )
                                Text(
                                    "Cada boleto va a nombre de quien entra.", style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                                )
                            }
                        }
                        etiquetas.forEachIndexed { i, oferta ->
                            BloqueAsistente(
                                titulo = "Boleto ${i + 1} · $oferta", datos = datos, valor = asistentes[i], intento = intento,
                                colores = campos, forma = formaCampo,
                            ) { nuevo -> asistentes = asistentes.toMutableList().also { it[i] = nuevo } }
                        }
                    }
                }

                CodigoPromo(modelo, promo)

                // Cómo se paga: solo lo que la app ya hace (la página segura del evento, con tarjeta).
                Row(
                    Modifier.fillMaxWidth().superficie(24.dp).border(2.dp, p.acento, RoundedCornerShape(24.dp))
                        .padding(Medidas.l)
                        .semantics(mergeDescendants = true) { stateDescription = "Elegido" },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono3D(Modulo.Pago, lado = 40.dp)
                    Spacer(Modifier.width(Medidas.m))
                    Column(Modifier.weight(1f)) {
                        Text("Pagar con tarjeta", style = MaterialTheme.typography.titleMedium, color = p.texto)
                        Text(
                            "Pagas en la página segura del evento. Nunca guardamos los datos de tu tarjeta.",
                            style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                        )
                    }
                    Spacer(Modifier.width(Medidas.s))
                    Box(Modifier.size(26.dp).clip(CircleShape).background(p.acento), contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.Check, null, tint = p.sobreAcento, modifier = Modifier.size(16.dp))
                    }
                }

                Desglosado(lineas, desglose)
            }
            // Barra de abajo: el único primario y lo legal.
            val forma = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
            Column(
                Modifier.fillMaxWidth()
                    .shadow(if (p.oscuro) 0.dp else 14.dp, forma, clip = false, ambientColor = Color.Black.copy(alpha = 0.08f), spotColor = Color.Black.copy(alpha = 0.14f))
                    .clip(forma).background(p.superficie)
                    .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
                    .navigationBarsPadding()
                    .padding(horizontal = Medidas.margen, vertical = Medidas.m),
            ) {
                BotonPrimario(
                    desglose?.let { "Pagar ${pesos(it.total)}" } ?: "Pagar",
                    onClick = {
                        intento = true
                        if (nombreOk && correoOk && asistentesOk) {
                            pagar(nombre, correo, asistentes)
                        } else {
                            alcance.launch { if (!nombreOk || !correoOk) rqDatos.bringIntoView() else rqAsistentes.bringIntoView() }
                        }
                    },
                    icono = Icons.Outlined.Lock,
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
                    legal, style = MaterialTheme.typography.bodySmall, color = p.apagado, textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(top = Medidas.s),
                )
            }
        }
    }
}

/** Atrás, «Pagar» y el reloj del apartado (solo si hay un apartado real con vencimiento). */
@Composable
private fun CabeceraPagar(expira: Instant?, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    var ahora by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(expira) {
        while (expira != null) {
            ahora = Instant.now()
            if (!ahora.isBefore(expira)) break
            delay(1_000)
        }
    }
    val quedan = expira?.let { RelojApartado.restantes(it, ahora) }
    val fase = quedan?.let { RelojApartado.fase(it) }
    LaunchedEffect(fase) {
        if (fase == FaseApartado.ULTIMOS) Hapticos.aviso(vista)
    }
    val ultimos = fase != null && fase != FaseApartado.VIGENTE
    TopeLetra(1.3f) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", cerrar)
            Column(Modifier.weight(1f).padding(horizontal = Medidas.m)) {
                Text("Pagar", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
                if (quedan != null) {
                    Text(
                        RelojApartado.titulo(quedan), style = MaterialTheme.typography.bodySmall,
                        color = if (ultimos) p.aviso else p.apagado,
                        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    )
                }
            }
            if (quedan != null) {
                Row(
                    Modifier
                        .heightIn(min = 40.dp).clip(CircleShape)
                        .background(if (ultimos) p.aviso.copy(alpha = 0.16f) else p.superficie)
                        .then(if (p.oscuro) Modifier.border(1.dp, p.linea, CircleShape) else Modifier)
                        .padding(horizontal = 14.dp)
                        .clearAndSetSemantics { contentDescription = RelojApartado.descripcion(quedan) },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.Timer, null, tint = if (ultimos) p.aviso else p.texto, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(RelojApartado.reloj(quedan), style = Dato.chico, color = if (ultimos) p.aviso else p.texto, maxLines = 1)
                }
            }
        }
    }
}

/** El evento y lo apartado: foto, nombre y fecha; zona, fila y lugares (solo lo que la API dijo). */
@Composable
private fun TarjetaEvento(evento: Evento, portada: String?, lineas: List<Pair<Oferta, Int>>, lugares: List<Lugar>) {
    val p = LocalPaleta.current
    val cantidad = lineas.sumOf { it.second }
    val fecha = evento.inicia?.let { fechaSinRomper(Fechas.diaYHora(it)) }
    val sede = evento.extra.sede?.nombre
    val filas = lugares.mapNotNull { it.fila?.trim()?.takeIf { f -> f.isNotEmpty() } }.distinct()
    val numeros = lugares.mapNotNull { it.numero?.trim()?.takeIf { n -> n.isNotEmpty() } }
    val zona = lineas.joinToString(", ") { it.first.nombre }
    val datos = buildList {
        add((if (evento.extra.modoMapa) "Zona" else "Boleto") to zona)
        if (filas.isNotEmpty()) add("Fila" to filas.joinToString(", "))
        if (numeros.isNotEmpty()) {
            add((if (numeros.size == 1) "Lugar" else "Lugares") to numerosTexto(numeros))
        } else {
            add("Boletos" to "$cantidad")
        }
    }
    Column(
        Modifier.fillMaxWidth().superficie(24.dp).padding(Medidas.l),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(84.dp).clip(RoundedCornerShape(18.dp)).background(p.superficie2)) {
                ImagenCliente(
                    portada, null, Modifier.fillMaxSize(),
                    respaldo = { Box(Modifier.fillMaxSize().background(p.acento.copy(alpha = 0.22f))) },
                )
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text(
                    evento.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2,
                    overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() },
                )
                if (fecha != null) Text(fecha, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                if (sede != null) Text(sede, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Spacer(Modifier.height(Medidas.m))
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
        Spacer(Modifier.height(Medidas.m))
        val grande = LocalDensity.current.fontScale >= 1.4f
        if (grande) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                datos.forEach { (t, v) ->
                    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, verticalAlignment = Alignment.CenterVertically) {
                        Etiqueta(t, Modifier.weight(1f))
                        Text(v, style = MaterialTheme.typography.titleMedium, color = p.texto, textAlign = TextAlign.End, modifier = Modifier.weight(1.4f))
                    }
                }
            }
        } else {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
                datos.forEach { (t, v) ->
                    Column(Modifier.weight(1f).semantics(mergeDescendants = true) { }) {
                        Etiqueta(t)
                        Text(v, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

/** «11–12» si son seguidos; si no, «11, 14». */
private fun numerosTexto(nums: List<String>): String {
    val enteros = nums.map { it.toIntOrNull() }
    if (nums.size > 1 && enteros.all { it != null }) {
        val orden = enteros.filterNotNull().sorted()
        return if (orden.zipWithNext().all { (a, b) -> b == a + 1 }) "${orden.first()}–${orden.last()}" else orden.joinToString(", ")
    }
    return nums.joinToString(", ")
}

/** El desglose que manda la API: sin él solo se ve la raya del total (nunca un total inventado). */
@Composable
private fun Desglosado(lineas: List<Pair<Oferta, Int>>, d: Desglose?) {
    val p = LocalPaleta.current
    val cantidad = lineas.sumOf { it.second }
    val concepto = lineas.singleOrNull()?.let { (o, n) -> "$n × ${o.nombre}" } ?: if (cantidad == 1) "1 boleto" else "$cantidad boletos"
    Column(Modifier.fillMaxWidth().superficie(24.dp).padding(Medidas.l), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Resumen", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.semantics { heading() })
        RenglonImporte(concepto, d?.let { pesos(it.subtotal) } ?: "—")
        if (d != null) {
            if (d.cargos > 0.004) RenglonImporte("Cargo por servicio", pesos(d.cargos))
            if (d.iva > 0.004) RenglonImporte("IVA", pesos(d.iva))
            if (d.descuento > 0.004) RenglonImporte("Descuento", "−" + pesos(d.descuento), color = p.exito)
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
        Row(
            Modifier.fillMaxWidth().semantics(mergeDescendants = true) {
                contentDescription = d?.let { "Total ${pesos(it.total)}" } ?: "Total por calcular"
            },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Total", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
            Text(d?.let { pesos(it.total) } ?: "—", style = Dato.medio.copy(fontWeight = FontWeight.Bold), color = p.texto)
        }
    }
}

@Composable
private fun RenglonImporte(texto: String, importe: String, color: Color = LocalPaleta.current.texto) {
    val p = LocalPaleta.current
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { }, verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(Medidas.m))
        Text(importe, style = Dato.normal, color = color, maxLines = 1)
    }
}

/** «Agregar código» (§2.4): plegable; el código de promoción se valida con la API y baja el total. */
@Composable
private fun CodigoPromo(modelo: AppModelo, promo: EstadoPromo) {
    val p = LocalPaleta.current
    var abierto by rememberSaveable { mutableStateOf(promo.aplicado != null) }
    var texto by rememberSaveable { mutableStateOf(promo.aplicado.orEmpty()) }
    Column(Modifier.fillMaxWidth().superficie(24.dp)) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 68.dp)
                .clip(RoundedCornerShape(24.dp))
                .clickable(role = Role.Button) { abierto = !abierto }
                .padding(horizontal = Medidas.l, vertical = Medidas.m)
                .semantics { stateDescription = if (abierto) "Abierto" else "Cerrado" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icono3D(Modulo.Comprar, lado = 40.dp)
            Spacer(Modifier.width(Medidas.m))
            Text(
                promo.aplicado?.let { "Código aplicado · $it" } ?: "Agregar código",
                style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f),
            )
            Icon(if (abierto) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, null, tint = p.apagado)
        }
        AnimatedVisibility(abierto) {
            Column(Modifier.padding(start = Medidas.l, end = Medidas.l, bottom = Medidas.l)) {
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
