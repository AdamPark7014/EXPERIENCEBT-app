package mx.experiencebt.boletos.ui.tickets

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.RotateLeft
import androidx.compose.material.icons.automirrored.outlined.RotateRight
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.ViewInAr
import androidx.compose.material.icons.outlined.ZoomOutMap
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.TipoZona
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.PildoraVidrio
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.Inter
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import org.json.JSONObject
import mx.experiencebt.boletos.ui.components.LocalAncho
import androidx.compose.foundation.layout.fillMaxHeight

private val FondoEscena = Color(0xFF0B0B0C)
private val SolapeHoja = 28.dp
private val AnchoZonas = 420.dp

/**
 * Comprar, paso Zona: el recinto en 3D (el mismo de la tienda) o en plano ocupa la parte alta a sangre, con el
 * encabezado encima; abajo, una hoja redondeada «Elige tu zona» con una tarjeta por zona y la barra fija con la zona
 * elegida, su total y el paso que sigue («Elegir lugares», «Continuar» o «Avisarme»). Tocar una zona sienta la cámara
 * ahí y abre su cantidad en la misma tarjeta; los lugares se eligen en [ElegirLugares], que comparte la misma escena 3D.
 */
@Composable
fun ElegirZona(
    mapa: MapaZonas,
    crudo: JSONObject?,
    ofertas: List<Oferta>,
    nombre: String?,
    /** «sáb 20 mar 2027 · 20:00», bajo el nombre del evento. */
    fecha: String?,
    /** Arte del evento para la pantalla del escenario. */
    cartel: String?,
    elegida: String?,
    cantidad: Int,
    maximo: (ZonaVenta) -> Int,
    butacas: List<Butaca>,
    cambiar: (ZonaVenta, Int) -> Unit,
    cargarButacas: suspend (String) -> Result<List<Butaca>>,
    elegirButacas: (ZonaVenta, List<Butaca>) -> Unit,
    /** Volver (cuando Comprar es una pantalla apilada); null en la pestaña. */
    alVolver: (() -> Unit)?,
    /** Con la venta abierta y el código de preventa listo, «Continuar» lleva a Pagar. */
    puedeContinuar: Boolean,
    continuar: () -> Unit,
    /** Total con cargos e IVA que ya cotizó la API; null mientras llega (la barra muestra el subtotal). */
    totalConCargos: Double?,
    /** Venta cerrada: en lugar del primario va «Avisarme». */
    sinVenta: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier,
    /** Franjas y preventa, arriba de las tarjetas (dentro de la hoja). */
    avisos: @Composable ColumnScope.() -> Unit = {},
    /** Notas al pie de la lista. */
    pie: @Composable ColumnScope.() -> Unit = {},
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    val control = remember { ControlRecinto() }
    DisposableEffect(control) { onDispose { control.destruir() } }
    var plano by rememberSaveable { mutableStateOf(false) }
    // Desde dónde está sentada la cámara (oferta); null = la sala completa.
    var desde by rememberSaveable { mutableStateOf(elegida) }
    var eligiendo by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla == "comprar-lugares") }
    var ampliada by rememberSaveable { mutableStateOf(false) }
    val sin3d = crudo == null || control.estado == ControlRecinto.Estado.FALLA
    val enPlano = plano || sin3d
    val zona = mapa.zonas.firstOrNull { it.ofertaId == elegida }
    val lugar = butacas.firstOrNull()?.mapaId
    val sentado = desde != null && !enPlano

    LaunchedEffect(control.estado, desde, lugar, enPlano, eligiendo) {
        if (control.estado == ControlRecinto.Estado.LISTO && !eligiendo) control.ver(desde, lugar.takeIf { desde == elegida })
    }
    val elegir: (ZonaVenta) -> Unit = { z ->
        Hapticos.seleccion(vista)
        desde = z.ofertaId
        if (z.ofertaId != elegida) cambiar(z, 1)
    }

    // Escena oscura bajo la barra de estado: íconos claros mientras esta pantalla (apilada) está arriba.
    val ctx = LocalContext.current
    DisposableEffect(alVolver != null) {
        val w = (ctx as? android.app.Activity)?.window
        val barras = w?.let { androidx.core.view.WindowCompat.getInsetsController(it, it.decorView) }
        val claras = barras?.isAppearanceLightStatusBars
        if (alVolver != null) barras?.isAppearanceLightStatusBars = false
        onDispose { if (barras != null && claras != null) barras.isAppearanceLightStatusBars = claras }
    }
    val barraEstado = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val barraNavegacion = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()

    Box(modifier.fillMaxSize()) {
    // Con Lugares encima, lo de abajo no se lee ni se toca con el lector de pantalla.
    BoxWithConstraints(Modifier.fillMaxSize().then(if (eligiendo) Modifier.clearAndSetSemantics { } else Modifier)) {
        val alto = maxHeight
        // Tableta en horizontal: el recinto ocupa toda la altura y las zonas van en una columna a la derecha.
        val lado = LocalAncho.current.doble
        val escena by animateDpAsState(
            if (ampliada) (alto * 0.22f).coerceAtLeast(150.dp) else (alto * 0.46f).coerceIn(230.dp, 440.dp),
            tween(220), label = "escena",
        )

        // Escena a sangre: 3D (o plano) con el encabezado encima.
        Box(
            (if (lado) Modifier.align(Alignment.CenterStart).width(maxWidth - AnchoZonas + SolapeHoja).fillMaxHeight()
            else Modifier.align(Alignment.TopCenter).fillMaxWidth().height(escena + SolapeHoja)).background(FondoEscena),
        ) {
            if (enPlano) {
                PlanoZonas(mapa, elegida, elegir, Modifier.fillMaxSize().padding(top = 64.dp + barraEstado, bottom = SolapeHoja + 4.dp))
            } else if (!eligiendo && crudo != null) {
                Recinto3D(
                    crudo, ofertas, hexDe(p.acento), nombre, cartel, control,
                    alZona = { id -> mapa.zonas.firstOrNull { it.ofertaId == id && !it.agotada }?.let(elegir) },
                    modifier = Modifier.fillMaxSize(),
                )
            }
            // En columna, la escena se mete debajo de la hoja: lo que va a la derecha se recorre para no quedar tapado.
            val tapado = if (lado) SolapeHoja else 0.dp
            // Un velo arriba para que el encabezado se lea sobre cualquier escena.
            Box(Modifier.fillMaxWidth().height(96.dp + barraEstado).background(Brush.verticalGradient(listOf(Color(0xCC000000), Color.Transparent))))
            if (control.estado == ControlRecinto.Estado.CARGANDO && !enPlano) {
                Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = Color.White, strokeWidth = 2.5.dp)
                    Spacer(Modifier.height(Medidas.m))
                    Text("Preparando el recinto", style = MaterialTheme.typography.bodyMedium, color = Color.White)
                }
            }
            TopeLetra(1.3f) {
                Row(
                    Modifier.fillMaxWidth().statusBarsPadding().padding(start = 12.dp, end = 12.dp + tapado, top = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (alVolver != null) {
                        BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", alVolver, vidrio = true)
                    } else {
                        Spacer(Modifier.size(48.dp))
                    }
                    Column(Modifier.weight(1f).padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            nombre.orEmpty(), style = MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 1,
                            textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
                        )
                        if (fecha != null) {
                            Text(fecha, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.85f), maxLines = 1)
                        }
                    }
                    if (crudo != null && control.estado != ControlRecinto.Estado.FALLA) {
                        BotonRedondo(
                            if (plano) Icons.Outlined.ViewInAr else Icons.Outlined.Map,
                            if (plano) "Ver el recinto en 3D" else "Ver el plano",
                            { plano = !plano }, vidrio = true,
                        )
                    } else {
                        Spacer(Modifier.size(48.dp))
                    }
                }
            }
            // Girar y acercar, sobre la escena (nunca tapan el encabezado ni la hoja).
            if (!enPlano && control.estado == ControlRecinto.Estado.LISTO && !ampliada) {
                Column(
                    Modifier.align(Alignment.CenterEnd).padding(end = 12.dp + tapado, top = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    BotonRedondo(Icons.AutoMirrored.Outlined.RotateLeft, "Girar a la izquierda", { control.girar(-1) }, vidrio = true, lado = 44.dp)
                    BotonRedondo(Icons.AutoMirrored.Outlined.RotateRight, "Girar a la derecha", { control.girar(1) }, vidrio = true, lado = 44.dp)
                    BotonRedondo(Icons.Outlined.Add, "Acercar", { control.acercar(0.75) }, vidrio = true, lado = 44.dp)
                    BotonRedondo(Icons.Outlined.Remove, "Alejar", { control.acercar(1.35) }, vidrio = true, lado = 44.dp)
                }
            }
            // Qué se está viendo (se anuncia al lector de pantalla) y cómo volver a la sala completa.
            TopeLetra(1.3f) {
                Row(
                    Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 12.dp, end = 12.dp + tapado, bottom = if (lado) barraNavegacion + 14.dp else SolapeHoja + 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    val texto = when {
                        crudo != null && control.estado == ControlRecinto.Estado.FALLA ->
                            "El 3D no está disponible en este equipo. Te mostramos el plano."
                        enPlano -> "Pellizca para acercar"
                        lugar != null && desde == elegida -> "Así se ve desde tu lugar"
                        sentado -> "Así se ve desde ${mapa.zonas.firstOrNull { it.ofertaId == desde }?.nombre}"
                        else -> "Toca una zona para ver desde ahí"
                    }
                    PildoraVidrio(texto, Modifier.weight(1f, fill = false).semantics { liveRegion = LiveRegionMode.Polite })
                    if (sentado) {
                        Spacer(Modifier.width(8.dp))
                        PildoraVidrio("Ver todo", icono = Icons.Outlined.ZoomOutMap, onClick = { desde = null })
                    }
                }
            }
        }

        // Hoja «Elige tu zona».
        val formaHoja = if (lado) RoundedCornerShape(topStart = 28.dp, bottomStart = 28.dp) else RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
        // Los íconos de la barra de estado van en blanco por la escena: también necesitan fondo oscuro sobre la hoja.
        if (lado) Box(Modifier.align(Alignment.TopEnd).width(AnchoZonas).height(barraEstado + SolapeHoja).background(FondoEscena))
        Column(
            (if (lado) Modifier.align(Alignment.CenterEnd).width(AnchoZonas).fillMaxHeight().padding(top = barraEstado)
            else Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(alto - escena)).clip(formaHoja).background(p.fondo),
        ) {
            if (lado) Spacer(Modifier.height(Medidas.l)) else Box(
                Modifier.fillMaxWidth().heightIn(min = 40.dp)
                    .clickable(role = Role.Button, onClickLabel = if (ampliada) "Mostrar más del recinto" else "Ampliar la lista") { ampliada = !ampliada },
                contentAlignment = Alignment.Center,
            ) { Box(Modifier.size(38.dp, 5.dp).clip(CircleShape).background(p.apagado.copy(alpha = 0.35f))) }
            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
                    .padding(horizontal = Medidas.l).padding(bottom = 116.dp + barraNavegacion),
            ) {
                Text(
                    "Elige tu zona", style = MaterialTheme.typography.headlineSmall, color = p.texto,
                    modifier = Modifier.padding(horizontal = 4.dp, vertical = Medidas.xs).semantics { heading() },
                )
                Spacer(Modifier.height(Medidas.s))
                avisos()
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    mapa.lista.forEach { z ->
                        val esta = z.ofertaId == elegida
                        TarjetaZona(z, esta, tocar = { elegir(z) }) {
                            DetalleZona(
                                z, cantidad, maximo(z), butacas, cambiar = { cambiar(z, it) },
                                elegirLugares = { eligiendo = true }.takeIf { z.tipo == TipoZona.SENTADO },
                                mejoresLugares = continuar.takeIf { puedeContinuar && z.tipo == TipoZona.SENTADO },
                            )
                        }
                    }
                }
                Text(
                    "Precio por boleto. El total con cargos lo ves antes de pagar.",
                    style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    modifier = Modifier.padding(start = 4.dp, end = 4.dp, top = Medidas.m),
                )
                Spacer(Modifier.height(Medidas.l))
                pie()
            }
        }

        // Barra fija: la zona elegida, su total y el paso que sigue.
        val conLugares = butacas.isNotEmpty() && butacas.size == cantidad
        val total = totalConCargos ?: zona?.let { it.precio * cantidad }
        BarraComprar(
            etiqueta = if (zona == null || cantidad == 0) "Sin zona elegida" else "${boletosTexto(cantidad)} · ${zona.nombre}",
            valor = total?.takeIf { cantidad > 0 }?.let { pesos(it) } ?: "—",
            descripcion = if (zona == null || cantidad == 0) "Aún no eliges una zona" else "${boletosTexto(cantidad)} de ${zona.nombre}, ${pesos(total ?: 0.0)}",
            modifier = if (lado) Modifier.align(Alignment.BottomEnd).width(AnchoZonas) else Modifier.align(Alignment.BottomCenter),
        ) {
            when {
                sinVenta != null -> sinVenta()
                zona == null || cantidad == 0 -> BotonPrimario("Elige una zona", onClick = {}, habilitado = false, modifier = Modifier.widthIn(min = 150.dp))
                zona.tipo == TipoZona.SENTADO && !conLugares -> BotonPrimario(
                    "Elegir lugares", onClick = { eligiendo = true }, iconoFinal = Icons.AutoMirrored.Outlined.KeyboardArrowRight,
                    modifier = Modifier.widthIn(min = 160.dp),
                )
                else -> BotonPrimario(
                    "Continuar", onClick = continuar, habilitado = puedeContinuar, iconoFinal = Icons.AutoMirrored.Outlined.KeyboardArrowRight,
                    modifier = Modifier.widthIn(min = 160.dp),
                )
            }
        }
    }

    if (eligiendo && zona != null) {
        ElegirLugares(
            zona, mapa, maximo(zona), butacas, cargar = { cargarButacas(zona.ofertaId) },
            control = control, crudo = crudo, ofertas = ofertas, nombre = nombre, cartel = cartel, acento = hexDe(p.acento),
            listo = { l ->
                eligiendo = false
                desde = zona.ofertaId
                elegirButacas(zona, l)
                if (puedeContinuar) continuar()
            },
            cerrar = { eligiendo = false },
        )
    }
    }
}

internal fun hexDe(c: Color): String = "#%06X".format(c.toArgb() and 0xFFFFFF)

/** «1 boleto», «2 boletos». */
internal fun boletosTexto(n: Int): String = if (n == 1) "1 boleto" else "$n boletos"

/** Barra fija de abajo de la compra: lo que se lleva a la izquierda y el paso que sigue a la derecha. */
@Composable
internal fun BarraComprar(
    etiqueta: String,
    valor: String,
    modifier: Modifier = Modifier,
    descripcion: String? = null,
    accion: @Composable () -> Unit,
) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
    Row(
        modifier
            .fillMaxWidth()
            .shadow(if (p.oscuro) 0.dp else 14.dp, forma, clip = false, ambientColor = Color.Black.copy(alpha = 0.08f), spotColor = Color.Black.copy(alpha = 0.14f))
            .clip(forma)
            .background(p.superficie)
            .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
            .navigationBarsPadding()
            .padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.m, bottom = Medidas.m + 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TopeLetra(1.3f) {
            Column(
                Modifier.weight(1f).semantics(mergeDescendants = true) { if (descripcion != null) contentDescription = descripcion },
            ) {
                Text(etiqueta, style = MaterialTheme.typography.bodySmall, color = p.apagado, maxLines = 2)
                Text(valor, style = Dato.medio, color = p.texto, maxLines = 1)
            }
        }
        Spacer(Modifier.width(Medidas.m))
        TopeLetra(1.3f) { accion() }
    }
}

@Composable
private fun TarjetaZona(z: ZonaVenta, esta: Boolean, tocar: () -> Unit, detalle: @Composable () -> Unit) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(22.dp)
    Column(
        Modifier.fillMaxWidth().superficie(22.dp).then(if (esta) Modifier.border(2.5.dp, p.acento, forma) else Modifier),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .heightIn(min = 84.dp)
                .then(if (!z.agotada) Modifier.clickable(role = Role.Button, onClick = tocar) else Modifier)
                .padding(Medidas.m)
                .semantics(mergeDescendants = true) {
                    contentDescription = renglonZona(z).replace(" · ", ", ")
                    selected = esta
                },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier.size(60.dp).clip(RoundedCornerShape(16.dp))
                    .background(if (z.agotada) p.superficie2 else Color(z.color).copy(alpha = if (p.oscuro) 0.28f else 0.16f)),
                contentAlignment = Alignment.Center,
            ) { Icono3D(moduloDe(z), lado = 42.dp) }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(10.dp).clip(CircleShape).background(if (z.agotada) p.apagado else Color(z.color)))
                    Spacer(Modifier.width(7.dp))
                    Text(z.nombre, style = MaterialTheme.typography.titleMedium, color = if (z.agotada) p.apagado else p.texto)
                }
                Text(
                    if (z.agotada) "Agotado" else lineaZona(z), style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                )
                if (z.quedanPocos) {
                    Text("Quedan ${z.restantes}", style = MaterialTheme.typography.bodyMedium.copy(fontFamily = Inter), color = p.aviso)
                }
            }
            Spacer(Modifier.width(Medidas.s))
            Text(pesos(z.precio), style = Dato.medio, color = if (z.agotada) p.apagado else p.texto, maxLines = 1)
        }
        if (esta && !z.agotada) detalle()
    }
}

/** Una línea real de la zona, según cómo se vende (la API no manda descripciones). */
internal fun lineaZona(z: ZonaVenta): String = when (z.tipo) {
    TipoZona.SENTADO -> "Sentado, lugar numerado"
    TipoZona.DE_PIE -> "De pie, entrada general"
    TipoZona.MESAS -> "Mesas"
}

internal fun moduloDe(z: ZonaVenta): Modulo = when (z.tipo) {
    TipoZona.SENTADO -> Modulo.Asiento
    TipoZona.DE_PIE -> Modulo.Equipo
    TipoZona.MESAS -> Modulo.Comida
}

/** Cantidad y lugares de la zona elegida, dentro de su tarjeta. */
@Composable
private fun DetalleZona(
    z: ZonaVenta,
    cantidad: Int,
    maximo: Int,
    butacas: List<Butaca>,
    cambiar: (Int) -> Unit,
    elegirLugares: (() -> Unit)?,
    mejoresLugares: (() -> Unit)?,
) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    Column(Modifier.fillMaxWidth().padding(start = Medidas.m, end = Medidas.m, bottom = Medidas.m)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
        Spacer(Modifier.height(Medidas.s))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Boletos", style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f))
            Paso(Icons.Outlined.Remove, "Quitar un boleto de ${z.nombre}", cantidad > 0) {
                Hapticos.seleccion(vista)
                cambiar(cantidad - 1)
            }
            Text(
                "$cantidad", style = MaterialTheme.typography.titleLarge, color = p.texto, textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 44.dp).semantics {
                    liveRegion = LiveRegionMode.Polite
                    contentDescription = if (cantidad == 1) "1 boleto" else "$cantidad boletos"
                },
            )
            Paso(Icons.Outlined.Add, "Agregar un boleto de ${z.nombre}", cantidad < maximo) {
                Hapticos.seleccion(vista)
                cambiar(cantidad + 1)
            }
        }
        if (elegirLugares != null) {
            Spacer(Modifier.height(Medidas.xs))
            Text(
                if (butacas.isEmpty()) "Elige tus lugares o te damos los mejores juntos." else butacas.joinToString("   ") { it.nombre },
                style = MaterialTheme.typography.bodyMedium, color = if (butacas.isEmpty()) p.apagado else p.texto,
            )
            if (butacas.isEmpty() && mejoresLugares != null) {
                BotonTexto("Que me asignen los mejores lugares", onClick = mejoresLugares, modifier = Modifier.fillMaxWidth())
            } else if (butacas.isNotEmpty()) {
                BotonTexto("Cambiar lugares", onClick = elegirLugares, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun Paso(icono: ImageVector, etiqueta: String, activo: Boolean, accion: () -> Unit) {
    val p = LocalPaleta.current
    FilledIconButton(
        onClick = accion, enabled = activo, modifier = Modifier.size(48.dp),
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = p.superficie2, contentColor = p.texto,
            disabledContainerColor = p.superficie2, disabledContentColor = p.apagado.copy(alpha = 0.5f),
        ),
    ) { Icon(icono, contentDescription = etiqueta) }
}

/** Renglón de la lista: «VIP · $1,200 · Quedan 34». */
fun renglonZona(z: ZonaVenta): String = buildString {
    append(z.nombre).append(" · ").append(pesos(z.precio))
    when {
        z.agotada -> append(" · Agotado")
        z.quedanPocos -> append(" · Quedan ${z.restantes}")
    }
}

private val FondoPlano = Color(0xFF14161B)

/** El plano: decorativo para el lector de pantalla (lleva un resumen); se toca, se pellizca y se arrastra. */
@Composable
private fun PlanoZonas(mapa: MapaZonas, elegida: String?, alTocar: (ZonaVenta) -> Unit, modifier: Modifier) {
    val vista = LocalView.current
    var zoom by remember(mapa.limites) { mutableStateOf(1.0) }
    var panX by remember(mapa.limites) { mutableStateOf(0.0) }
    var panY by remember(mapa.limites) { mutableStateOf(0.0) }
    val medidor = rememberTextMeasurer()
    val estiloEscenario = TextStyle(fontFamily = Inter, fontSize = 13.sp, color = FondoPlano, textAlign = TextAlign.Center)
    val disponibles = mapa.zonas.count { !it.agotada }
    val resumen = "Plano del recinto con ${mapa.zonas.size} zonas, $disponibles disponibles. Elige tu zona en la lista."

    Canvas(
        modifier
            .clipToBounds()
            .clearAndSetSemantics { contentDescription = resumen }
            // Pellizco con dos dedos; con zoom, también arrastre con uno. En 1× un dedo deja pasar el desplazamiento
            // de la pantalla.
            .pointerInput(mapa.limites) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val evento = awaitPointerEvent()
                        val dedos = evento.changes.count { it.pressed }
                        if (dedos > 1 || zoom > 1.0) {
                            val factor = evento.calculateZoom()
                            val mov = evento.calculatePan()
                            val centro = evento.calculateCentroid(useCurrent = false)
                            if (factor != 1f || mov != Offset.Zero) {
                                val (z, px, py) = Encuadre.gesto(
                                    zoom, panX, panY,
                                    if (centro.isSpecified) centro.x.toDouble() else size.width / 2.0,
                                    if (centro.isSpecified) centro.y.toDouble() else size.height / 2.0,
                                    factor.toDouble(), mov.x.toDouble(), mov.y.toDouble(),
                                )
                                zoom = z
                                panX = px
                                panY = py
                                evento.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        }
                    } while (evento.changes.any { it.pressed })
                }
            }
            .pointerInput(mapa) {
                detectTapGestures { o ->
                    val v = Encuadre.ajustar(mapa.limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
                    val z = mapa.zonaEn(v.aMapa(o.x.toDouble(), o.y.toDouble()))
                    if (z != null && !z.agotada) {
                        Hapticos.seleccion(vista)
                        alTocar(z)
                    }
                }
            },
    ) {
        val v = Encuadre.ajustar(mapa.limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
        fun pt(q: Punto): Offset = v.aPantalla(q).let { Offset(it.x.toFloat(), it.y.toFloat()) }

        mapa.escenario?.let { e ->
            val a = pt(Punto(e.x, e.y))
            val b = pt(Punto(e.x + e.ancho, e.y + e.fondo))
            drawRoundRect(
                color = Color.White, topLeft = a, size = Size(b.x - a.x, b.y - a.y),
                cornerRadius = CornerRadius(6.dp.toPx()),
            )
            val texto = if (e.cancha) "CANCHA" else "ESCENARIO"
            val medida = medidor.measure(texto, estiloEscenario)
            if (medida.size.width < b.x - a.x && medida.size.height < b.y - a.y) {
                drawText(
                    medida,
                    topLeft = Offset((a.x + b.x - medida.size.width) / 2, (a.y + b.y - medida.size.height) / 2),
                )
            }
        }

        val raya = 6.dp.toPx()
        mapa.zonas.forEach { z ->
            z.contornos.forEach { c ->
                if (c.size < 3) return@forEach
                val path = Path().apply {
                    val first = pt(c[0])
                    moveTo(first.x, first.y)
                    for (k in 1 until c.size) pt(c[k]).let { lineTo(it.x, it.y) }
                    close()
                }
                if (z.agotada) {
                    drawPath(path, Color(0xFF2A2D33))
                    val r = path.getBounds()
                    clipPath(path) {
                        var x = r.left - r.height
                        while (x < r.right) {
                            drawLine(Color(0xFF3B3F47), Offset(x, r.bottom), Offset(x + r.height, r.top), strokeWidth = 1.5.dp.toPx())
                            x += raya
                        }
                    }
                } else {
                    drawPath(path, Color(z.color).copy(alpha = 0.9f))
                }
                val esta = z.ofertaId == elegida
                drawPath(
                    path,
                    if (esta) Color.White else FondoPlano,
                    style = Stroke(width = if (esta) 3.dp.toPx() else 1.dp.toPx()),
                )
            }
        }
    }
}
