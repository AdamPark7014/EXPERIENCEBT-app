package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.runtime.mutableStateMapOf
import mx.experiencebt.boletos.ui.tickets.Selector
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.RotateLeft
import androidx.compose.material.icons.automirrored.outlined.RotateRight
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material.icons.outlined.ViewInAr
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.Encuadre
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.Limites
import mx.experiencebt.boletos.data.MapaZonas
import mx.experiencebt.boletos.data.Punto
import mx.experiencebt.boletos.data.TipoZona
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.PildoraVidrio
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import androidx.compose.foundation.horizontalScroll

/** Lo que se está viendo de una zona numerada. */
private sealed interface Asientos {
    data object Cargando : Asientos
    data class Error(val mensaje: String) : Asientos
    /** [puntos]: las mismas butacas ya giradas, con el escenario arriba. Vacías: la zona se vende por cantidad. */
    class Listos(val butacas: List<Butaca>, val puntos: List<Butaca>, val foco: Punto?) : Asientos
}

/**
 * Los lugares numerados en una sola pantalla: arriba, cómo se ve desde el lugar elegido; las zonas en pastillas; el
 * plano con sus filas, y abajo el total. Al entrar a una zona ya vienen elegidos los mejores juntos; tocar otro lugar
 * mueve ahí al grupo, y tocar uno propio lo suelta para escoger otro. «Recorrer en 3D» abre la sala entera.
 */
@Composable
internal fun PantallaLugares(flujo: FlujoCompra, mapa: MapaZonas, inicial: String?, tapada: Boolean, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    val modelo = flujo.modelo
    val evento = flujo.listo.evento
    val zonas = remember(mapa) { mapa.lista }
    var zonaId by rememberSaveable {
        mutableStateOf(inicial ?: zonas.firstOrNull { (flujo.carrito[it.ofertaId] ?: 0) > 0 }?.ofertaId ?: zonas.firstOrNull { !it.agotada }?.ofertaId ?: zonas.first().ofertaId)
    }
    val zona = zonas.firstOrNull { it.ofertaId == zonaId } ?: zonas.first()
    val oferta = flujo.ofertas.first { it.id == zona.ofertaId }
    val numerada = zona.tipo != TipoZona.DE_PIE
    var intento by remember { mutableStateOf(0) }
    val asientos = remember { mutableStateMapOf<String, Asientos>() }
    // Zonas donde la persona ya escogió: al ver otra se quedan en la compra. La propuesta que nadie tocó se va.
    var propias by rememberSaveable { mutableStateOf(flujo.carrito.keys.toList()) }
    // Cuántos se quieren en la zona a la vista; al soltar un lugar falta uno por escoger.
    var cupo by rememberSaveable(zonaId) { mutableIntStateOf(flujo.carrito[zonaId] ?: 0) }
    val elegidas = flujo.butacas[zonaId].orEmpty()
    val ultima = elegidas.lastOrNull()
    var recorrer by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla == "comprar-mapa") }
    val control = remember { ControlRecinto() }
    DisposableEffect(control) { onDispose { control.destruir() } }
    val con3d = flujo.crudo != null && control.estado != ControlRecinto.Estado.FALLA

    fun poner(l: List<Butaca>) = flujo.cambiar(zonaId, l.size, l)
    fun proponer(a: Asientos.Listos, n: Int) {
        cupo = n
        val ids = LectorButacas.mejores(a.puntos, n, a.foco).map { it.id }
        poner(a.butacas.filter { it.id in ids })
    }
    fun irA(id: String) {
        if (id == zonaId) return
        Hapticos.seleccion(vista)
        if (zonaId !in propias) flujo.cambiar(zonaId, 0)
        zonaId = id
    }

    LaunchedEffect(zonaId, intento) {
        if (!numerada || zona.agotada) return@LaunchedEffect
        if (asientos[zonaId] !is Asientos.Listos) asientos[zonaId] = Asientos.Cargando
        modelo.cargarButacas(zonaId).onSuccess { l ->
            val giro = if (l.isEmpty()) null else Giro.para(mapa, l)
            val nuevo = Asientos.Listos(l, giro?.let { g -> l.map { it.copy(punto = g.de(it.punto)) } }.orEmpty(), giro?.let { g -> mapa.escenario?.centro?.let(g::de) })
            asientos[zonaId] = nuevo
            val vigentes = elegidas.filter { e -> l.any { it.id == e.id && it.libre } }
            when {
                l.isEmpty() -> if (cupo == 0 && propias.isEmpty()) { cupo = minOf(2, flujo.maximo(oferta)); flujo.cambiar(zonaId, cupo) }
                // Nada elegido todavía: los mejores juntos. Si ya hay lugares de otra zona, aquí se empieza en blanco.
                cupo == 0 && propias.isEmpty() -> proponer(nuevo, minOf(2, flujo.maximo(oferta)))
                // Uno de los elegidos se vendió mientras tanto (o la cantidad venía sin lugares): se vuelve a proponer.
                cupo > 0 && vigentes.size < cupo -> proponer(nuevo, cupo)
            }
        }.onFailure { asientos[zonaId] = Asientos.Error(it.message ?: "No pudimos cargar los lugares.") }
    }
    // Un lugar se ocupó al apartar: el modelo suelta los elegidos y se vuelve a preguntar qué queda libre.
    LaunchedEffect(flujo.butacas.isEmpty()) { if (flujo.butacas.isEmpty() && cupo > 0 && asientos[zonaId] is Asientos.Listos) intento++ }
    // Disponibilidad de las zonas mientras se eligen: cada 10 s.
    LaunchedEffect(Unit) {
        while (true) {
            delay(10_000)
            modelo.refrescarDisponibilidad()
        }
    }
    LaunchedEffect(control.estado, zonaId, ultima?.mapaId, recorrer) {
        if (control.estado == ControlRecinto.Estado.LISTO && !recorrer) control.ver(zonaId, ultima?.mapaId)
    }

    val letra = LocalDensity.current.fontScale
    val lado = LocalAncho.current.doble
    val faltan = if (numerada && asientos[zonaId].let { it is Asientos.Listos && it.butacas.isNotEmpty() }) cupo - elegidas.size else 0
    val cambiarCupo: (Int) -> Unit = { n ->
        propias = (propias + zonaId).distinct().filter { it != zonaId || n > 0 }
        val a = asientos[zonaId]
        if (a is Asientos.Listos && a.butacas.isNotEmpty()) proponer(a, n) else { cupo = n; flujo.cambiar(zonaId, n) }
    }
    val tocar: (Butaca) -> Unit = tocar@{ b ->
        val a = asientos[zonaId] as? Asientos.Listos ?: return@tocar
        Hapticos.seleccion(vista)
        propias = (propias + zonaId).distinct()
        when {
            elegidas.any { it.id == b.id } -> if (elegidas.size == 1) {
                cupo = 0
                poner(emptyList())
                propias = propias - zonaId
            } else {
                poner(elegidas.filter { it.id != b.id })
            }
            elegidas.size < cupo -> poner(elegidas + b)
            cupo == 0 -> { cupo = 1; poner(listOf(b)) }
            else -> {
                val ids = LectorButacas.mejoresCon(a.puntos, a.puntos.first { it.id == b.id }, cupo, a.foco).map { it.id }
                // La tocada va al final: es desde donde se enseña la vista.
                poner(a.butacas.filter { it.id in ids && it.id != b.id } + b)
            }
        }
    }

    val escena = @Composable { m: Modifier ->
        VistaLugar(flujo, control, con3d && !recorrer, ultima, zona, m, recorrer = { recorrer = true }, cerrar)
    }
    val plano = @Composable { m: Modifier ->
        Column(m) {
            PastillasZona(zonas, zonaId, flujo.conCargos) { irA(it) }
            Row(
                Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).padding(bottom = Medidas.s),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TopeLetra(1.5f) {
                    Text(
                        when {
                            zona.agotada -> "Esta zona está agotada."
                            !numerada -> "De pie, entrada general."
                            faltan == 1 -> "Elige 1 lugar más."
                            faltan > 1 -> "Elige $faltan lugares más."
                            zonaId in propias || elegidas.isEmpty() -> "Toca los lugares que quieras."
                            elegidas.size == 1 -> "Te elegimos el mejor lugar. Toca otro para cambiarlo."
                            else -> "Te elegimos los ${elegidas.size} mejores juntos. Toca otros para cambiarlos."
                        },
                        style = MaterialTheme.typography.bodyMedium, color = p.texto,
                        modifier = Modifier.weight(1f).padding(end = Medidas.s).semantics { liveRegion = LiveRegionMode.Polite },
                    )
                }
                if (!zona.agotada) Selector(if (numerada) cupo else flujo.carrito[zonaId] ?: 0, flujo.maximo(oferta).coerceAtLeast(cupo), zona.nombre, cambiarCupo)
            }
            Box(Modifier.fillMaxWidth().weight(1f), contentAlignment = Alignment.Center) {
                val a = asientos[zonaId]
                when {
                    zona.agotada -> Unit
                    !numerada -> Icono3D(Modulo.Equipo, lado = 96.dp)
                    a is Asientos.Error -> Column(Modifier.padding(Medidas.xl), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(a.mensaje, style = MaterialTheme.typography.bodyLarge, color = p.texto, textAlign = TextAlign.Center)
                        Spacer(Modifier.height(Medidas.l))
                        BotonTonal("Reintentar", onClick = { intento++ })
                    }
                    a is Asientos.Listos && a.puntos.isEmpty() -> Text(
                        "En esta zona los lugares se asignan al comprar.", style = MaterialTheme.typography.bodyLarge, color = p.apagado,
                        textAlign = TextAlign.Center, modifier = Modifier.padding(Medidas.xl),
                    )
                    a is Asientos.Listos -> LienzoButacas(a, elegidas, Color(zona.color), Modifier.fillMaxSize(), tocar)
                    else -> CircularProgressIndicator(color = p.texto, strokeWidth = 2.5.dp)
                }
            }
            Barra(flujo, faltan)
        }
    }

    PantallaCompleta(cerrar, sobreFoto = !lado && !LocalAncho.current.grande) {
        BoxWithConstraints(Modifier.fillMaxSize().then(if (tapada || recorrer) Modifier.clearAndSetSemantics { } else Modifier)) {
            val altoTotal = maxHeight
            if (lado) {
                // Tableta en horizontal: la vista ocupa todo el alto y los lugares van en una columna a la derecha.
                Row(Modifier.fillMaxSize()) {
                    escena(Modifier.weight(1f).fillMaxHeight())
                    plano(Modifier.width(460.dp).fillMaxHeight().statusBarsPadding())
                }
            } else {
                Column(Modifier.fillMaxSize().then(if (LocalAncho.current.grande) Modifier.statusBarsPadding() else Modifier)) {
                    escena(Modifier.fillMaxWidth().height(if (letra >= 1.5f || altoTotal < 700.dp) 170.dp else (altoTotal * 0.3f).coerceAtMost(420.dp)))
                    plano(Modifier.fillMaxWidth().weight(1f))
                }
            }
        }
    }
    if (recorrer && flujo.crudo != null) {
        Recorrido(flujo, control, zonas, evento.titulo, elegir = { recorrer = false; irA(it) }, cerrar = { recorrer = false })
    }
}

/** Lo que se lleva de todas las zonas y su total; «Continuar» cuando no falta ningún lugar. */
@Composable
private fun Barra(flujo: FlujoCompra, faltan: Int) {
    val modelo = flujo.modelo
    val ancho = Modifier.widthIn(min = 150.dp)
    val conZonas = flujo.ofertas.filter { (flujo.carrito[it.id] ?: 0) > 0 }
    val etiqueta = if (conZonas.size > 1) {
        conZonas.joinToString(" · ") { "${flujo.carrito[it.id]} ${it.nombre}" } + if (flujo.total == null && !flujo.calculando) ", más cargos" else ""
    } else {
        flujo.etiquetaBarra()
    }
    when {
        !flujo.abierta -> BarraEleccion(flujo, elegir = null)
        flujo.enCarrito == 0 -> BarraCompra("Sin lugares elegidos", null) { BotonPrimario("Continuar", onClick = {}, habilitado = false, modifier = ancho) }
        else -> BarraCompra(etiqueta, flujo.cifraBarra(), calculando = flujo.calculando) {
            BotonPrimario("Continuar", onClick = modelo::pedirPagar, habilitado = flujo.puedeSeguir && faltan <= 0, modifier = ancho)
        }
    }
}

/** Cómo se ve desde el lugar: la escena real sentada ahí. Mientras carga (o si el equipo no puede), la foto del evento. */
@Composable
private fun VistaLugar(
    flujo: FlujoCompra, control: ControlRecinto, viva: Boolean, ultima: Butaca?, zona: ZonaVenta, modifier: Modifier, recorrer: () -> Unit, cerrar: () -> Unit,
) {
    val p = LocalPaleta.current
    val x = flujo.listo.evento.extra
    val foto = x.banner ?: x.imagen
    val lista = control.estado == ControlRecinto.Estado.LISTO
    Box(modifier.background(FondoEscena)) {
        if (viva && flujo.crudo != null) {
            Recinto3D(flujo.crudo, flujo.ofertas, hexDe(p.acento), flujo.listo.evento.titulo, foto, control, alZona = {}, modifier = Modifier.fillMaxSize())
            // La vista chica no se mueve con el dedo: tocarla abre el recorrido.
            Box(Modifier.matchParentSize().clickable(onClickLabel = "Recorrer en 3D", onClick = recorrer).clearAndSetSemantics { })
        }
        if (!lista) {
            ImagenCliente(foto, null, Modifier.matchParentSize(), respaldo = {})
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.45f), Color.Transparent))))
        }
        TopeLetra(1.3f) {
            Row(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver al evento", cerrar, vidrio = true)
                Spacer(Modifier.weight(1f))
                if (viva) PildoraVidrio("Recorrer en 3D", icono = Icons.Outlined.ViewInAr, onClick = recorrer)
            }
            if (viva && lista) {
                PildoraVidrio(
                    "Así se ve desde ${ultima?.corto ?: zona.nombre}", Modifier.align(Alignment.BottomStart).padding(12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
        }
    }
}

/** Las zonas en pastillas: la que se ve va llena; el color es el mismo del plano. */
@Composable
private fun PastillasZona(zonas: List<ZonaVenta>, activa: String, conCargos: Map<String, Double>, elegir: (String) -> Unit) {
    val p = LocalPaleta.current
    TopeLetra(1.3f) {
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = Medidas.margen, vertical = Medidas.s).selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(Medidas.s),
        ) {
            zonas.forEach { z ->
                val si = z.ofertaId == activa
                val tinta = if (si) p.fondo else if (z.agotada) p.apagado else p.texto
                Row(
                    Modifier.heightIn(min = 48.dp).clip(CircleShape).background(if (si) p.texto else p.superficie2)
                        .selectable(selected = si, enabled = !z.agotada, role = Role.Tab) { elegir(z.ofertaId) }.padding(horizontal = Medidas.l),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(10.dp).clip(CircleShape).background(if (z.agotada) p.apagado.copy(alpha = 0.4f) else Color(z.color)))
                    Spacer(Modifier.width(Medidas.s))
                    val precio = conCargos[z.ofertaId]
                    Text(
                        if (z.agotada) "${z.nombre}, agotado" else "${z.nombre} ${precio?.let { pesos(it) } ?: (pesos(z.precio) + " más cargos")}",
                        style = MaterialTheme.typography.labelLarge, color = tinta, maxLines = 1,
                    )
                }
            }
        }
    }
}

private val FondoEscena = Color(0xFF0B0B0C)

private fun hexDe(c: Color): String = "#%06X".format(c.toArgb() and 0xFFFFFF)

/** La sala entera a pantalla completa: se gira y se acerca con los dedos o los botones, y tocar una zona la abre. */
@Composable
private fun Recorrido(flujo: FlujoCompra, control: ControlRecinto, zonas: List<ZonaVenta>, titulo: String, elegir: (String) -> Unit, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val crudo = flujo.crudo ?: return
    val x = flujo.listo.evento.extra
    LaunchedEffect(control.estado) {
        if (control.estado == ControlRecinto.Estado.LISTO) control.ver(null)
        if (control.estado == ControlRecinto.Estado.FALLA) cerrar()
    }
    PantallaCompleta(cerrar, sobreFoto = true) {
        Box(Modifier.fillMaxSize().background(FondoEscena)) {
            Recinto3D(
                crudo, flujo.ofertas, hexDe(p.acento), titulo, x.banner ?: x.imagen, control,
                alZona = { id -> if (zonas.any { it.ofertaId == id && !it.agotada }) elegir(id) }, modifier = Modifier.fillMaxSize(),
            )
            if (control.estado == ControlRecinto.Estado.CARGANDO) {
                Column(Modifier.align(Alignment.Center), horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = Color.White, strokeWidth = 2.5.dp)
                    Spacer(Modifier.height(Medidas.m))
                    Text("Preparando el recinto", style = MaterialTheme.typography.bodyMedium, color = Color.White)
                }
            }
            BotonRedondo(
                Icons.Outlined.Close, "Cerrar el recorrido", cerrar, Modifier.statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp), vidrio = true,
            )
            if (control.estado == ControlRecinto.Estado.LISTO) {
                Column(
                    Modifier.align(Alignment.CenterEnd).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    BotonRedondo(Icons.AutoMirrored.Outlined.RotateLeft, "Girar a la izquierda", { control.girar(-1) }, vidrio = true)
                    BotonRedondo(Icons.AutoMirrored.Outlined.RotateRight, "Girar a la derecha", { control.girar(1) }, vidrio = true)
                    BotonRedondo(Icons.Outlined.Add, "Acercar", { control.acercar(0.75) }, vidrio = true)
                    BotonRedondo(Icons.Outlined.Remove, "Alejar", { control.acercar(1.35) }, vidrio = true)
                }
                TopeLetra(1.3f) {
                    PildoraVidrio("Toca una zona para ver sus lugares", Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = Medidas.xl))
                }
            }
        }
    }
}

/**
 * El plano de una zona: libres en su color, tomados casi invisibles y los elegidos en tinta con su número. El escenario
 * va siempre arriba y las letras de fila a los lados, aunque se acerque o se mueva.
 */
@Composable
private fun LienzoButacas(a: Asientos.Listos, elegidas: List<Butaca>, color: Color, modifier: Modifier, tocar: (Butaca) -> Unit) {
    val p = LocalPaleta.current
    val puntos = a.puntos
    val ids = remember(elegidas) { elegidas.map { it.id }.toSet() }
    val paso = remember(puntos) { LectorButacas.separacion(puntos) }
    val limites = remember(puntos) {
        val uno = puntos.first().punto
        puntos.fold(Limites(uno.x, uno.y, uno.x, uno.y)) { l, b -> l.con(b.punto) }.let { Limites(it.minX - paso, it.minY - paso, it.maxX + paso, it.maxY + paso) }
    }
    var zoom by remember(limites) { mutableStateOf(1.0) }
    var panX by remember(limites) { mutableStateOf(0.0) }
    var panY by remember(limites) { mutableStateOf(0.0) }
    var tam by remember { mutableStateOf(IntSize.Zero) }
    val medidor = rememberTextMeasurer()
    val estiloFila = MaterialTheme.typography.labelSmall.copy(color = p.apagado)
    val estiloNumero = MaterialTheme.typography.labelSmall.copy(color = p.fondo, fontSize = with(LocalDensity.current) { 12.dp.toSp() })
    val dedo = with(LocalDensity.current) { 32.dp.toPx() }.toDouble()

    fun poner(z: Double, x: Double, y: Double) {
        val (dx, dy) = Encuadre.ajustar(limites, tam.width.toDouble(), tam.height.toDouble()).con(z, x, y)
            .sujetar(limites, tam.width.toDouble(), tam.height.toDouble())
        zoom = z
        panX = x + dx
        panY = y + dy
    }
    val cerca = if (tam == IntSize.Zero) 1.0 else Encuadre.zoomInicial(limites, paso, tam.width.toDouble(), tam.height.toDouble(), dedo)
    // Abre ya cerca, sobre lo elegido: con toda la zona a la vista los lugares salían del tamaño de un punto.
    LaunchedEffect(limites, tam, ids.isEmpty()) {
        if (tam == IntSize.Zero) return@LaunchedEffect
        val foco = puntos.filter { it.id in ids }.ifEmpty { puntos.filter { it.libre } }.ifEmpty { puntos }
        val c = Punto(foco.sumOf { it.punto.x } / foco.size, foco.sumOf { it.punto.y } / foco.size)
        val v = Encuadre.ajustar(limites, tam.width.toDouble(), tam.height.toDouble()).con(cerca, 0.0, 0.0).aPantalla(c)
        poner(cerca, tam.width / 2 - v.x, tam.height / 2 - v.y)
    }
    val libres = remember(puntos) { puntos.count { it.libre } }

    Box(modifier) {
        Canvas(
            Modifier.fillMaxSize().padding(start = 24.dp, top = 34.dp, end = 24.dp).onSizeChanged { tam = it }
                .clearAndSetSemantics {
                    contentDescription = "Plano de lugares, $libres libres. " +
                        (if (elegidas.isEmpty()) "" else "Elegiste ${LectorButacas.frase(elegidas)}. ") + "Con los botones de cantidad te damos los mejores juntos."
                }
                .pointerInput(limites) {
                    detectTransformGestures { centro, mov, factor, _ ->
                        val (z, x, y) = Encuadre.gesto(
                            zoom, panX, panY, centro.x.toDouble(), centro.y.toDouble(), factor.toDouble(), mov.x.toDouble(), mov.y.toDouble(),
                        )
                        poner(z, x, y)
                    }
                }
                .pointerInput(a, elegidas) {
                    detectTapGestures { o ->
                        val v = Encuadre.ajustar(limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
                        val lado = paso * v.escala
                        if (lado < 22.dp.toPx()) {
                            // Muy juntos para el dedo: el toque acerca ahí mismo y el siguiente elige.
                            val (z, x, y) = Encuadre.gesto(
                                zoom, panX, panY, o.x.toDouble(), o.y.toDouble(), 34.dp.toPx() / lado, size.width / 2.0 - o.x, size.height / 2.0 - o.y,
                            )
                            if (z > zoom * 1.05) {
                                poner(z, x, y)
                                return@detectTapGestures
                            }
                        }
                        LectorButacas.cercana(puntos, v.aMapa(o.x.toDouble(), o.y.toDouble()), 24.dp.toPx() / v.escala)
                            ?.takeIf { it.libre || it.id in ids }
                            ?.let { t -> a.butacas.firstOrNull { it.id == t.id }?.let(tocar) }
                    }
                },
        ) {
            val v = Encuadre.ajustar(limites, size.width.toDouble(), size.height.toDouble()).con(zoom, panX, panY)
            val r = (paso * v.escala * 0.42).toFloat().coerceIn(2.dp.toPx(), 20.dp.toPx())
            val filas = HashMap<String, Float>()
            clipRect {
                puntos.forEach { b ->
                    val c = v.aPantalla(b.punto)
                    val o = Offset(c.x.toFloat(), c.y.toFloat())
                    if (o.x < -r || o.y < -r || o.x > size.width + r || o.y > size.height + r) return@forEach
                    if (b.fila.isNotBlank() && o.y in r..size.height - r) filas.putIfAbsent(b.fila, o.y)
                    val suya = b.id in ids
                    val relleno = if (suya) p.texto else if (b.libre) color else p.apagado.copy(alpha = 0.16f)
                    drawRoundRect(relleno, Offset(o.x - r, o.y - r), Size(r * 2, r * 2), CornerRadius(r * 0.6f))
                    if (suya) {
                        val g = r + 3.dp.toPx()
                        drawRoundRect(p.texto, Offset(o.x - g, o.y - g), Size(g * 2, g * 2), CornerRadius(g * 0.6f), style = Stroke(2.dp.toPx()))
                        val n = medidor.measure(b.numero, estiloNumero)
                        if (n.size.width < r * 2) drawText(n, topLeft = Offset(o.x - n.size.width / 2, o.y - n.size.height / 2))
                    }
                }
            }
            // Las letras de fila, a los dos lados y siempre a la vista; si la zona rodea el escenario no hay una altura por fila.
            // Van en su margen, fuera del plano: no pisan ningún asiento.
            val margen = 24.dp.toPx()
            var libre = -100f
            filas.entries.sortedBy { it.value }.forEach { (fila, y) ->
                val t = medidor.measure(fila, estiloFila)
                if (y - libre < t.size.height) return@forEach
                libre = y
                listOf(-(margen + t.size.width) / 2, size.width + (margen - t.size.width) / 2).forEach { x ->
                    drawText(t, topLeft = Offset(x, y - t.size.height / 2))
                }
            }
        }
        // Hacia dónde queda el escenario: siempre arriba.
        Column(Modifier.align(Alignment.TopCenter).clearAndSetSemantics { }, horizontalAlignment = Alignment.CenterHorizontally) {
            Canvas(Modifier.width(220.dp).height(12.dp)) {
                drawPath(
                    Path().apply { moveTo(0f, size.height); quadraticTo(size.width / 2, -size.height * 0.8f, size.width, size.height) }, p.texto,
                    style = Stroke(3.dp.toPx(), cap = StrokeCap.Round),
                )
            }
            TopeLetra(1f) { Text("Escenario", style = MaterialTheme.typography.labelSmall, color = p.apagado) }
        }
    }
}

/** Cuartos de vuelta para que el escenario quede arriba. */
private class Giro(private val cuartos: Int) {
    fun de(p: Punto): Punto = when (cuartos) {
        1 -> Punto(p.y, -p.x)
        2 -> Punto(-p.x, -p.y)
        3 -> Punto(-p.y, p.x)
        else -> p
    }

    companion object {
        fun para(mapa: MapaZonas, butacas: List<Butaca>): Giro {
            val e = mapa.escenario?.centro ?: return Giro(0)
            val dx = e.x - butacas.sumOf { it.punto.x } / butacas.size
            val dy = e.y - butacas.sumOf { it.punto.y } / butacas.size
            return Giro(if (kotlin.math.abs(dy) >= kotlin.math.abs(dx)) (if (dy <= 0) 0 else 2) else (if (dx > 0) 1 else 3))
        }
    }
}
