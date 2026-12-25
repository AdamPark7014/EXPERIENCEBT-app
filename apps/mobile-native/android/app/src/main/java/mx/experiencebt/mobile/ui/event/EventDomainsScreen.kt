package mx.experiencebt.mobile.ui.event

import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.Icons
import androidx.compose.material3.IconButton
import androidx.compose.material3.Icon
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtDivider
import android.widget.Toast
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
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

private data class HostRow(val label: String, val value: String, val hint: String, val art: Int)

@Composable
fun EventDomainsScreen(
    event: EventCard,
    padding: PaddingValues,
    onOpenPublicPage: (() -> Unit)?,
) {
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current
    val hosts = event.hosts

    val rows = listOf(
        HostRow("Página pública del evento", hosts.publicUrl, "Lo que ve quien compra", R.drawable.mod_pagina),
        HostRow("Tienda", hosts.storefront, "Catálogo y compra en línea", R.drawable.mod_comprar),
        HostRow("Taquilla", hosts.boxoffice, "Punto de venta presencial", R.drawable.mod_taquilla),
        HostRow("Gestión", hosts.manager, "Panel del organizador", R.drawable.mod_reportes),
        HostRow("Administración", hosts.admin, "Panel de administración", R.drawable.mod_ajustes),
        HostRow("Control de acceso", hosts.access, "Escaneo en puerta", R.drawable.mod_accesos),
    ).filter { it.value.isNotBlank() }

    fun copy(label: String, value: String) {
        clipboard.setText(AnnotatedString(value))
        Toast.makeText(context, "$label copiado", Toast.LENGTH_SHORT).show()
    }

    EbtTablero(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(bottom = 32.dp),
        espacio = EbtDimens.Gap,
    ) {
        item(key = "header", ancho = true) {
            EbtSectionHeader(
                "Dominios de ${event.organization.name}",
                "Las direcciones web de este cliente",
                Modifier.padding(horizontal = EbtDimens.Gutter),
            )
        }

        if (rows.isEmpty()) {
            item(key = "vacio", ancho = true) {
                ConsoleNote(
                    "Este cliente todavía no tiene direcciones web.",
                    Modifier.padding(horizontal = EbtDimens.Gutter),
                )
            }
        }

        item(key = "direcciones", ancho = true) {
            EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter), padding = 0.dp) {
                rows.forEachIndexed { i, row ->
                    if (i > 0) EbtDivider(Modifier.padding(start = 72.dp))
                    EbtRow(
                        title = row.label,
                        subtitle = row.value.removePrefix("https://"),
                        meta = row.hint,
                        art = row.art,
                        trailing = {
                            IconButton(onClick = { copy(row.label, row.value) }) {
                                Icon(Icons.Outlined.ContentCopy, contentDescription = "Copiar ${row.label}", tint = EbtColors.Muted)
                            }
                        },
                        onClick = onOpenPublicPage?.takeIf { row.value == hosts.publicUrl },
                    )
                }
            }
        }

        item(key = "nota") {
            ConsoleNote(
                "Para conectar un dominio propio o cambiar estas direcciones, entra al panel web.",
                Modifier.padding(horizontal = EbtDimens.Gutter),
            )
        }
    }
}
