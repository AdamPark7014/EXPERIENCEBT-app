package mx.experiencebt.boletos.ui.evento

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DirectionsBus
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.Imagen
import mx.experiencebt.boletos.data.cliente.Seccion
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.IconoFila
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.PastillaVidrio
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * Lo que una sección necesita de fuera: la sede real (`facts`), las ofertas reales (precios nunca de la ficha) y qué
 * hacer al tocar. [enInicio] = Inicio de evento único: ahí «Boletos» y el cierre no se pintan (el héroe ya tiene
 * el primario y existe la pestaña Comprar).
 */
data class ContextoSecciones(
    val sede: String,
    val sedeDetalle: String,
    val abrirMapa: () -> Unit,
    val irAInfo: () -> Unit,
    val comprar: (() -> Unit)?,
    val textoComprar: String = "Comprar boletos",
    val ofertas: List<Oferta> = emptyList(),
    val enInicio: Boolean = false,
    /** El cierre lleva un primario: solo donde no hay barra fija de compra (un primario por pantalla). */
    val cierre: Boolean = false,
)

/**
 * Catálogo nativo de secciones de la ficha IA (ronda 9 §4.4), como filas de una `LazyColumn`. Cada sección pone sus
 * propios márgenes. Un tipo que la app no conoce ya se quitó al leer la ficha.
 */
fun LazyListScope.seccionesPagina(secciones: List<Seccion>, c: ContextoSecciones) {
    secciones.forEach { s ->
        when (s) {
            is Seccion.Boletos -> if (!c.enInicio) item(key = "s-${s.id}") { SeccionBoletos(s, c) }
            is Seccion.Cierre -> if (c.cierre && c.comprar != null) item(key = "s-${s.id}") { SeccionCierre(s, c) }
            is Seccion.Destacados -> {
                item(key = "t-${s.id}") { Titulo(s.titulo) }
                item(key = "s-${s.id}") { SeccionDestacados(s, c) }
            }
            else -> item(key = "s-${s.id}") { SeccionSuelta(s, c) }
        }
    }
}

/** Una sección en una `Column` (detalle de evento con pestañas). */
@Composable
fun SeccionSuelta(s: Seccion, c: ContextoSecciones) {
    when (s) {
        is Seccion.Cifras -> SeccionCifras(s)
        is Seccion.Destacados -> Column {
            Titulo(s.titulo)
            SeccionDestacados(s, c)
        }
        is Seccion.Tema -> SeccionTema(s)
        is Seccion.Programa -> SeccionPrograma(s)
        is Seccion.Boletos -> SeccionBoletos(s, c)
        is Seccion.Llegar -> SeccionLlegar(s, c)
        is Seccion.Galeria -> SeccionGaleria(s)
        is Seccion.Banda -> SeccionBanda(s)
        is Seccion.Cinta -> SeccionCinta(s)
        is Seccion.Cierre -> if (c.cierre && c.comprar != null) SeccionCierre(s, c)
    }
}

@Composable
private fun Titulo(texto: String) {
    if (texto.isBlank()) {
        Spacer(Modifier.height(Medidas.xl))
        return
    }
    TituloSeccion(texto, Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xxl, bottom = Medidas.m))
}

private val margenes = Modifier.padding(horizontal = Medidas.margen)

/** Destacados: carrusel de tarjetas (con foto si cada una trae, como «Qué vivir» de la Feria) o lista con ícono. */
@Composable
private fun SeccionDestacados(s: Seccion.Destacados, c: ContextoSecciones) {
    val p = LocalPaleta.current
    if (s.variante == "b") {
        Column(margenes) {
            if (s.entrada.isNotBlank()) {
                Text(s.entrada, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(bottom = Medidas.m))
            }
            s.imagen?.let {
                ImagenCliente(
                    it.url, it.alt.ifBlank { null },
                    Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(Medidas.radioTarjeta)),
                )
                Spacer(Modifier.height(Medidas.m))
            }
            Grupo {
                s.items.forEachIndexed { i, d ->
                    Fila(d.nombre, icono = IconoAuto.de(d.icono), subtitulo = d.texto.ifBlank { null }, divisor = i > 0)
                }
            }
        }
        return
    }
    if (s.entrada.isNotBlank()) {
        Text(s.entrada, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = margenes.padding(bottom = Medidas.m))
    }
    LazyRow(contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
        itemsIndexed(s.items) { _, d ->
            val tocar = if (d.icono == "pin") c.abrirMapa else c.irAInfo
            Column(
                Modifier
                    .width(if (s.conFotos) 264.dp else 220.dp)
                    .padding(vertical = Medidas.xs)
                    .superficie()
                    .clickable(onClick = tocar),
            ) {
                if (s.conFotos) {
                    Box {
                        ImagenCliente(d.imagen?.url, d.imagen?.alt?.ifBlank { null } ?: d.nombre, Modifier.fillMaxWidth().aspectRatio(16f / 10f))
                        d.etiqueta?.let { PastillaVidrio(it, Modifier.padding(Medidas.m).align(Alignment.TopStart)) }
                    }
                    Column(Modifier.padding(Medidas.l)) {
                        Text(d.nombre, style = MaterialTheme.typography.titleMedium, color = p.texto)
                        Spacer(Modifier.height(Medidas.xs))
                        Text(d.texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, minLines = 2)
                    }
                } else {
                    Column(Modifier.padding(Medidas.l)) {
                        IconoFila(IconoAuto.de(d.icono), lado = 48.dp)
                        Spacer(Modifier.height(Medidas.m))
                        Text(d.nombre, style = MaterialTheme.typography.titleMedium, color = p.texto)
                        Spacer(Modifier.height(Medidas.xs))
                        Text(d.texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, minLines = 2)
                    }
                }
            }
        }
    }
}

/** Cifras en una cuadrícula de 2 columnas: a letra 2.0 las palabras no se parten. */
@Composable
private fun SeccionCifras(s: Seccion.Cifras) {
    val p = LocalPaleta.current
    Tarjeta(margenes.padding(top = Medidas.l).fillMaxWidth()) {
        s.items.chunked(2).forEachIndexed { i, par ->
            if (i > 0) Spacer(Modifier.height(Medidas.l))
            Row(Modifier.fillMaxWidth()) {
                par.forEach { (valor, etiqueta) ->
                    Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
                        Text(valor, style = Dato.medio, color = p.texto)
                        Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                    }
                }
                if (par.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (s.nota.isNotBlank()) {
            Spacer(Modifier.height(Medidas.m))
            Text(s.nota, style = MaterialTheme.typography.bodySmall, color = p.apagado)
        }
    }
}

/** Tarjeta foto 16:9 + título con la palabra resaltada en el acento de texto + datos con ícono. */
@Composable
private fun SeccionTema(s: Seccion.Tema) {
    val p = LocalPaleta.current
    Column(margenes.padding(top = Medidas.xxl).fillMaxWidth().superficie()) {
        s.imagen?.let { ImagenCliente(it.url, it.alt.ifBlank { null }, Modifier.fillMaxWidth().aspectRatio(16f / 9f)) }
        Column(Modifier.padding(Medidas.l)) {
            val titulo = buildAnnotatedString {
                val i = if (s.resaltado.isBlank()) -1 else s.titulo.indexOf(s.resaltado)
                if (i < 0) {
                    append(s.titulo)
                } else {
                    append(s.titulo.substring(0, i))
                    withStyle(SpanStyle(color = p.acentoTexto)) { append(s.resaltado) }
                    append(s.titulo.substring(i + s.resaltado.length))
                }
            }
            Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
            s.datos.forEach { (icono, texto) ->
                Row(Modifier.padding(top = Medidas.m), verticalAlignment = Alignment.CenterVertically) {
                    IconoFila(IconoAuto.de(icono), lado = 40.dp)
                    Spacer(Modifier.width(Medidas.m))
                    Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.texto)
                }
            }
        }
    }
}

/** Programa por día o cartel (los dos primeros en grande). Fecha en mono: «sáb 25 abr». */
@Composable
private fun SeccionPrograma(s: Seccion.Programa) {
    val p = LocalPaleta.current
    Column(margenes) {
        Titulo0(s.titulo)
        if (s.nota.isNotBlank()) Text(s.nota, style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(bottom = Medidas.m))
        if (s.cartel) {
            s.entradas.take(2).forEach { (fecha, etiqueta) ->
                Column(Modifier.padding(bottom = Medidas.m).semantics(mergeDescendants = true) {}) {
                    if (fecha.isNotBlank()) Text(Fechas.deFicha(fecha).uppercase(), style = Dato.etiqueta, color = p.apagado)
                    Text(etiqueta, style = MaterialTheme.typography.displaySmall, color = p.texto)
                }
            }
        }
        val resto = if (s.cartel) s.entradas.drop(2) else s.entradas
        if (resto.isNotEmpty()) {
            Grupo {
                resto.forEachIndexed { i, (fecha, etiqueta) ->
                    Fila(etiqueta, dato = fecha.takeIf { it.isNotBlank() }?.let { Fechas.deFicha(it) }, divisor = i > 0)
                }
            }
        }
    }
}

@Composable
private fun Titulo0(texto: String) {
    if (texto.isNotBlank()) TituloSeccion(texto, Modifier.padding(top = Medidas.xxl, bottom = Medidas.m))
    else Spacer(Modifier.height(Medidas.xl))
}

/** Beneficios con palomitas + ofertas reales (precio de discovery, agotadas al final) + «Próximamente». */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SeccionBoletos(s: Seccion.Boletos, c: ContextoSecciones) {
    val p = LocalPaleta.current
    Column(margenes) {
        Titulo0(s.titulo.ifBlank { "Boletos" })
        if (s.beneficios.isNotEmpty()) {
            Tarjeta(Modifier.fillMaxWidth().padding(bottom = Medidas.m)) {
                s.beneficios.forEach {
                    Row(Modifier.padding(vertical = Medidas.xs), verticalAlignment = Alignment.Top) {
                        Icon(Icons.Outlined.Check, null, tint = p.texto, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(Medidas.s))
                        Text(it, style = MaterialTheme.typography.bodyMedium, color = p.texto)
                    }
                }
            }
        }
        val ofertas = c.ofertas.sortedBy { if (it.disponible && it.restantes != 0) 0 else 1 }
        if (ofertas.isNotEmpty()) {
            Grupo {
                ofertas.forEachIndexed { i, o ->
                    val agotada = !o.disponible || o.restantes == 0
                    Fila(o.nombre, dato = if (agotada) "Agotado" else pesos(o.precio), divisor = i > 0, onClick = if (agotada) null else c.comprar)
                }
            }
        }
        if (s.proximos.isNotEmpty()) {
            Etiqueta("Próximamente", Modifier.padding(start = Medidas.l, top = Medidas.l, bottom = Medidas.s))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(Medidas.s), verticalArrangement = Arrangement.spacedBy(Medidas.s)) {
                s.proximos.forEach { Chip(it.nombre) }
            }
        }
    }
}

/** «Cómo llegar»: la sede real (`facts.venue`), horario, transporte, aviso en franja y preguntas en acordeón. */
@Composable
private fun SeccionLlegar(s: Seccion.Llegar, c: ContextoSecciones) {
    Column(margenes.padding(top = Medidas.xl)) {
        Grupo(encabezado = s.titulo.ifBlank { "Cómo llegar" }) {
            Fila(
                c.sede.ifBlank { "Abrir en Mapas" }, icono = Icons.Outlined.Place,
                subtitulo = listOf(s.horario, "Abrir en Mapas").filter { it.isNotBlank() }.joinToString(" · "),
                chevron = true, onClick = c.abrirMapa,
            )
            if (s.transporte.isNotBlank()) Fila(s.transporte, icono = Icons.Outlined.DirectionsBus, divisor = true)
        }
        if (s.aviso.isNotBlank()) Franja(Icons.Outlined.Info, s.aviso, Modifier.padding(top = Medidas.m))
        if (s.faq.isNotEmpty()) Acordeon(s.faq, Modifier.padding(top = Medidas.xl), encabezado = "Preguntas")
    }
}

/** Preguntas en acordeón sin bordes por fila (mismo patrón que Info). */
@Composable
fun Acordeon(preguntas: List<Pair<String, String>>, modifier: Modifier = Modifier, encabezado: String? = null) {
    val p = LocalPaleta.current
    var abierta by rememberSaveable { mutableIntStateOf(-1) }
    Grupo(modifier, encabezado = encabezado) {
        preguntas.forEachIndexed { i, (q, a) ->
            if (i > 0) Divisor()
            val girada by animateFloatAsState(if (abierta == i) 180f else 0f, tween(200), label = "flecha")
            Column(
                Modifier
                    .fillMaxWidth()
                    .animateContentSize(tween(200))
                    .clickable(role = Role.Button, onClickLabel = if (abierta == i) "Cerrar" else "Abrir") { abierta = if (abierta == i) -1 else i }
                    .heightIn(min = 56.dp)
                    .padding(horizontal = Medidas.l, vertical = Medidas.m),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(q, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
                    Spacer(Modifier.width(Medidas.s))
                    Icon(Icons.Outlined.ExpandMore, null, tint = p.apagado, modifier = Modifier.rotate(girada))
                }
                if (abierta == i) {
                    Spacer(Modifier.height(Medidas.s))
                    Text(a, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                }
            }
        }
    }
}

/** Carrusel de fotos; al tocar, visor a pantalla completa con zoom. */
@Composable
private fun SeccionGaleria(s: Seccion.Galeria) {
    val p = LocalPaleta.current
    var abierta by remember { mutableStateOf<Imagen?>(null) }
    Column {
        Titulo(s.titulo.ifBlank { "Galería" })
        if (s.entrada.isNotBlank()) Text(s.entrada, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = margenes.padding(bottom = Medidas.m))
        LazyRow(contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
            itemsIndexed(s.fotos) { i, f ->
                ImagenCliente(
                    f.url, f.alt.ifBlank { "Foto ${i + 1} de ${s.fotos.size}" },
                    Modifier.width(240.dp).aspectRatio(4f / 3f).clip(RoundedCornerShape(Medidas.radioTarjeta)).clickable(onClickLabel = "Ver foto") { abierta = f },
                )
            }
        }
    }
    abierta?.let { VisorFoto(it) { abierta = null } }
}

@Composable
private fun VisorFoto(f: Imagen, cerrar: () -> Unit) {
    var escala by remember { mutableFloatStateOf(1f) }
    val estado = rememberTransformableState { cambio, _, _ -> escala = (escala * cambio).coerceIn(1f, 4f) }
    Dialog(onDismissRequest = cerrar, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            ImagenCliente(
                f.url, f.alt.ifBlank { null },
                Modifier.fillMaxSize().transformable(estado).graphicsLayer { scaleX = escala; scaleY = escala },
                escala = ContentScale.Fit,
            )
            IconButton(onClick = cerrar, modifier = Modifier.statusBarsPadding().padding(Medidas.s).align(Alignment.TopEnd).semantics { contentDescription = "Cerrar foto" }) {
                Icon(Icons.Outlined.Close, null, tint = Color.White)
            }
        }
    }
}

/** Foto a lo ancho con la frase sobre un velo. */
@Composable
private fun SeccionBanda(s: Seccion.Banda) {
    val forma = RoundedCornerShape(Medidas.radioPase)
    val p = LocalPaleta.current
    Box(margenes.padding(top = Medidas.xxl).fillMaxWidth().aspectRatio(16f / 10f).clip(forma).background(p.profundo)) {
        s.imagen?.let { ImagenCliente(it.url, it.alt.ifBlank { null }, Modifier.matchParentSize()) }
        Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = if (s.imagen != null) 0.55f else 0f)))
        Column(Modifier.align(Alignment.BottomStart).padding(Medidas.l)) {
            Text(s.titulo, style = MaterialTheme.typography.headlineMedium, color = Color.White, modifier = Modifier.semantics { heading() })
            if (s.entrada.isNotBlank()) Text(s.entrada, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f))
        }
    }
}

/** Cinta de palabras: estática siempre (sin movimiento automático, ronda 9 §1.12). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SeccionCinta(s: Seccion.Cinta) {
    FlowRow(
        margenes.padding(top = Medidas.xl),
        horizontalArrangement = Arrangement.spacedBy(Medidas.s),
        verticalArrangement = Arrangement.spacedBy(Medidas.s),
    ) { s.palabras.forEach { Chip(it) } }
}

@Composable
private fun Chip(texto: String) {
    val p = LocalPaleta.current
    Text(
        texto, style = MaterialTheme.typography.labelMedium, color = p.texto,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(p.superficie2).padding(horizontal = Medidas.m, vertical = Medidas.s),
    )
}

/** Cierre con el primario (solo fuera de Inicio, donde no hay barra fija de compra visible). */
@Composable
private fun SeccionCierre(s: Seccion.Cierre, c: ContextoSecciones) {
    val p = LocalPaleta.current
    val comprar = c.comprar ?: return
    Tarjeta(margenes.padding(top = Medidas.xxl).fillMaxWidth()) {
        Text(s.titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(Medidas.l))
        BotonPrimario(c.textoComprar, onClick = comprar, modifier = Modifier.fillMaxWidth())
    }
}
