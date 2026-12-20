package mx.experiencebt.boletos.ui.info

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.home.abrirSede

/**
 * Info como lista agrupada: Cómo llegar (foto + «Abrir en Mapas» tonal), Fechas y horario (dato en mono), Preguntas
 * (acordeón sin bordes por fila), Apariencia (segmentado) y Ayuda.
 */
@Composable
fun PantallaInfo(modelo: AppModelo, abrirAsistente: () -> Unit = {}, abrirCuenta: () -> Unit = {}) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
    val config by modelo.config.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    var abierta by rememberSaveable { mutableIntStateOf(-1) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = Medidas.margen),
    ) {
        TituloGrande("Info", subtitulo = c.titulo)
        val transporte = config.pagina?.info?.transporte.orEmpty()

        // Cómo llegar: una tarjeta con la foto de la sede y un tonal (el primario de la app es comprar, no aquí).
        Etiqueta("Cómo llegar", Modifier.padding(start = Medidas.l, bottom = Medidas.s))
        Column(Modifier.fillMaxWidth().superficie()) {
            ImagenCliente(c.fotoLlegar, "Acceso a ${c.sede}", Modifier.fillMaxWidth().aspectRatio(16f / 9f))
            Column(Modifier.padding(Medidas.l)) {
                Text(c.sede, style = MaterialTheme.typography.titleMedium, color = p.texto)
                Text(c.direccion, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                Spacer(Modifier.height(Medidas.l))
                BotonTonal("Abrir en Mapas", onClick = { abrirSede(ctx, c) }, icono = Icons.Outlined.Directions, modifier = Modifier.fillMaxWidth())
            }
        }
        // Cómo llegar de la ficha (`info.transport`): auto, transporte público, estacionamiento.
        if (transporte.isNotEmpty()) {
            Grupo(Modifier.padding(top = Medidas.m)) {
                transporte.forEachIndexed { i, (t, d) -> Fila(t, icono = Icons.Outlined.Directions, subtitulo = d.ifBlank { null }, divisor = i > 0) }
            }
        }

        Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Fechas y horario") {
            Fila("Fechas", icono = Icons.Outlined.CalendarMonth, dato = c.fechas)
            if (c.horario.isNotBlank()) Fila("Horario", icono = Icons.Outlined.AccessTime, dato = c.horario, divisor = true)
        }

        if (c.preguntas.isNotEmpty()) Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Preguntas frecuentes") {
            c.preguntas.forEachIndexed { i, (q, a) ->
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
                        Spacer(Modifier.padding(start = Medidas.s))
                        Icon(Icons.Outlined.ExpandMore, null, tint = p.apagado, modifier = Modifier.rotate(girada))
                    }
                    if (abierta == i) {
                        Spacer(Modifier.height(Medidas.s))
                        Text(a, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                    }
                }
            }
        }

        val sesion by modelo.cuenta.collectAsStateWithLifecycle()
        Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Tu cuenta") {
            Fila(
                sesion?.nombre?.ifBlank { null } ?: if (sesion != null) "Tu cuenta" else "Entra o crea tu cuenta",
                icono = Icons.Outlined.AccountCircle,
                subtitulo = sesion?.correo ?: "Tus boletos en cualquier teléfono",
                chevron = true, onClick = abrirCuenta,
            )
        }

        Etiqueta("Apariencia", Modifier.padding(start = Medidas.l, top = Medidas.xl, bottom = Medidas.s))
        Segmentado(apariencia) { modelo.cambiarApariencia(it) }

        Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Ayuda") {
            Fila(
                "Pregúntale a ${c.titulo}", icono = Icons.Outlined.AutoAwesome, subtitulo = "Horarios, accesos y tu boleto, al momento",
                chevron = true, onClick = abrirAsistente,
            )
            Fila(if (c.host == Catalogo.HOST_FERIA) "Comparte la feria" else "Comparte el evento", icono = Icons.Outlined.Share, divisor = true, onClick = {
                Acciones.compartir(ctx, "${c.titulo} · ${c.fechas}. Boletos oficiales: ${c.web}")
            })
            // WhatsApp y correo de soporte salen solos cuando `data/Contacto.kt` tenga los datos oficiales.
            FilasContacto(c, folio = ordenes.firstOrNull()?.publicId, divisorInicial = true)
            Fila("Términos y condiciones", icono = Icons.Outlined.Description, divisor = true, chevron = true, onClick = { Acciones.abrirWeb(ctx, c.web + "/terminos") })
            Fila("Aviso de privacidad", icono = Icons.Outlined.PrivacyTip, divisor = true, chevron = true, onClick = { Acciones.abrirWeb(ctx, c.web + "/privacidad") })
        }

        SelloEbt()
        // «Acerca de esta app» (ronda 9 §1.7): de quién son los boletos y quién los opera.
        Text(
            "${c.cliente} · Boletos con ExperienceBT", style = MaterialTheme.typography.bodySmall, color = p.apagado,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            modifier = Modifier.align(Alignment.CenterHorizontally).padding(horizontal = Medidas.l),
        )
        Text(
            "Versión ${BuildConfig.VERSION_NAME}", style = Dato.etiqueta, color = p.apagado,
            modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = Medidas.xs, bottom = Medidas.xl),
        )
    }
}

/** Segmentado Claro / Oscuro / Sistema: pista neutra y la opción activa en superficie (sin color de acento). */
@Composable
private fun Segmentado(actual: Apariencia, elegir: (Apariencia) -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth().clip(CircleShape).background(p.superficie2).padding(Medidas.xs).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(Medidas.xs),
    ) {
        Apariencia.entries.forEach { a ->
            val activa = a == actual
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .then(if (activa) Modifier.shadow(1.dp, CircleShape) else Modifier)
                    .clip(CircleShape)
                    .background(if (activa) p.superficie else Color.Transparent)
                    .selectable(selected = activa, role = Role.RadioButton) { elegir(a) },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    when (a) {
                        Apariencia.Claro -> "Claro"
                        Apariencia.Oscuro -> "Oscuro"
                        Apariencia.Sistema -> "Sistema"
                    },
                    style = MaterialTheme.typography.labelLarge, color = if (activa) p.texto else p.apagado,
                    modifier = Modifier.padding(vertical = Medidas.s),
                )
            }
        }
    }
}
