package mx.experiencebt.mobile.ui.modulos

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.catalog.ModuleDef
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.platform.EbtLanzador
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

internal const val MAX_FAVORITOS = 6

/** La cuadricula de iconos de un perfil. */
@Composable
internal fun RejillaModulos(modulos: List<ModuleDef>, globos: Map<String, Int> = emptyMap(), onAbrir: (String) -> Unit) {
    val columnas = if (LocalDensity.current.fontScale > 1.5f) 2 else 4
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        modulos.chunked(columnas).forEach { fila ->
            Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.GapSmall)) {
                fila.forEach { m -> EbtLanzador(m.label, m.art, { onAbrir(m.key) }, Modifier.weight(1f), globos[m.key] ?: 0) }
                repeat(columnas - fila.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/**
 * Los favoritos como fichas. Con tres o mas, el primero va alto si `alta` lo pide (el de los eventos que siguen);
 * uno suelto al final ocupa todo el ancho.
 */
@Composable
internal fun MosaicoFavoritos(claves: List<String>, alta: String?, ficha: @Composable (String, Modifier) -> Unit) {
    val alto = altoFicha()
    val separacion = 10.dp
    var quedan = claves
    Column(verticalArrangement = Arrangement.spacedBy(separacion)) {
        if (alta != null && alta in claves && claves.size >= 3) {
            val otros = claves - alta
            quedan = otros.drop(2)
            Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter), horizontalArrangement = Arrangement.spacedBy(separacion)) {
                ficha(alta, Modifier.weight(1f).height(alto * 2 + separacion))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(separacion)) {
                    otros.take(2).forEach { ficha(it, Modifier.fillMaxWidth().height(alto)) }
                }
            }
        }
        quedan.chunked(2).forEach { par ->
            Row(Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter), horizontalArrangement = Arrangement.spacedBy(separacion)) {
                par.forEach { ficha(it, Modifier.weight(1f).height(if (it == alta) alto * 2 + separacion else alto)) }
            }
        }
    }
}

/** Elegir que va primero. El numero es el lugar que ocupa. */
@Composable
internal fun HojaFavoritos(modulos: List<ModuleDef>, elegidos: List<String>, onGuardar: (List<String>) -> Unit, onCerrar: () -> Unit) {
    var lista by remember { mutableStateOf(elegidos) }
    EbtHoja(titulo = "Tus favoritos", accion = "Guardar", activa = lista.isNotEmpty(), onAccion = { onGuardar(lista) }, onCerrar = onCerrar) {
        Column {
            Text("Elige hasta $MAX_FAVORITOS. Salen primero, en el orden en que los tocas.", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted, modifier = Modifier.padding(bottom = 6.dp))
            modulos.forEach { m ->
                val lugar = lista.indexOf(m.key)
                val puesto = lugar >= 0
                Row(
                    Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium)
                        .toggleable(value = puesto, enabled = puesto || lista.size < MAX_FAVORITOS, role = Role.Checkbox) { lista = if (puesto) lista - m.key else lista + m.key }
                        .padding(vertical = 7.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    m.art?.let { Image(painterResource(it), contentDescription = null, modifier = Modifier.size(46.dp)) }
                    Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                        Text(m.label, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
                        if (m.linea.isNotBlank()) Text(m.linea, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                    }
                    Box(Modifier.size(30.dp).clip(CircleShape).then(if (puesto) Modifier.background(EbtColors.Cta) else Modifier.background(EbtColors.SurfaceHigh)), contentAlignment = Alignment.Center) {
                        if (puesto) Text("${lugar + 1}", style = MaterialTheme.typography.titleSmall, color = androidx.compose.ui.graphics.Color.White)
                    }
                }
            }
        }
    }
}
