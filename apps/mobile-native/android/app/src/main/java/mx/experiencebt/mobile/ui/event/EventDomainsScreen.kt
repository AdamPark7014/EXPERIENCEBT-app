package mx.experiencebt.mobile.ui.event

import mx.experiencebt.mobile.ui.components.EbtIconos
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.Icons
import androidx.compose.material3.Icon
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtDivider
import mx.experiencebt.mobile.ui.components.EbtPortada
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.components.EbtTablero

/**
 * Los cinco hosts del cliente mas la URL publica del evento.
 *
 * Todo sale del bootstrap (`EventCard.hosts`): son los dominios que Traefik ya
 * enruta. El alta de dominios y el DNS no estan en la API movil, asi que aqui
 * solo se consultan y se copian.
 */

private data class HostRow(val label: String, val value: String, val hint: String, val icon: ImageVector)

@Composable
fun EventDomainsScreen(
    event: EventCard,
    padding: PaddingValues,
    onOpenPublicPage: (() -> Unit)?,
) {
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val hosts = event.hosts

    val venta = listOf(
        HostRow("Tienda", hosts.storefront, "Donde compra el público", EbtIconos.Vender),
        HostRow("Taquilla", hosts.boxoffice, "Venta en persona", EbtIconos.Taquilla),
    ).filter { it.value.isNotBlank() }
    val equipo = listOf(
        HostRow("Gestión", hosts.manager, "Panel del organizador", EbtIconos.Reportes),
        HostRow("Administración", hosts.admin, "Panel de administración", EbtIconos.Ajustes),
        HostRow("Control de acceso", hosts.access, "Escaneo en puerta", EbtIconos.Escanear),
    ).filter { it.value.isNotBlank() }
    val lado = Modifier.padding(horizontal = EbtDimens.Gutter)

    fun copy(label: String, value: String) {
        clipboard.setText(AnnotatedString(value))
        Toast.makeText(context, "$label: dirección copiada", Toast.LENGTH_SHORT).show()
    }

    EbtTablero(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(bottom = 32.dp),
        espacio = EbtDimens.Gap,
    ) {
        if (hosts.publicUrl.isNotBlank()) {
            item(key = "portada") {
                Column(lado, verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    EbtPortada(
                        url = event.image, titulo = event.title, linea = sinEsquema(hosts.publicUrl),
                        estado = event.organization.name,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                        if (onOpenPublicPage != null) EbtPrimaryButton("Ver página", onOpenPublicPage, Modifier.weight(1f))
                        EbtSecondaryButton(
                            "Compartir",
                            {
                                val envio = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "${event.title}\n${hosts.publicUrl}")
                                context.startActivity(Intent.createChooser(envio, null))
                            },
                            Modifier.weight(1f),
                        )
                    }
                }
            }
        }

        if (hosts.publicUrl.isBlank() && venta.isEmpty() && equipo.isEmpty()) {
            item(key = "vacio", ancho = true) { ConsoleNote("Este cliente todavía no tiene direcciones web.", lado) }
        }

        if (venta.isNotEmpty()) item(key = "venta") { Direcciones("Para vender", venta, lado, ::copy) }
        if (equipo.isNotEmpty()) item(key = "equipo") { Direcciones("Para tu equipo", equipo, lado, ::copy) }

        item(key = "nota") {
            ConsoleNote("Para usar un dominio propio, pídeselo a ExperienceBT.", lado)
        }
    }
}

private fun sinEsquema(url: String) = url.removePrefix("https://").removeSuffix("/")

/** Toda la fila copia: es lo unico que se hace con una direccion que se abre en otro equipo. */
@Composable
private fun Direcciones(titulo: String, filas: List<HostRow>, modifier: Modifier, onCopiar: (String, String) -> Unit) {
    EbtCard(modifier) {
        EbtSectionHeader(titulo)
        filas.forEachIndexed { i, fila ->
            if (i > 0) EbtDivider(Modifier.padding(start = 40.dp))
            EbtRow(
                title = fila.label,
                subtitle = sinEsquema(fila.value),
                meta = fila.hint,
                icon = fila.icon,
                trailing = { Icon(Icons.Outlined.ContentCopy, contentDescription = "Copiar", tint = EbtColors.Muted) },
                onClick = { onCopiar(fila.label, fila.value) },
            )
        }
    }
}
