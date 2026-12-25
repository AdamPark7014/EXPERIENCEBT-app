package mx.experiencebt.mobile.ui.event

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.core.net.isForbidden
import mx.experiencebt.mobile.core.net.isOffline
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.offline.NetworkMonitor
import mx.experiencebt.mobile.core.offline.OfflineQueue
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtKpi
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtOffline
import mx.experiencebt.mobile.ui.components.EbtSyncBar
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.theme.fg
import androidx.compose.foundation.layout.BoxWithConstraints

/*
 * Piezas compartidas por los modulos de la consola de evento. Ninguna pantalla
 * de este paquete declara colores ni repite el arbol de estados: todas pasan
 * por `ConsoleStateHost`, asi que cargando / vacio / error / 403 / sin conexion
 * se ven igual en los quince modulos.
 */

// --------------------------------------------------------------- estado

/**
 * Estado de una carga. Se separa 403 y "sin red" del resto porque cada uno
 * tiene su pantalla: pedir permiso no es lo mismo que reintentar.
 */
data class LoadState(
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val error: String? = null,
    val forbidden: Boolean = false,
    val offline: Boolean = false,
) {
    companion object {
        val Idle = LoadState(loading = false)
    }
}

fun Throwable.toLoadState(): LoadState = when {
    isForbidden() -> LoadState(loading = false, forbidden = true)
    isOffline() -> LoadState(loading = false, offline = true)
    else -> LoadState(loading = false, error = toUserMessage())
}

/**
 * Decide que se pinta. `hasContent` manda: con datos en pantalla, un fallo al
 * refrescar no borra lo que el operador ya esta leyendo.
 */
@Composable
fun ConsoleStateHost(
    state: LoadState,
    hasContent: Boolean,
    what: String,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val pending by OfflineQueue.pendingCount.collectAsState()
    when {
        state.forbidden -> EbtForbidden(what, modifier)
        state.loading && !hasContent -> EbtLoading(modifier = modifier)
        state.offline && !hasContent -> EbtOffline(pending, onRetry, modifier)
        state.error != null && !hasContent -> EbtError(state.error, onRetry, modifier)
        else -> content()
    }
}

/** Barra fina de red. No pinta nada mientras haya conexion y cola vacia. */
@Composable
fun ConsoleSyncBar() {
    val online by NetworkMonitor.isOnline.collectAsState()
    val pending by OfflineQueue.pendingCount.collectAsState()
    when {
        !online && pending > 0 -> EbtSyncBar("Sin conexión · $pending operaciones en espera", EbtTone.Warning)
        !online -> EbtSyncBar("Sin conexión · verás los últimos datos cargados", EbtTone.Warning)
        pending > 0 -> EbtSyncBar("$pending operaciones pendientes de enviar", EbtTone.Info)
        else -> Unit
    }
}

/** Chrome comun de un modulo: titulo del modulo, contexto = nombre del evento. */
@Composable
fun ConsolePage(
    title: String,
    context: String,
    onBack: () -> Unit,
    onHome: (() -> Unit)? = null,
    content: @Composable (PaddingValues) -> Unit,
) {
    EbtModuleScaffold(
        title = title,
        context = context,
        showBack = true,
        onBack = onBack,
        onHome = onHome,
        topExtra = { ConsoleSyncBar() },
        content = content,
    )
}

// --------------------------------------------------------------- datos

data class Kpi(
    val label: String,
    val value: String,
    val hint: String? = null,
    val tone: EbtTone = EbtTone.Neutral,
)

@Composable
fun KpiGrid(items: List<Kpi>, modifier: Modifier = Modifier) {
    if (items.isEmpty()) return
    BoxWithConstraints(modifier.fillMaxWidth()) {
        // Tantas por renglon como quepan sin apretar la cifra.
        val columnas = when {
            maxWidth < 560.dp -> 2
            items.size == 3 || items.size in 5..6 -> 3
            else -> minOf(4, items.size.coerceAtLeast(2))
        }
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
            items.chunked(columnas).forEach { renglon ->
                // Todas del mismo alto, y el ultimo renglon llena el ancho salvo que quede una sola.
                Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
                    renglon.forEach { k -> EbtKpi(k.label, k.value, Modifier.weight(1f).fillMaxHeight(), k.hint, k.tone) }
                    if (renglon.size == 1) repeat(columnas - 1) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** Par etiqueta / valor para fichas de solo lectura. */
@Composable
fun DataRow(label: String, value: String, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.Top) {
        Text(
            label,
            style = MaterialTheme.typography.bodySmall,
            color = EbtColors.Muted,
            modifier = Modifier.weight(1f),
        )
        Spacer(Modifier.width(EbtDimens.GapSmall))
        Text(
            value,
            style = MaterialTheme.typography.bodyMedium,
            color = EbtColors.Paper,
            textAlign = TextAlign.End,
            modifier = Modifier.weight(1.3f),
        )
    }
}

/** Aviso informativo. Se usa para decir lo que la API NO hace, sin botones muertos. */
@Composable
fun ConsoleNote(text: String, modifier: Modifier = Modifier, tone: EbtTone = EbtTone.Neutral) {
    EbtCard(modifier, padding = 14.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.Top) {
            Icon(
                Icons.Outlined.Info,
                contentDescription = null,
                tint = if (tone == EbtTone.Neutral) EbtColors.Faint else tone.fg(),
                modifier = Modifier.size(18.dp),
            )
            Text(text, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
        }
    }
}

@Composable
fun ConsoleSpacer(height: androidx.compose.ui.unit.Dp = EbtDimens.Gap) = Spacer(Modifier.height(height))

/** Nombres de canal de venta tal como los devuelve la API (`SalesChannel`). */
fun channelLabel(raw: String?): String {
    val key = raw?.trim().orEmpty()
    return when (key.uppercase()) {
        "" -> "Sin canal"
        "WEB" -> "Web"
        "TAQUILLA" -> "Taquilla"
        "API" -> "API de socios"
        "ADMIN" -> "Administración"
        "PHONE" -> "Teléfono"
        else -> key.lowercase().replace('_', ' ').replaceFirstChar { it.uppercase() }
    }
}

// --------------------------------------------------------------- dialogos

/**
 * Dialogo de formulario / confirmacion. Bloquea el boton mientras la mutacion
 * viaja para que un doble toque no mande dos peticiones.
 */
@Composable
fun ConsoleDialog(
    title: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    confirmEnabled: Boolean = true,
    working: Boolean = false,
    content: @Composable () -> Unit,
) {
    AlertDialog(
        onDismissRequest = { if (!working) onDismiss() },
        title = { Text(title, color = EbtColors.Paper) },
        text = { Column { content() } },
        confirmButton = {
            TextButton(onClick = onConfirm, enabled = confirmEnabled && !working) {
                Text(
                    if (working) "Enviando…" else confirmLabel,
                    color = if (confirmEnabled && !working) EbtColors.Silver else EbtColors.Faint,
                )
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !working) {
                Text("Cancelar", color = EbtColors.Muted)
            }
        },
        containerColor = EbtColors.Surface,
        titleContentColor = EbtColors.Paper,
        textContentColor = EbtColors.Muted,
    )
}
