package mx.experiencebt.mobile.ui.event

import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/**
 * Los cinco hosts del cliente mas la URL publica del evento.
 *
 * Todo sale del bootstrap (`EventCard.hosts`): son los dominios que Traefik ya
 * enruta. El alta de dominios y el DNS no estan en la API movil, asi que aqui
 * solo se consultan y se copian.
 */

private data class HostRow(val label: String, val value: String, val hint: String)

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
        HostRow("Página pública del evento", hosts.publicUrl, "Lo que ve quien compra"),
        HostRow("Tienda", hosts.storefront, "Catálogo y compra en línea"),
        HostRow("Taquilla", hosts.boxoffice, "Punto de venta presencial"),
        HostRow("Gestión", hosts.manager, "Consola del organizador"),
        HostRow("Administración", hosts.admin, "Consola interna"),
        HostRow("Control de acceso", hosts.access, "Escaneo en puerta"),
    ).filter { it.value.isNotBlank() }

    fun copy(label: String, value: String) {
        clipboard.setText(AnnotatedString(value))
        Toast.makeText(context, "$label copiado", Toast.LENGTH_SHORT).show()
    }

    LazyColumn(
        modifier = Modifier.padding(padding),
        contentPadding = PaddingValues(bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap),
    ) {
        item(key = "header") {
            EbtSectionHeader(
                "Dominios de ${event.organization.name}",
                "Los hosts que ya resuelven para este cliente",
                Modifier.padding(horizontal = EbtDimens.Gutter),
            )
        }

        if (rows.isEmpty()) {
            item(key = "vacio") {
                ConsoleNote(
                    "El perfil no trae hosts para esta organización. Vuelve a entrar para refrescarlo.",
                    Modifier.padding(horizontal = EbtDimens.Gutter),
                )
            }
        }

        rows.forEach { row ->
            item(key = row.label) {
                EbtCard(Modifier.padding(horizontal = EbtDimens.Gutter)) {
                    Column(Modifier.fillMaxWidth()) {
                        Text(
                            row.label,
                            style = MaterialTheme.typography.titleSmall,
                            color = EbtColors.Paper,
                        )
                        Text(
                            row.hint,
                            style = MaterialTheme.typography.bodySmall,
                            color = EbtColors.Faint,
                        )
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        Text(
                            row.value,
                            style = MaterialTheme.typography.bodyMedium,
                            color = EbtColors.Silver,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(EbtDimens.GapSmall))
                        Row(horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                            EbtSecondaryButton(
                                "Copiar",
                                { copy(row.label, row.value) },
                                Modifier.weight(1f),
                            )
                            if (onOpenPublicPage != null && row.value == hosts.publicUrl) {
                                EbtSecondaryButton("Ver página", onOpenPublicPage, Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        item(key = "nota") {
            ConsoleNote(
                "Conectar un dominio propio, cambiar el subdominio o tocar el DNS se hace desde la consola web: la API móvil solo expone estos hosts para consultarlos.",
                Modifier.padding(horizontal = EbtDimens.Gutter),
            )
        }
    }
}
