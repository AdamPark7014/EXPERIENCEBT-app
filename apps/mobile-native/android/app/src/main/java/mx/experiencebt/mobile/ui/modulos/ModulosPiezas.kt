package mx.experiencebt.mobile.ui.modulos

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtBotonRedondo
import mx.experiencebt.mobile.ui.components.EbtFotoEvento
import mx.experiencebt.mobile.ui.components.LocalCuenta
import mx.experiencebt.mobile.ui.components.lineaAbajo
import mx.experiencebt.mobile.ui.event.EbtGlobo
import mx.experiencebt.mobile.ui.platform.HitoEvento
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/*
 * Las piezas de la entrada de cada perfil: foto arriba, buscador y fichas con datos vivos.
 * Espejo de `ModulosPiezas.swift`. Lo que habla de un evento lleva su cartel y el color de su cliente.
 */

// ---------------------------------------------------------- color del evento

private fun hex(s: String?): Color? =
    s?.trim()?.removePrefix("#")?.takeIf { it.length == 6 }?.toLongOrNull(16)?.let { Color(0xFF000000 or it) }

/** El color del cliente, oscurecido lo justo para que el texto blanco se lea encima. Sin marca, tinta. */
internal fun colorDe(evento: EventCard): Color = colorDe(evento.organization.brand?.primary, evento.organization.brand?.accent)

internal fun colorDe(principal: String?, acento: String?): Color {
    var c = hex(principal) ?: hex(acento) ?: return Color(0xFF11141A)
    // Un negro o un blanco no dicen de quien es: ahi manda el acento.
    if (c.luminance() < 0.004f || c.luminance() > 0.8f) c = hex(acento) ?: c
    while (c.luminance() > 0.09f) c = lerp(c, Color.Black, 0.18f)
    return c
}

// ------------------------------------------------------------------- portada

private val VeloPortada = Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.62f), 0.5f to Color.Black.copy(alpha = 0.40f), 1f to Color.Black.copy(alpha = 0.66f))

/** Foto del evento que sigue, el nombre de la pantalla y el buscador. La hoja blanca se monta encima. */
@Composable
internal fun PortadaModulos(
    titulo: String,
    evento: EventCard?,
    modifier: Modifier = Modifier,
    linea: String? = null,
    onAtras: (() -> Unit)? = null,
    botones: @Composable () -> Unit = { AvatarCromo() },
    buscador: (@Composable () -> Unit)? = null,
) {
    Box(modifier.fillMaxWidth()) {
        if (evento != null) EbtFotoEvento(evento.image, Modifier.matchParentSize(), evento.title, 150.sp)
        else Image(painterResource(R.drawable.acceso_fondo), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
        Box(Modifier.matchParentSize().background(VeloPortada))
        Column(Modifier.statusBarsPadding().padding(start = 18.dp, end = 18.dp, top = 10.dp, bottom = 44.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (onAtras != null) EbtBotonRedondo(Icons.AutoMirrored.Outlined.ArrowBackIos, "Volver", onAtras, Modifier.padding(end = 10.dp))
                Column(Modifier.weight(1f).padding(end = 10.dp)) {
                    Text(titulo, style = MaterialTheme.typography.headlineLarge.copy(fontSize = 34.sp, lineHeight = 38.sp), color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (!linea.isNullOrBlank()) Text(linea, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.94f), modifier = Modifier.padding(top = 2.dp))
                }
                botones()
            }
            if (buscador != null) Box(Modifier.padding(top = 18.dp)) { buscador() }
        }
        Hoja(Modifier.align(Alignment.BottomStart))
    }
}

/** Pasada la foto, el nombre de la pantalla se queda arriba sobre fondo. */
@Composable
internal fun EncabezadoCompacto(visible: Boolean, titulo: String) {
    if (visible) Text(
        titulo, style = MaterialTheme.typography.titleLarge, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis,
        modifier = Modifier.fillMaxWidth().background(EbtColors.Ink).lineaAbajo().statusBarsPadding().padding(horizontal = 18.dp, vertical = 12.dp),
    )
}

/** Un renglon con su icono 3D: lo que se atiende de vez en cuando. */
@Composable
internal fun FilaModulo(@DrawableRes art: Int, titulo: String, linea: String?, onClick: () -> Unit, globo: Int = 0) {
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = EbtDimens.Gutter, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(painterResource(art), contentDescription = null, modifier = Modifier.size(50.dp))
        Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
            if (!linea.isNullOrBlank()) Text(linea, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        if (globo > 0) EbtGlobo(globo)
        else Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
    }
}

/** El borde redondeado de la hoja blanca sobre una foto. */
@Composable
internal fun Hoja(modifier: Modifier = Modifier) =
    Box(modifier.fillMaxWidth().height(26.dp).background(EbtColors.Ink, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)))

/** Las iniciales de quien entro, en cromo. */
@Composable
internal fun AvatarCromo() {
    val cuenta = LocalCuenta.current ?: return
    Box(
        Modifier.size(48.dp).clip(CircleShape).background(EbtColors.Cromo).clickable(role = Role.Button, onClick = cuenta.abrir).semantics { contentDescription = "Tu cuenta" },
        contentAlignment = Alignment.Center,
    ) { Text(cuenta.iniciales, style = MaterialTheme.typography.titleSmall, color = EbtColors.SobreCromo, modifier = Modifier.clearAndSetSemantics {}) }
}

/** Buscador de vidrio sobre la foto. */
@Composable
internal fun BuscadorVidrio(texto: String, onTexto: (String) -> Unit, ayuda: String, onBuscar: () -> Unit = {}) {
    BasicTextField(
        value = texto, onValueChange = onTexto, singleLine = true,
        modifier = Modifier.fillMaxWidth().semantics { contentDescription = ayuda },
        textStyle = MaterialTheme.typography.bodyLarge.copy(color = Color.White), cursorBrush = SolidColor(Color.White),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { onBuscar() }),
        decorationBox = { campo ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = 52.dp).background(Color.Black.copy(alpha = 0.34f), CircleShape).border(1.dp, Color.White.copy(alpha = 0.34f), CircleShape).padding(start = 16.dp, end = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, contentDescription = null, tint = Color.White, modifier = Modifier.size(22.dp))
                Box(Modifier.weight(1f).padding(horizontal = 10.dp)) {
                    if (texto.isEmpty()) Text(ayuda, style = MaterialTheme.typography.bodyLarge, color = Color.White.copy(alpha = 0.92f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    campo()
                }
                if (texto.isNotEmpty()) Box(
                    Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { onTexto("") }.semantics { contentDescription = "Limpiar búsqueda" },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Outlined.Close, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp)) }
            }
        },
    )
}

// -------------------------------------------------------------------- fichas

internal enum class Fondo { Marca, Negro, Claro, Escaner }

internal val EsquinaFicha = RoundedCornerShape(24.dp)

/** Alto de una ficha normal; con letra grande crece junto con ella. La alta mide dos y su separacion. */
@Composable
internal fun altoFicha(): Dp = (126 * LocalDensity.current.fontScale.coerceIn(1f, 1.7f)).dp

@Composable
internal fun Modifier.fondoFicha(fondo: Fondo): Modifier {
    if (fondo == Fondo.Claro) return background(EbtColors.SurfaceHigh)
    val oscuro = EbtColors.oscuro
    return drawBehind {
        fun luz(color: Color, centro: Offset, radio: Float) = drawRect(Brush.radialGradient(listOf(color, color.copy(alpha = 0f)), centro, radio))
        val largo = maxOf(size.width, size.height)
        when (fondo) {
            Fondo.Negro -> { drawRect(Color(if (oscuro) 0xFF15181D else 0xFF0B0C0E)); luz(Color(0xFF2B3140), Offset(size.width, 0f), largo * 0.95f) }
            Fondo.Marca -> { drawRect(Color(0xFF0B5F74)); luz(Color(0xFF0F7A43), Offset.Zero, largo * 0.9f); luz(Color(0xFF1D4ED8), Offset(size.width, size.height), largo * 0.9f) }
            else -> { drawRect(Brush.linearGradient(listOf(Color(0xFF0C5B66), Color(0xFF062A3A)))); luz(Color(0xFF12907B), Offset(size.width * 0.82f, size.height * 0.2f), largo * 0.62f) }
        }
    }.then(if (oscuro && fondo == Fondo.Negro) Modifier.border(1.dp, Color(0xFF2C3037), EsquinaFicha) else Modifier)
}

/** Una entrada con su dato: el texto abajo, y arriba lo que la distingue (una grafica o su icono 3D). */
@Composable
internal fun Ficha(
    titulo: String,
    linea: String?,
    onClick: (() -> Unit)?,
    modifier: Modifier = Modifier,
    fondo: Fondo = Fondo.Claro,
    @DrawableRes art: Int? = null,
    /** El titulo es el dato: se escribe grande. */
    grande: Boolean = false,
    arriba: @Composable BoxScope.() -> Unit = {},
) {
    val claro = fondo == Fondo.Claro
    Box(modifier.clip(EsquinaFicha).fondoFicha(fondo).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)) {
        // El icono asoma por la esquina.
        if (art != null) Image(painterResource(art), contentDescription = null, modifier = Modifier.align(Alignment.TopEnd).offset(x = 7.dp, y = (-6).dp).size(74.dp).rotate(8f))
        arriba()
        Column(Modifier.align(Alignment.BottomStart).padding(15.dp)) {
            Text(
                titulo, color = if (claro) EbtColors.Paper else Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis,
                style = if (grande) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.headlineSmall.copy(fontSize = 17.sp, lineHeight = 20.sp),
            )
            if (!linea.isNullOrBlank()) Text(linea, style = MaterialTheme.typography.bodySmall, color = if (claro) EbtColors.Muted else Color.White.copy(alpha = 0.92f), maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
        }
    }
}

/** Ocupacion en anillo sobre una ficha negra. */
@Composable
internal fun AnilloFicha(ratio: Double, texto: String, modifier: Modifier = Modifier, lado: Dp = 78.dp) {
    Box(modifier.size(lado), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val g = 9.dp.toPx()
            val caja = Size(size.width - g, size.height - g)
            val trazo = Stroke(g, cap = StrokeCap.Round)
            drawArc(Color.White.copy(alpha = 0.14f), 0f, 360f, false, Offset(g / 2, g / 2), caja, style = trazo)
            if (ratio > 0) drawArc(Brush.linearGradient(listOf(Color(0xFF2EE59D), Color(0xFF4F86FF))), -90f, 360f * ratio.toFloat().coerceIn(0.01f, 1f), false, Offset(g / 2, g / 2), caja, style = trazo)
        }
        Text(texto, style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
    }
}

/** Cartel de un evento con el color de su cliente: cuantos dias faltan y para que. */
@Composable
internal fun CartelEvento(hito: HitoEvento, onClick: () -> Unit, modifier: Modifier = Modifier, abajo: Dp = 15.dp) {
    val evento = hito.evento
    val color = remember(evento) { colorDe(evento) }
    val velo = remember(color) { Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.34f), 0.24f to Color.Transparent, 0.40f to color.copy(alpha = 0.22f), 0.72f to color.copy(alpha = 0.95f), 1f to color) }
    Box(modifier.clip(EsquinaFicha).clickable(role = Role.Button, onClick = onClick)) {
        EbtFotoEvento(evento.image, Modifier.matchParentSize(), evento.title, 96.sp)
        Box(Modifier.matchParentSize().background(velo))
        Text(
            evento.organization.name, style = MaterialTheme.typography.labelMedium, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.TopStart).padding(12.dp).background(Color.Black.copy(alpha = 0.5f), CircleShape).padding(horizontal = 10.dp, vertical = 4.dp),
        )
        Column(Modifier.align(Alignment.BottomStart).padding(start = 15.dp, end = 15.dp, bottom = abajo)) {
            if (hito.dias > 0) Row(verticalAlignment = Alignment.Bottom) {
                Text("${hito.dias}", style = MaterialTheme.typography.displayLarge.copy(fontSize = 58.sp, lineHeight = 58.sp), color = Color.White, maxLines = 1)
                Text(if (hito.dias == 1) "día" else "días", style = MaterialTheme.typography.titleSmall, color = Color.White, modifier = Modifier.padding(start = 6.dp, bottom = 9.dp))
            } else Text(hito.faltan, style = MaterialTheme.typography.displayLarge, color = Color.White)
            Text(evento.title, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 17.sp, lineHeight = 20.sp), color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(if (hito.abreVenta) "para abrir su venta" else if (hito.enCurso) "está pasando" else "para el evento", style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.92f), modifier = Modifier.padding(top = 2.dp))
        }
    }
}

/** Los eventos mas proximos en una ficha: se desliza de uno a otro y se toca para entrar. */
@Composable
internal fun FichaProximos(hitos: List<HitoEvento>, onAbrir: (String) -> Unit, modifier: Modifier = Modifier) {
    val vistos = remember(hitos) { hitos.take(5) }
    val paginas = rememberPagerState { vistos.size }
    Box(modifier.clip(EsquinaFicha)) {
        HorizontalPager(paginas, Modifier.fillMaxSize(), key = { vistos.getOrNull(it)?.evento?.id ?: it }) { i ->
            vistos.getOrNull(i)?.let { h -> CartelEvento(h, { onAbrir(h.evento.id) }, Modifier.fillMaxSize(), abajo = if (vistos.size > 1) 28.dp else 15.dp) }
        }
        if (vistos.size > 1) Row(Modifier.align(Alignment.BottomStart).padding(start = 15.dp, bottom = 13.dp), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
            vistos.indices.forEach { i ->
                val puesto = i == paginas.currentPage
                Box(Modifier.size(width = if (puesto) 16.dp else 6.dp, height = 6.dp).background(Color.White.copy(alpha = if (puesto) 1f else 0.5f), CircleShape))
            }
        }
    }
}

/** Un par de fichas del mismo alto. */
@Composable
internal fun ParDeFichas(modifier: Modifier = Modifier, alto: Dp = altoFicha(), izquierda: @Composable (Modifier) -> Unit, derecha: @Composable (Modifier) -> Unit) {
    Row(modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        izquierda(Modifier.weight(1f).height(alto))
        derecha(Modifier.weight(1f).height(alto))
    }
}

/** Titulo de una parte y, si aplica, su accion a la derecha. */
@Composable
internal fun TituloConAccion(texto: String, accion: String?, onAccion: () -> Unit, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(start = EbtDimens.Gutter, end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(texto, style = MaterialTheme.typography.headlineSmall.copy(fontSize = 20.sp), color = EbtColors.Paper, modifier = Modifier.weight(1f))
        if (accion != null) Box(
            Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onAccion).heightIn(min = 44.dp).widthIn(min = 44.dp).padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center,
        ) { Text(accion, style = MaterialTheme.typography.titleSmall, color = EbtColors.Enlace) }
    }
}

/** Barras blancas de una ficha: un dia sin venta deja su marca. */
@Composable
internal fun BarrasFicha(valores: List<Double>, modifier: Modifier = Modifier) {
    val tope = (valores.maxOrNull() ?: 0.0).coerceAtLeast(0.01)
    Row(modifier.fillMaxWidth().height(40.dp), horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
        valores.forEach { v ->
            val parte = (v.coerceAtLeast(0.0) / tope).toFloat()
            Box(Modifier.weight(1f).fillMaxHeight(if (parte > 0f) parte.coerceAtLeast(0.14f) else 0.07f).background(Color.White.copy(alpha = if (parte > 0f) 1f else 0.32f), CircleShape))
        }
    }
}
