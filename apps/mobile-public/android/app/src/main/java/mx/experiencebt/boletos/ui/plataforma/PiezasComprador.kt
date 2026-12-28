package mx.experiencebt.boletos.ui.plataforma

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.QrCode2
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TintaCromo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.colorProfundo
import mx.experiencebt.boletos.ui.home.cuantoFalta
import mx.experiencebt.boletos.ui.home.iniciales
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Instant

private val RADIO_HOJA = 28.dp

/** La foto de arriba de Inicio: a quién saluda, su cuenta y el buscador. La hoja del contenido se monta encima. */
@Composable
internal fun PortadaInicio(titulo: String, nombre: String?, abrirCuenta: () -> Unit, buscar: () -> Unit) {
    Box(Modifier.fillMaxWidth().background(TintaCromo)) {
        Image(painterResource(R.drawable.foto_ebt), null, Modifier.matchParentSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter)
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.6f), 0.5f to Color.Black.copy(alpha = 0.38f), 1f to Color.Black.copy(alpha = 0.66f))))
        Column(Modifier.statusBarsPadding().padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.m, bottom = Medidas.l + RADIO_HOJA)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TopeLetra(1.4f) {
                    Text(
                        titulo, style = MaterialTheme.typography.displaySmall, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).semantics { heading() },
                    )
                }
                Box(
                    Modifier.padding(start = Medidas.m).size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = abrirCuenta)
                        .semantics { contentDescription = if (nombre == null) "Entrar a tu cuenta" else "Tu cuenta" },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.size(44.dp).clip(CircleShape).background(Cromo.suave), contentAlignment = Alignment.Center) {
                        if (nombre == null) Icon(Icons.Outlined.PersonOutline, null, Modifier.size(22.dp), tint = TintaCromo)
                        else TopeLetra(1f) { Text(iniciales(nombre), style = MaterialTheme.typography.labelLarge, color = TintaCromo, modifier = Modifier.clearAndSetSemantics {}) }
                    }
                }
            }
            Row(
                Modifier.padding(top = Medidas.l).fillMaxWidth().clip(CircleShape).background(Color.White.copy(alpha = 0.22f))
                    .border(1.dp, Color.White.copy(alpha = 0.35f), CircleShape).clickable(role = Role.Button, onClickLabel = "Buscar eventos", onClick = buscar)
                    .heightIn(min = 50.dp).padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, null, Modifier.size(22.dp), tint = Color.White)
                Text(
                    "Evento, lugar o ciudad", style = MaterialTheme.typography.bodyLarge, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = Medidas.m),
                )
            }
        }
        // El borde redondo de la hoja que sigue.
        Box(
            Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(RADIO_HOJA).clip(RoundedCornerShape(topStart = RADIO_HOJA, topEnd = RADIO_HOJA))
                .background(LocalPaleta.current.fondo),
        )
    }
}

/** El boleto que sigue, con la foto y el color de su cliente: qué es, cuándo, dónde se sienta y su QR a un toque. */
@Composable
internal fun PaseProximo(o: OrdenGuardada, evento: EventoResumen?, modifier: Modifier = Modifier, abrir: () -> Unit) {
    val fondo = LocalPaleta.current.fondo
    val oscuro = colorProfundo(o)
    val vivo = remember(o.marca) {
        o.marca?.let { m -> runCatching { Color(0xFF000000 or (m.acento ?: m.primario).removePrefix("#").toLong(16)) }.getOrNull() } ?: Color(0xFF1D4ED8)
    }
    val inicia = o.iniciaEn
    val falta = inicia?.takeIf { it.isAfter(Instant.now()) }?.let { cuantoFalta(it) }
    val datos = buildList {
        if (inicia != null && o.variosDias) {
            // La hora en que abre el primer día no dice nada de un evento de varios.
            add("Fechas" to o.fechas.substringBeforeLast(" "))
        } else if (inicia != null) {
            add("Día" to Fechas.diaCorto(inicia).replaceFirstChar(Char::uppercase))
            add("Hora" to Fechas.hora(inicia))
        }
        val lugar = o.pases?.pases?.firstOrNull()?.lugar
        add(if (o.accesos > 1 || lugar == null) "Boletos" to "${o.accesos.coerceAtLeast(1)}" else "Lugar" to lugar)
    }
    TopeLetra(1.3f) {
        Box(
            modifier.fillMaxWidth().clip(RoundedCornerShape(Medidas.radioPase)).background(oscuro)
                .clickable(role = Role.Button, onClickLabel = "Abrir el código QR", onClick = abrir),
        ) {
            ImagenCliente(evento?.imagen ?: evento?.cartel, null, Modifier.matchParentSize(), respaldo = {})
            Box(
                Modifier.matchParentSize().background(
                    Brush.linearGradient(0f to oscuro.copy(alpha = 0.96f), 0.55f to oscuro.copy(alpha = 0.82f), 1f to vivo.copy(alpha = 0.78f)),
                ),
            )
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).heightIn(min = 156.dp)) {
                Column(Modifier.weight(1f).padding(start = 18.dp, end = 14.dp, top = 16.dp, bottom = 16.dp)) {
                    Text(
                        listOfNotNull("Tu próximo evento", falta).joinToString(", "), style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.85f), maxLines = 2,
                    )
                    Text(
                        o.titulo, style = MaterialTheme.typography.headlineSmall, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                    Spacer(Modifier.weight(1f).heightIn(min = 14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        datos.forEachIndexed { i, (que, valor) ->
                            // El último se queda con lo que sobre: un lugar numerado es más largo que una hora.
                            Column((if (i == datos.lastIndex) Modifier.weight(1f, fill = false) else Modifier).semantics(mergeDescendants = true) {}) {
                                Text(que, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.78f), maxLines = 1)
                                Text(valor, style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
                // La línea por donde se corta el talón.
                Box(
                    Modifier.width(1.dp).fillMaxHeight().padding(vertical = 16.dp).drawBehind {
                        drawLine(
                            Color.White.copy(alpha = 0.6f), Offset(0f, 0f), Offset(0f, size.height), 1.5.dp.toPx(),
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 5.dp.toPx())),
                        )
                    },
                )
                Column(Modifier.width(92.dp).fillMaxHeight(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(56.dp).clip(RoundedCornerShape(16.dp)).background(Cromo.suave), contentAlignment = Alignment.Center) {
                        Icon(if (o.qrListo) Icons.Outlined.QrCode2 else Icons.Outlined.ConfirmationNumber, null, Modifier.size(32.dp), tint = TintaCromo)
                    }
                    Text("Abrir", style = MaterialTheme.typography.titleSmall, color = Color.White, modifier = Modifier.padding(top = Medidas.s))
                }
            }
            // Las muescas del boleto, del color de la hoja.
            Box(Modifier.align(Alignment.TopEnd).offset(x = (-83).dp, y = (-9).dp).size(18.dp).background(fondo, CircleShape))
            Box(Modifier.align(Alignment.BottomEnd).offset(x = (-83).dp, y = 9.dp).size(18.dp).background(fondo, CircleShape))
        }
    }
}

/** Los dos cuadros grandes: lo que guardó, con la foto del más próximo, y recibir un boleto con su código. */
@Composable
internal fun CuadrosComprador(guardados: List<EventoResumen>, irAGuardados: () -> Unit, conCodigo: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val apilados = LocalDensity.current.fontScale >= 1.6f
    val uno = @Composable { m: Modifier ->
        val foto = guardados.firstNotNullOfOrNull { it.imagen ?: it.cartel }
        Cuadro(
            "Guardados",
            when (guardados.size) { 0 -> "Toca el corazón de un evento"; 1 -> guardados.first().titulo; else -> "${guardados.size} eventos" },
            sobreFoto = foto != null, abrir = irAGuardados, modifier = m,
        ) {
            if (foto != null) {
                ImagenCliente(foto, null, Modifier.matchParentSize(), respaldo = {})
                Box(Modifier.matchParentSize().background(Brush.verticalGradient(0.1f to Color.Black.copy(alpha = 0.12f), 1f to Color.Black.copy(alpha = 0.82f))))
            } else Icono3D(Modulo.Corazon, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-8).dp), 72.dp)
        }
    }
    val dos = @Composable { m: Modifier ->
        Cuadro("Tengo un código", "Recibe un boleto", sobreFoto = false, abrir = conCodigo, modifier = m) {
            Icono3D(Modulo.Regalo, Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-8).dp), 72.dp)
        }
    }
    if (apilados) Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Medidas.m)) { uno(Modifier.fillMaxWidth()); dos(Modifier.fillMaxWidth()) }
    else Row(modifier.fillMaxWidth().height(IntrinsicSize.Min).background(p.fondo), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
        uno(Modifier.weight(1f).fillMaxHeight()); dos(Modifier.weight(1f).fillMaxHeight())
    }
}

@Composable
private fun Cuadro(
    titulo: String, detalle: String, sobreFoto: Boolean, abrir: () -> Unit, modifier: Modifier,
    fondo: @Composable androidx.compose.foundation.layout.BoxScope.() -> Unit,
) {
    val p = LocalPaleta.current
    Box(
        modifier.heightIn(min = 128.dp).clip(RoundedCornerShape(20.dp)).background(if (sobreFoto) TintaCromo else p.superficie2)
            .clickable(role = Role.Button, onClick = abrir),
    ) {
        fondo()
        TopeLetra(1.4f) {
            Column(Modifier.align(Alignment.BottomStart).padding(start = 14.dp, end = 14.dp, top = 62.dp, bottom = 12.dp)) {
                Text(titulo, style = MaterialTheme.typography.titleMedium, color = if (sobreFoto) Color.White else p.texto, maxLines = 2)
                Text(
                    detalle, style = MaterialTheme.typography.bodyMedium, color = if (sobreFoto) Color.White.copy(alpha = 0.88f) else p.apagado,
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}
