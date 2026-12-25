package mx.experiencebt.boletos.ui.plataforma

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.ui.components.MarcaEbt
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.home.Globo
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.statusBarsPadding
import mx.experiencebt.boletos.ui.components.Ancho

/** Los cuatro lugares de la app ExperienceBT. */
enum class Lugar(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector) {
    Inicio("Inicio", Icons.Outlined.Home, Icons.Filled.Home),
    Buscar("Buscar", Icons.Outlined.Search, Icons.Outlined.Search),
    Boletos("Mis boletos", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber),
    Cuenta("Cuenta", Icons.Outlined.PersonOutline, Icons.Filled.Person),
}

/** Filtro de Buscar que no es una categoría. */
internal const val GUARDADOS = "guardados"

internal val TintaCromo = Color(0xFF14171C)

/** Barra flotante: la pestaña activa es una placa de cromo, como el logo. */
@Composable
internal fun BarraPlataforma(activo: Lugar, elegir: (Lugar) -> Unit, globo: (Lugar) -> Int) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(32.dp)
    Box(
        Modifier.fillMaxWidth().background(p.fondo).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier.widthIn(max = 520.dp).fillMaxWidth()
                .shadow(if (p.oscuro) 0.dp else 14.dp, forma, clip = false, ambientColor = Color.Black.copy(alpha = 0.10f), spotColor = Color.Black.copy(alpha = 0.18f))
                .clip(forma).background(p.superficie)
                .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
                .selectableGroup().padding(6.dp),
        ) {
            Lugar.entries.forEach { l ->
                val si = l == activo
                val n = globo(l)
                val tinta = if (si) TintaCromo else p.apagado
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(26.dp))
                        .then(if (si) Modifier.background(Cromo.suave).border(1.dp, Color.White.copy(alpha = 0.7f), RoundedCornerShape(26.dp)) else Modifier)
                        .selectable(selected = si, role = Role.Tab, onClick = { elegir(l) })
                        .heightIn(min = 52.dp).padding(vertical = 6.dp)
                        .semantics { if (n > 0) contentDescription = "$n por ver" },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box {
                        Icon(if (si) l.iconoActivo else l.icono, null, Modifier.padding(horizontal = 10.dp).size(24.dp), tint = tinta)
                        if (n > 0) Globo(n, Modifier.align(Alignment.TopEnd))
                    }
                    // La letra no crece: así las cuatro etiquetas caben enteras.
                    TopeLetra(1f) { Text(l.titulo, style = MaterialTheme.typography.bodySmall, color = tinta, maxLines = 1, softWrap = false) }
                }
            }
        }
    }
}

/**
 * Menú lateral de tableta: el mismo orden y los mismos nombres que la barra del teléfono. En ancho de escritorio lleva la
 * marca y el nombre junto al ícono, como el panel web; en tableta vertical, ícono con el nombre debajo.
 */
@Composable
internal fun RielPlataforma(activo: Lugar, ancho: Ancho, elegir: (Lugar) -> Unit, globo: (Lugar) -> Int) {
    val p = LocalPaleta.current
    val amplio = ancho == Ancho.Escritorio
    Row(Modifier.width(ancho.riel).fillMaxHeight()) {
        Column(
            Modifier.weight(1f).fillMaxHeight().background(p.superficie).statusBarsPadding().navigationBarsPadding()
                .padding(horizontal = if (amplio) 14.dp else 8.dp, vertical = 18.dp).selectableGroup(),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                Modifier.fillMaxWidth().padding(start = if (amplio) 8.dp else 0.dp, bottom = 18.dp),
                horizontalArrangement = if (amplio) Arrangement.Start else Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
            ) {
                MarcaEbt(lado = 34.dp)
                if (amplio) TopeLetra(1.15f) {
                    Text(
                        ConfigCliente.NOMBRE_PLATAFORMA, style = MaterialTheme.typography.titleLarge, color = p.texto, maxLines = 1,
                        modifier = Modifier.padding(start = 10.dp),
                    )
                }
            }
            Lugar.entries.forEach { l ->
                val si = l == activo
                val n = globo(l)
                val tinta = if (si) TintaCromo else p.apagado
                val forma = RoundedCornerShape(18.dp)
                val placa = Modifier.fillMaxWidth().clip(forma)
                    .then(if (si) Modifier.background(Cromo.suave).border(1.dp, Color.White.copy(alpha = 0.7f), forma) else Modifier)
                    .selectable(selected = si, role = Role.Tab, onClick = { elegir(l) })
                    .semantics { if (n > 0) contentDescription = "$n por ver" }
                val icono = @Composable {
                    Box {
                        Icon(if (si) l.iconoActivo else l.icono, null, Modifier.padding(horizontal = 10.dp).size(24.dp), tint = tinta)
                        if (n > 0 && !amplio) Globo(n, Modifier.align(Alignment.TopEnd))
                    }
                }
                if (amplio) {
                    Row(placa.heightIn(min = 52.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        icono()
                        Box(Modifier.weight(1f)) {
                            TopeLetra(1.2f) { Text(l.titulo, style = MaterialTheme.typography.titleMedium, color = if (si) TintaCromo else p.texto, maxLines = 1) }
                        }
                        // Con el nombre al lado, el contador va al final del renglón: sobre el ícono tapaba la primera letra.
                        if (n > 0) Globo(n, Modifier.padding(end = 10.dp))
                    }
                } else {
                    Column(
                        placa.heightIn(min = 64.dp).padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        icono()
                        TopeLetra(1f) { Text(l.titulo, style = MaterialTheme.typography.bodySmall, color = tinta, maxLines = 1, softWrap = false) }
                    }
                }
            }
        }
        Box(Modifier.width(1.dp).fillMaxHeight().background(p.linea))
    }
}

/** Salida del evento: dice que se vuelve a ExperienceBT, no a la app del cliente. */
@Composable
internal fun VolverPlataforma(cerrar: () -> Unit) {
    TopeLetra(1.3f) {
        Row(
            Modifier.heightIn(min = 44.dp).clip(CircleShape).background(TintaCromo)
                .clickable(role = Role.Button, onClickLabel = "Volver a ExperienceBT", onClick = cerrar).padding(start = 8.dp, end = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, null, tint = Color.White, modifier = Modifier.size(22.dp))
            MarcaEbt(lado = 22.dp)
            Spacer(Modifier.width(6.dp))
            Text(ConfigCliente.NOMBRE_PLATAFORMA, style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
        }
    }
}

/** Iniciales en una moneda de cromo. */
@Composable
internal fun AvatarCromo(nombre: String, lado: Dp, modifier: Modifier = Modifier) {
    val letras = nombre.substringBefore('@').split(' ', '.').filter { it.isNotBlank() && !it.equals("de", true) }
        .take(2).joinToString("") { it.take(1) }.uppercase()
    Box(
        modifier.size(lado).clip(CircleShape).background(Cromo.brocha(220f, 220f)).border(1.dp, Color.White.copy(alpha = 0.8f), CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        TopeLetra(1f) {
            Text(
                letras, style = if (lado > 50.dp) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleSmall, color = TintaCromo,
                modifier = Modifier.clearAndSetSemantics { },
            )
        }
    }
}

/** Ícono y nombre corto de cada categoría de la API. */
internal fun moduloDe(categoria: String): Modulo = when (categoria.uppercase()) {
    "MUSIC" -> Modulo.Musica
    "SPORTS" -> Modulo.Trofeo
    "THEATER" -> Modulo.Mascara
    "COMEDY", "STANDUP" -> Modulo.Eventos
    "FESTIVAL" -> Modulo.Rueda
    "FAMILY" -> Modulo.Ninos
    "CONFERENCE" -> Modulo.Equipo
    "WORKSHOP" -> Modulo.Estrella
    "CINEMA" -> Modulo.Camara
    else -> Modulo.Comprar
}

@Composable
internal fun Hueco(alto: Dp = Medidas.xl) = Spacer(Modifier.height(alto))
