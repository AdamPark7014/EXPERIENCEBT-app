package mx.experiencebt.mobile.ui.pos

import androidx.activity.compose.BackHandler
import mx.experiencebt.mobile.ui.components.EbtIconos
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.event.EventHiloScreen
import mx.experiencebt.mobile.ui.event.EventMensajesScreen
import mx.experiencebt.mobile.ui.event.mensajesSinLeer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Logout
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

/** Las pestanas de la taquilla. */
private object PosTabs {
    const val Inicio = "inicio"
    const val Mensajes = "mensajes"
    const val Sell = "venta"
    const val Tickets = "boletos"
    const val Cash = "caja"
    const val More = "mas"
}

/**
 * Taquilla.
 *
 * No usa NavHost: el taquillero no navega, opera. Las pestanas son
 * estados de una misma pantalla y comparten el `PosShiftViewModel`, porque el
 * turno abierto —cajero, fondo, ventas, cola sin sincronizar— tiene que ser el
 * mismo objeto en todas. Con rutas anidadas cada pestana montaria su propio
 * ViewModel y el corte de caja saldria de un estado distinto al de la venta.
 *
 * Antes de vender hay dos puertas obligatorias y en este orden: dar de alta la
 * terminal (una vez por aparato) y abrir turno con fondo de caja. La API rechaza
 * un `checkout` sin `sessionId`, asi que saltarselas solo produciria errores.
 */
@Composable
fun PosNavHost(eventId: String, directo: Boolean, onExit: () -> Unit, onLogout: () -> Unit) {
    val context = LocalContext.current
    val auth = remember(context) { AuthRepository.get(context) }
    val boot by auth.bootstrap.collectAsState()

    val shift: PosShiftViewModel = viewModel()
    val state by shift.state.collectAsState()

    LaunchedEffect(eventId, boot) { shift.bind(eventId, boot) }

    val grande = LocalAncho.current.grande
    // En tableta el menu lateral ya da todo a la mano: se entra a vender.
    val base = if (grande) PosTabs.Sell else PosTabs.Inicio
    var elegida by rememberSaveable { mutableStateOf(if (directo) PosTabs.Sell else PosTabs.Inicio) }
    val tab = if (grande && elegida == PosTabs.Inicio) PosTabs.Sell else elegida
    var hilo by rememberSaveable { mutableStateOf<String?>(null) }
    val evento = boot?.events?.firstOrNull { it.id == eventId }
    val boletos: PosTicketsViewModel = viewModel()
    // Mientras el cobro va en camino no se sale ni se cambia de pestana.
    var cobrando by remember { mutableStateOf(false) }
    var confirmLogout by rememberSaveable { mutableStateOf(false) }

    val tabs = remember(grande) {
        listOfNotNull(
            if (grande) null else EbtTab(PosTabs.Inicio, "Inicio", EbtIconos.Inicio),
            EbtTab(PosTabs.Sell, "Vender", EbtIconos.Taquilla),
            EbtTab(PosTabs.Tickets, "Boletos", EbtIconos.Boletos),
            EbtTab(PosTabs.Cash, "Caja", EbtIconos.Caja),
            EbtTab(PosTabs.More, "Ajustes", EbtIconos.Ajustes),
        )
    }

    val title = when {
        !state.hasTerminal -> "Alta de terminal"
        !state.hasShift -> "Abrir turno"
        else -> tabs.firstOrNull { it.route == tab }?.label ?: "Mensajes"
    }

    // Quien entro directo a vender sale desde ahi; de lo demas se vuelve al inicio.
    val enBase = tab == base || (directo && tab == PosTabs.Sell)
    val sobreFoto = state.ready && !grande && tab == PosTabs.Inicio && !state.loading && !state.forbidden && state.loadError == null
    val sinLeer = if (state.ready) mensajesSinLeer(eventId) else 0
    BackHandler(enabled = cobrando || (state.ready && !enBase)) { if (!cobrando) elegida = base }

    val abierto = hilo
    if (abierto != null && state.ready) {
        BackHandler { hilo = null }
        EventHiloScreen(eventId, abierto) { hilo = null }
        return
    }

    EbtModuleScaffold(
        title = title,
        sinEncabezado = sobreFoto,
        // Una pestana no lleva flecha: para eso esta la barra.
        showBack = grande || !state.ready || (directo && tab == PosTabs.Sell),
        context = state.eventTitle.ifBlank { "Taquilla" },
        // "Atras" vuelve al inicio antes de salir: el gesto de retroceso no debe tirar al cajero fuera del turno.
        onBack = { if (cobrando) Unit else if (state.ready && !enBase) elegida = base else onExit() },
        actions = {
            // Con turno abierto la salida esta en «Ajustes»; repetirla aqui solo da toques por error.
            if (state.ready) PosVendido(state) else IconButton(onClick = { confirmLogout = true }) {
                Icon(Icons.Outlined.Logout, contentDescription = "Cerrar sesión", tint = EbtColors.Muted)
            }
        },
        topExtra = {
            if (state.ready) PosShiftBar(state = state, onRetrySync = shift::retrySync)
        },
        pestanas = {
            if (state.ready) {
                EbtBottomBar(tabs = tabs, isSelected = { it == tab }, onSelect = { if (!cobrando) elegida = it })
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

            sobreFoto -> PosInicioScreen(
                shift = shift, evento = evento, sinLeer = sinLeer,
                onVender = { elegida = PosTabs.Sell },
                onCaja = { elegida = PosTabs.Cash },
                onBoletos = { elegida = PosTabs.Tickets },
                onBuscar = { boletos.setQuery(it); boletos.search(state.organizationId); elegida = PosTabs.Tickets },
                onAjustes = { elegida = PosTabs.More },
                onMensajes = { elegida = PosTabs.Mensajes },
                onSalir = onExit,
                padding = padding,
            )

            else -> EbtScreen(inner) {
                when (tab) {
                    PosTabs.Mensajes -> EventMensajesScreen(eventId, PaddingValues(0.dp)) { hilo = it }
                    PosTabs.Sell -> PosSellScreen(shift, onCobrando = { cobrando = it })
                    PosTabs.Tickets -> PosTicketsScreen(shift, onImpresora = { elegida = PosTabs.More })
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
