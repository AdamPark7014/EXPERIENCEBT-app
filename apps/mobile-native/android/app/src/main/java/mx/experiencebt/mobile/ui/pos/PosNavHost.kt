package mx.experiencebt.mobile.ui.pos

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.PointOfSale
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.core.session.AuthRepository
import mx.experiencebt.mobile.ui.components.EbtBottomBar
import mx.experiencebt.mobile.ui.components.EbtError
import mx.experiencebt.mobile.ui.components.EbtForbidden
import mx.experiencebt.mobile.ui.components.EbtLoading
import mx.experiencebt.mobile.ui.components.EbtModuleScaffold
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtTab
import mx.experiencebt.mobile.ui.components.EbtTextButton
import mx.experiencebt.mobile.ui.theme.EbtColors

/** Las cuatro pestanas de la taquilla. */
private object PosTabs {
    const val Sell = "venta"
    const val Tickets = "boletos"
    const val Cash = "caja"
    const val More = "mas"
}

/**
 * Taquilla.
 *
 * No usa NavHost: el taquillero no navega, opera. Las cuatro pestanas son
 * estados de una misma pantalla y comparten el `PosShiftViewModel`, porque el
 * turno abierto —cajero, fondo, ventas, cola sin sincronizar— tiene que ser el
 * mismo objeto en las cuatro. Con rutas anidadas cada pestana montaria su propio
 * ViewModel y el corte de caja saldria de un estado distinto al de la venta.
 *
 * Antes de vender hay dos puertas obligatorias y en este orden: dar de alta la
 * terminal (una vez por aparato) y abrir turno con fondo de caja. La API rechaza
 * un `checkout` sin `sessionId`, asi que saltarselas solo produciria errores.
 */
@Composable
fun PosNavHost(eventId: String, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()

    val shift: PosShiftViewModel = viewModel()
    val state by shift.state.collectAsState()

    LaunchedEffect(eventId, boot) { shift.bind(eventId, boot) }

    var tab by rememberSaveable { mutableStateOf(PosTabs.Sell) }
    // Mientras se cobra, la barra de abajo se quita: el cobro completo cabe en una pantalla.
    var cobrando by remember { mutableStateOf(false) }
    var confirmLogout by rememberSaveable { mutableStateOf(false) }

    val tabs = remember {
        listOf(
            EbtTab(PosTabs.Sell, "Venta", Icons.Outlined.PointOfSale, R.drawable.mod_taquilla),
            EbtTab(PosTabs.Tickets, "Boletos", Icons.Outlined.ConfirmationNumber, R.drawable.mod_boletos),
            EbtTab(PosTabs.Cash, "Caja", Icons.Outlined.Payments, R.drawable.mod_cortes),
            EbtTab(PosTabs.More, "Ajustes", Icons.Outlined.Settings, R.drawable.mod_ajustes),
        )
    }

    val title = when {
        !state.hasTerminal -> "Alta de terminal"
        !state.hasShift -> "Abrir turno"
        else -> tabs.first { it.route == tab }.label
    }

    EbtModuleScaffold(
        title = title,
        context = state.eventTitle.ifBlank { "Taquilla" },
        // Estando en una pestana distinta de Venta, "atras" vuelve a Venta antes
        // de salir: el gesto de retroceso no debe tirar al cajero fuera del turno.
        onBack = { if (state.ready && tab != PosTabs.Sell) tab = PosTabs.Sell else onExit() },
        actions = {
            // Con turno abierto la salida esta en «Ajustes»; repetirla aqui solo da toques por error.
            if (!state.ready) IconButton(onClick = { confirmLogout = true }) {
                Icon(Icons.Outlined.Logout, contentDescription = "Cerrar sesión", tint = EbtColors.Muted)
            }
        },
        topExtra = {
            // La barra de turno solo tiene sentido con turno abierto; antes no hay
            // nada que sincronizar ni caja que reportar.
            if (state.ready) PosShiftBar(state = state, onRetrySync = shift::retrySync)
        },
        pestanas = {
            if (state.ready && !cobrando) {
                EbtBottomBar(tabs = tabs, isSelected = { it == tab }, onSelect = { tab = it })
            }
        },
    ) { padding ->
        val inner = Modifier.padding(padding)
        when {
            state.loading -> EbtScreen(inner) { EbtLoading("Preparando la taquilla…") }

            state.forbidden -> EbtScreen(inner) {
                EbtForbidden("la taquilla de este evento")
            }

            state.loadError != null -> EbtScreen(inner) {
                EbtError(state.loadError!!, onRetry = { shift.bind(eventId, boot) })
            }

            !state.hasTerminal -> EbtScreen(inner) {
                PosTerminalSetupScreen(
                    state = state,
                    onSubmit = { name, location -> shift.createTerminal(name, location) },
                )
            }

            !state.hasShift -> EbtScreen(inner) {
                PosOpenShiftScreen(
                    state = state,
                    onOpen = shift::openShift,
                    onChangeTerminal = shift::forgetTerminal,
                    onDismissReport = shift::dismissZReport,
                )
            }

            else -> EbtScreen(inner) {
                when (tab) {
                    PosTabs.Sell -> PosSellScreen(shift, onCobrando = { cobrando = it })
                    PosTabs.Tickets -> PosTicketsScreen(shift)
                    PosTabs.Cash -> PosCashScreen(shift)
                    else -> PosMoreScreen(shift = shift, onExit = onExit, onLogout = onLogout)
                }
            }
        }
    }

    // Un error de accion (cobro rechazado, PIN incorrecto, corte fallido) no puede
    // pasar desapercibido en una caja: se muestra hasta que el cajero lo cierra.
    val actionError = state.actionError
    if (actionError != null) {
        AlertDialog(
            onDismissRequest = shift::dismissActionError,
            title = { androidx.compose.material3.Text("No se pudo completar") },
            text = { androidx.compose.material3.Text(actionError) },
            confirmButton = { EbtTextButton("Entendido", onClick = shift::dismissActionError) },
            containerColor = EbtColors.Surface,
            titleContentColor = EbtColors.Paper,
            textContentColor = EbtColors.Muted,
        )
    }

    if (confirmLogout) {
        val openShift = state.hasShift
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { androidx.compose.material3.Text("¿Cerrar sesión?") },
            text = {
                androidx.compose.material3.Text(
                    if (openShift) {
                        "Tienes un turno abierto. Se queda abierto y lo retomas al volver a entrar, " +
                            "pero el corte sigue pendiente."
                    } else {
                        "Se cerrará tu sesión en este dispositivo. La terminal dada de alta se conserva."
                    },
                )
            },
            confirmButton = {
                EbtTextButton("Cerrar sesión", onClick = {
                    confirmLogout = false
                    onLogout()
                })
            },
            dismissButton = { EbtTextButton("Cancelar", onClick = { confirmLogout = false }) },
            containerColor = EbtColors.Surface,
            titleContentColor = EbtColors.Paper,
            textContentColor = EbtColors.Muted,
        )
    }
}
