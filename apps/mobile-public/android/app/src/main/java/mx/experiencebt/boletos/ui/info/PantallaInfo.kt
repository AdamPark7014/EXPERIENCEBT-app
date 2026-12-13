package mx.experiencebt.boletos.ui.info

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonCromo
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.IconoTinta
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.util.Acciones

@Composable
fun PantallaInfo(modelo: AppModelo) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
    var abierta by rememberSaveable { mutableIntStateOf(-1) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = 20.dp),
    ) {
        Spacer(Modifier.height(18.dp))
        Text("Cómo llegar", style = MaterialTheme.typography.displaySmall, color = p.texto)
        Spacer(Modifier.height(16.dp))
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(p.superficie).border(1.dp, p.linea, RoundedCornerShape(26.dp))) {
            Image(painterResource(c.vivencias.last().foto), contentDescription = "Acceso a ${c.sede}", contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f))
            Column(Modifier.padding(18.dp)) {
                Text(c.sede, style = MaterialTheme.typography.headlineSmall, color = p.texto)
                Spacer(Modifier.height(4.dp))
                Text(c.direccion, style = MaterialTheme.typography.bodyLarge, color = p.apagado)
                Spacer(Modifier.height(16.dp))
                BotonCromo("Abrir en Mapas", onClick = { Acciones.abrirMapa(ctx, c.mapsQuery) }, icono = Icons.Outlined.Directions, modifier = Modifier.fillMaxWidth())
            }
        }

        Spacer(Modifier.height(14.dp))
        Dato(Icons.Outlined.CalendarMonth, c.acentos[2], "Fechas", c.fechas)
        Dato(Icons.Outlined.AccessTime, c.acentos[3], "Horario", c.horario)

        Text("Preguntas frecuentes", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.padding(top = 28.dp, bottom = 10.dp))
        Tarjeta(Modifier.fillMaxWidth(), relleno = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 4.dp)) {
            Column {
                c.preguntas.forEachIndexed { i, (q, a) ->
                    if (i > 0) HorizontalDivider(color = p.linea)
                    Column(
                        Modifier.fillMaxWidth().animateContentSize().clickable(role = Role.Button) { abierta = if (abierta == i) -1 else i }
                            .heightIn(min = 56.dp).padding(vertical = 14.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(q, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
                            Icon(Icons.Outlined.ExpandMore, null, tint = p.apagado, modifier = Modifier.rotate(if (abierta == i) 180f else 0f))
                        }
                        if (abierta == i) {
                            Spacer(Modifier.height(8.dp))
                            Text(a, style = MaterialTheme.typography.bodyLarge, color = p.apagado)
                        }
                    }
                }
            }
        }

        Text("Apariencia", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.padding(top = 28.dp, bottom = 10.dp))
        Row(
            Modifier.fillMaxWidth().clip(CircleShape).background(p.superficie2).padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Apariencia.entries.forEach { a ->
                val activa = a == apariencia
                Box(
                    Modifier.weight(1f).height(44.dp).clip(CircleShape)
                        .background(if (activa) p.superficie else Color.Transparent)
                        .then(if (activa) Modifier.border(1.dp, p.linea, CircleShape) else Modifier)
                        .clickable(role = Role.RadioButton) { modelo.cambiarApariencia(a) },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        when (a) { Apariencia.Claro -> "Claro"; Apariencia.Oscuro -> "Oscuro"; Apariencia.Sistema -> "Sistema" },
                        style = MaterialTheme.typography.labelLarge, color = if (activa) p.texto else p.apagado,
                    )
                }
            }
        }

        Spacer(Modifier.height(24.dp))
        Tarjeta(Modifier.fillMaxWidth(), relleno = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 4.dp)) {
            Column {
                Enlace("Comparte la feria", Icons.Outlined.Share) {
                    Acciones.compartir(ctx, "${c.nombre} ${c.edicion} · ${c.fechas}. Boletos oficiales: ${c.web}")
                }
                HorizontalDivider(color = p.linea)
                Enlace("Términos y condiciones", Icons.AutoMirrored.Outlined.OpenInNew) { Acciones.abrirWeb(ctx, c.web + "/terminos") }
                HorizontalDivider(color = p.linea)
                Enlace("Aviso de privacidad", Icons.AutoMirrored.Outlined.OpenInNew) { Acciones.abrirWeb(ctx, c.web + "/privacidad") }
                HorizontalDivider(color = p.linea)
                Enlace("Ayuda", Icons.AutoMirrored.Outlined.OpenInNew) { Acciones.abrirWeb(ctx, c.web + "/ayuda") }
            }
        }
        Spacer(Modifier.height(8.dp))
        SelloEbt()
        Text("Versión ${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.labelMedium, color = p.apagado, modifier = Modifier.align(Alignment.CenterHorizontally).padding(bottom = 24.dp))
    }
}

@Composable
private fun Dato(icono: androidx.compose.ui.graphics.vector.ImageVector, color: Color, titulo: String, valor: String) {
    val p = LocalPaleta.current
    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        IconoTinta(icono, color)
        Spacer(Modifier.width(14.dp))
        Column {
            Etiqueta(titulo)
            Text(valor, style = MaterialTheme.typography.titleMedium, color = p.texto)
        }
    }
}

@Composable
private fun Enlace(texto: String, icono: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 56.dp).padding(vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f))
        Icon(icono, null, tint = p.apagado, modifier = Modifier.size(20.dp))
    }
}
