package mx.experiencebt.mobile.ui.platform

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowDropDown
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/**
 * Adjuntar carteles, fotos, logos o PDF y que la IA llene el formulario (Adam, 25-12-2026). Va al principio del alta. Lo
 * que lleno se dice aqui mismo y se puede deshacer.
 */
@Composable
internal fun ArteConIa(arte: ArteIa, titulo: String, ayuda: String, llenado: List<String>, onDeshacer: () -> Unit, conFechas: Boolean, enabled: Boolean) {
    val alElegir: (List<Uri>) -> Unit = { arte.agregar(it) }
    val fotos = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(MAX_ARTE), alElegir)
    val archivos = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments(), alElegir)

    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).background(EbtColors.Grafica.copy(alpha = 0.16f), CircleShape), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.AutoAwesome, contentDescription = null, tint = EbtColors.Grafica, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(EbtDimens.Gap))
            Text(titulo, style = MaterialTheme.typography.titleLarge, color = EbtColors.Paper)
        }
        Text(ayuda, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted, modifier = Modifier.padding(top = EbtDimens.GapSmall))

        arte.artes.forEach { a ->
            Row(Modifier.fillMaxWidth().padding(top = EbtDimens.Gap), verticalAlignment = Alignment.CenterVertically) {
                Image(
                    a.vista, contentDescription = null, contentScale = if (a.tipo == TipoArte.Logo) ContentScale.Fit else ContentScale.Crop,
                    modifier = Modifier.size(68.dp).clip(RoundedCornerShape(12.dp)).background(EbtColors.SurfaceHigh),
                )
                Column(Modifier.weight(1f).padding(start = EbtDimens.Gap)) {
                    Text(a.nombre, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Elegir(a.tipo.etiqueta, TipoArte.entries.map { it.clave to it.etiqueta }, enabled = enabled && !arte.ocupado) { c ->
                        TipoArte.de(c)?.let { arte.cambiarTipo(a.id, it) }
                    }
                }
                IconButton(onClick = { arte.quitar(a.id) }, enabled = enabled) {
                    Icon(Icons.Outlined.Close, contentDescription = "Quitar ${a.nombre}", tint = EbtColors.Muted)
                }
            }
        }

        Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
            if (arte.ocupado) {
                Row(Modifier.padding(top = EbtDimens.Gap), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(color = EbtColors.Grafica, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
                    Text(
                        if (arte.abriendo) "Abriendo los archivos…" else "La IA está leyendo tu arte…",
                        style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, modifier = Modifier.padding(start = EbtDimens.GapSmall),
                    )
                }
            } else {
                if (llenado.isNotEmpty()) {
                    Row(Modifier.fillMaxWidth().padding(top = EbtDimens.Gap), verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "La IA llenó: ${llenado.joinToString(", ")}. Revísalo antes de seguir.",
                            style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper, modifier = Modifier.weight(1f),
                        )
                        EbtTextButton("Deshacer", onDeshacer)
                    }
                }
                (listOfNotNull(arte.lectura?.aviso) + if (conFechas) arte.lectura?.avisos.orEmpty() else emptyList()).forEach {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Warning, modifier = Modifier.padding(top = EbtDimens.GapSmall))
                }
                arte.error?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger, modifier = Modifier.padding(top = EbtDimens.GapSmall))
                }
                if (arte.artes.isNotEmpty() && (arte.lectura == null || arte.lectura?.aviso != null)) {
                    EbtTextButton("Volver a leer", { arte.leer() })
                }
            }
        }

        if (!arte.lleno) {
            Row(Modifier.fillMaxWidth().padding(top = EbtDimens.Gap), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                EbtSecondaryButton(
                    "Fotos", { fotos.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                    Modifier.weight(1f), enabled = enabled && !arte.ocupado,
                )
                EbtSecondaryButton(
                    "Archivos o PDF", { archivos.launch(arrayOf("image/*", "application/pdf")) },
                    Modifier.weight(1f), enabled = enabled && !arte.ocupado,
                )
            }
            Text(
                "Hasta $MAX_ARTE. Puedes seguir sin arte.",
                style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint, modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
}

/** Un valor con su lista: tocar abre las opciones. */
@Composable
internal fun Elegir(valor: String, opciones: List<Pair<String, String>>, modifier: Modifier = Modifier, etiqueta: String? = null, enabled: Boolean = true, onPick: (String) -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    Box(modifier) {
        val forma = RoundedCornerShape(EbtDimens.RadiusSmall)
        Row(
            (if (etiqueta != null) Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(forma).background(EbtColors.InkSoft).border(1.dp, EbtColors.BorderStrong, forma) else Modifier.heightIn(min = 44.dp))
                .clickable(enabled = enabled, role = Role.DropdownList) { abierto = true }
                .padding(horizontal = if (etiqueta != null) 16.dp else 0.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(if (etiqueta != null) Modifier.weight(1f) else Modifier) {
                if (etiqueta != null) Text(etiqueta, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
                Text(valor, style = MaterialTheme.typography.bodyLarge, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Icon(Icons.Outlined.ArrowDropDown, contentDescription = null, tint = EbtColors.Muted)
        }
        DropdownMenu(expanded = abierto, onDismissRequest = { abierto = false }, containerColor = EbtColors.Surface) {
            opciones.forEach { (clave, nombre) ->
                DropdownMenuItem(text = { Text(nombre, color = EbtColors.Paper) }, onClick = { abierto = false; onPick(clave) })
            }
        }
    }
}

/** Una parte del formulario: titulo y campos separados parejo. */
@Composable
internal fun Seccion(titulo: String, ayuda: String? = null, content: @Composable ColumnScope.() -> Unit) {
    EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
        EbtSectionHeader(titulo, ayuda)
        Spacer(Modifier.height(EbtDimens.GapSmall))
        Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap), content = content)
    }
}

@Composable
internal fun Tira(content: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall), verticalAlignment = Alignment.CenterVertically,
    ) { content() }
}

private val HEX = Regex("^#[0-9a-fA-F]{6}$")
internal fun esColor(s: String) = HEX.matches(s.trim())
internal fun colorDe(s: String): Color = if (esColor(s)) Color(android.graphics.Color.parseColor(s.trim())) else Color.Transparent

@Composable
internal fun Muestra(color: String, lado: Int = 28) {
    Box(Modifier.size(lado.dp).clip(CircleShape).background(colorDe(color)).border(1.dp, EbtColors.BorderStrong, CircleShape))
}

/** El «+» de una lista: dar de alta uno nuevo. */
@Composable
internal fun EbtNuevo(que: String, onClick: () -> Unit) {
    IconButton(onClick = onClick) {
        Box(Modifier.size(40.dp).background(EbtColors.Cta, CircleShape), contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.Add, contentDescription = que, tint = Color.White, modifier = Modifier.size(24.dp))
        }
    }
}

/** Paso de un alta que ya termino: que quedo y que no. */
internal data class PasoAlta(val nombre: String, val bien: Boolean, val detalle: String? = null)

/** Un recinto que se puede elegir en vez de escribirlo. */
data class VenueSuggestion(
    val id: String, val name: String, val address: String, val city: String, val state: String, val mapsUrl: String,
    /** Del catalogo: su plano con zonas se copia al evento. */
    val delCatalogo: Boolean,
) {
    val lugar get() = listOf(address, city).filter { it.isNotBlank() }.joinToString(", ")
}

internal fun sugerencias(json: String, delCatalogo: Boolean): List<VenueSuggestion> = org.json.JSONArray(json).objetos().mapNotNull { o ->
    VenueSuggestion(
        id = o.texto("id") ?: return@mapNotNull null, name = o.texto("name") ?: return@mapNotNull null,
        address = o.texto("address").orEmpty(), city = o.texto("city").orEmpty(), state = o.texto("state").orEmpty(),
        mapsUrl = o.texto("website")?.takeIf(::esMapa).orEmpty(), delCatalogo = delCatalogo,
    )
}

private val MAPA = Regex("^https://(www\\.)?(google\\.[a-z.]+/maps|maps\\.app\\.goo\\.gl|maps\\.google\\.|goo\\.gl/maps)", RegexOption.IGNORE_CASE)
internal fun esMapa(s: String) = MAPA.containsMatchIn(s.trim())
