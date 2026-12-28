package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import mx.experiencebt.mobile.ui.components.EbtEmpty
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtRow
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.columna
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.AccionAuditada
import mx.experiencebt.mobile.ui.util.AccionesAuditadas
import mx.experiencebt.mobile.ui.util.TemaAuditoria
import mx.experiencebt.mobile.ui.util.diaRelativo
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatTime
import mx.experiencebt.mobile.ui.util.parseInstant

/*
 * Quien hizo que, por dia, con las mismas palabras que el panel. Igual en la consola y dentro de un evento.
 * Espejo de `ListaAuditoria.swift`.
 */

private val OtroCambio = AccionAuditada("Otro cambio", TemaAuditoria.Eventos)

internal fun accionDe(action: String): AccionAuditada = AccionesAuditadas[action.uppercase()] ?: OtroCambio

internal enum class FiltroAuditoria(val nombre: String, private val tema: TemaAuditoria?) {
    Todo("Todo", null), Revisar("Por revisar", null), Dinero("Ventas y dinero", TemaAuditoria.Dinero), Eventos("Eventos", TemaAuditoria.Eventos),
    Puerta("Puerta y boletos", TemaAuditoria.Puerta), Cuentas("Cuentas", TemaAuditoria.Cuentas);

    fun deja(a: AccionAuditada): Boolean = when (this) { Todo -> true; Revisar -> a.revisar; else -> a.tema == tema }
}

/** Lo mismo, hecho seguido por la misma persona, es un renglon. */
internal class Movimiento(val primera: AuditEntry, val accion: AccionAuditada, var veces: Int = 1)

internal class DiaAuditado(val titulo: String, val movimientos: MutableList<Movimiento> = mutableListOf())

internal fun auditoriaPorDia(filas: List<AuditEntry>, filtro: FiltroAuditoria): List<DiaAuditado> {
    val dias = mutableListOf<DiaAuditado>()
    filas.forEach { fila ->
        val accion = accionDe(fila.action)
        if (accion.tema == TemaAuditoria.Sistema || !filtro.deja(accion)) return@forEach
        val titulo = parseInstant(fila.createdAt)?.let { diaRelativo(it) } ?: "Sin fecha"
        if (dias.lastOrNull()?.titulo != titulo) dias += DiaAuditado(titulo)
        val previo = dias.last().movimientos.lastOrNull()
        if (previo != null && previo.accion.texto == accion.texto && previo.primera.userName == fila.userName) previo.veces++
        else dias.last().movimientos += Movimiento(fila, accion)
    }
    return dias
}

@Composable
internal fun ListaAuditoria(
    filas: List<AuditEntry>,
    hayMas: Boolean,
    modifier: Modifier = Modifier,
    cargando: Boolean = false,
    error: String? = null,
    vacio: String = "Aquí verás quién hizo cada cambio y cuándo.",
    onMas: () -> Unit,
    cabecera: (@Composable () -> Unit)? = null,
) {
    var filtro by rememberSaveable { mutableStateOf(FiltroAuditoria.Todo) }
    val cuentas = remember(filas) {
        val acciones = filas.map { accionDe(it.action) }.filter { it.tema != TemaAuditoria.Sistema }
        FiltroAuditoria.entries.associateWith { f -> acciones.count(f::deja) }
    }
    val dias = remember(filas, filtro) { auditoriaPorDia(filas, filtro) }

    LazyColumn(modifier.columna(), contentPadding = PaddingValues(top = EbtDimens.GapSmall, bottom = 32.dp)) {
        if (cabecera != null) item(key = "cabecera") { cabecera() }
        if (filas.isNotEmpty()) item(key = "filtros") {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = EbtDimens.Gutter),
                horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall),
            ) {
                FiltroAuditoria.entries.filter { it == filtro || it == FiltroAuditoria.Todo || (cuentas[it] ?: 0) > 0 }.forEach { f ->
                    EbtFilterChip("${f.nombre} ${formatInt(cuentas[f])}", f == filtro, { filtro = f })
                }
            }
        }
        if (dias.isEmpty()) item(key = "nada") {
            EbtEmpty("Sin acciones", if (filtro == FiltroAuditoria.Todo) vacio else "No hay acciones así entre las que se ven.")
        }
        dias.forEach { dia ->
            item(key = "dia-${dia.movimientos.first().primera.id}") {
                Text(
                    dia.titulo,
                    style = MaterialTheme.typography.headlineSmall.copy(fontSize = 19.sp),
                    color = EbtColors.Paper,
                    modifier = Modifier.fillMaxWidth().padding(start = EbtDimens.Gutter, end = EbtDimens.Gutter, top = 18.dp, bottom = 2.dp).semantics { heading() },
                )
            }
            items(dia.movimientos, key = { it.primera.id }) { m ->
                val quien = m.primera.userName?.ifBlank { null }
                EbtRow(
                    title = m.accion.texto,
                    subtitle = listOfNotNull(quien ?: "Automático", if (m.veces > 1) "${m.veces} veces" else null).joinToString(" · "),
                    avatar = quien ?: "ExperienceBT",
                    trailing = { formatTime(m.primera.createdAt)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted) } },
                )
            }
        }
        if (error != null) item(key = "error") {
            Text(error, style = MaterialTheme.typography.bodySmall, color = EbtColors.Danger, modifier = Modifier.padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.GapSmall))
        }
        if (hayMas) item(key = "mas") {
            EbtSecondaryButton(
                if (cargando) "Cargando…" else "Cargar más", onMas,
                Modifier.fillMaxWidth().padding(horizontal = EbtDimens.Gutter, vertical = EbtDimens.Gap),
                enabled = !cargando,
            )
        }
    }
}
