package mx.experiencebt.boletos.ui

import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.distinctUntilChanged
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.home.Globo
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.components.BarraInferior
import mx.experiencebt.boletos.ui.components.VeloBarra
import mx.experiencebt.boletos.ui.components.PestanaBarra
import mx.experiencebt.boletos.ui.evento.PantallaEvento
import mx.experiencebt.boletos.ui.fila.PantallaFila
import mx.experiencebt.boletos.ui.home.PantallaCartelera
import mx.experiencebt.boletos.ui.home.PantallaInicio
import mx.experiencebt.boletos.ui.info.PantallaInfo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.tickets.PantallaBoletos
import mx.experiencebt.boletos.ui.wallet.PantallaBoleto
import mx.experiencebt.boletos.ui.wallet.PantallaCartera
import mx.experiencebt.boletos.ui.wallet.PantallaDetalle
import mx.experiencebt.boletos.ui.wallet.PantallaRecuperar
import mx.experiencebt.boletos.ui.asistente.PantallaAsistente
import mx.experiencebt.boletos.ui.cuenta.PantallaCuenta

/** Pestañas de la barra inferior: monocromas (ya no un color por sección). */
enum class Pestana(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector) {
    Inicio("Inicio", Icons.Outlined.Explore, Icons.Filled.Explore),
    Boletos("Comprar", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber),
    Cartera("Mis boletos", Icons.Outlined.QrCode2, Icons.Filled.QrCode2),
    Info("Info", Icons.Outlined.Map, Icons.Filled.Map),
}

@Composable
fun AppBoletos(
    modelo: AppModelo,
    abrirOrden: String?,
    abrirPestana: Pestana? = null,
    pantallaDemo: String? = null,
    /** Enlace `https://{host}/events/{slug}` (App Links): host y slug del evento por abrir. */
    abrirEventoEnlace: Pair<String, String>? = null,
    /** Regreso de Google: la cuenta queda a la vista con el resultado. */
    abrirCuenta: Boolean = false,
    alAbrirOrden: () -> Unit,
) {
    val p = LocalPaleta.current
    val config by modelo.config.collectAsStateWithLifecycle()
    // Cliente con varios eventos (ronda 9 §1.3): Inicio es la cartelera y «Comprar» sale de la barra (se compra
    // desde el detalle). Con un evento, todo queda como en la ronda 8.
    val modoCartelera = config.esCartelera
    val pestanas = if (modoCartelera) Pestana.entries.filter { it != Pestana.Boletos } else Pestana.entries
    var pestana by rememberSaveable { mutableStateOf(Pestana.Inicio) }
    // Un evento de la cartelera o de un enlace, como pantalla completa: ahí mismo se eligen los boletos.
    var eventoAbierto by rememberSaveable { mutableStateOf(false) }
    // Ir a comprar: en modo cartelera (o con otro evento abierto) es el evento; si no, la pestaña.
    val irAComprar: () -> Unit = {
        if (modoCartelera || eventoAbierto) eventoAbierto = true else pestana = Pestana.Boletos
    }
    var boletoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Pantallas completas sobre las pestañas (ronda 8): detalle de la compra y recuperar boletos.
    var detalleAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    var recuperarAbierto by rememberSaveable { mutableStateOf(false) }
    // «Pregúntale a {evento}» (ola 3).
    var asistenteAbierto by rememberSaveable { mutableStateOf(false) }
    // Cuenta entre teléfonos (ola 3 §3.1).
    var cuentaAbierta by rememberSaveable { mutableStateOf(false) }
    // Solo si hay fila o no: su avance lo lee la pantalla de la fila, no toda la app.
    val enFila by remember(modelo) { modelo.fila.map { it !is PasoFila.Fuera }.distinctUntilChanged() }.collectAsStateWithLifecycle(modelo.fila.value !is PasoFila.Fuera)
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val aviso by modelo.aviso.collectAsStateWithLifecycle()
    val avisos = remember { SnackbarHostState() }
    // Punto rosa solo con un boleto pagado que el comprador aún no ha visto; nada de insignia numérica.
    val hayNuevo = ordenes.any { it.pagada && !it.vista }
    // Globo de «Mis boletos»: boletos sin abrir y boletos que otra persona envió y esperan respuesta.
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val pendientes = ordenes.count { it.pagada && !it.vista } + buzon.recibidas.count { it.pendiente(System.currentTimeMillis()) }

    LaunchedEffect(abrirPestana) {
        if (abrirPestana != null) {
            if (abrirPestana == Pestana.Boletos && modoCartelera) {
                // El aviso de apertura es del evento principal: se abre su compra.
                modelo.volverAPrincipal()
                eventoAbierto = true
            } else {
                pestana = abrirPestana
            }
            // Un aviso de apertura puede llegar con un boleto o el detalle abiertos: Comprar queda a la vista.
            boletoAbierto = null
            detalleAbierto = null
            recuperarAbierto = false
            // Se consume: un segundo aviso con la misma pestaña vuelve a abrirla.
            alAbrirOrden()
        }
    }
    // Capturas del capataz (DEMO): `-e pantalla <nombre>` abre la pantalla nueva que se va a fotografiar.
    LaunchedEffect(pantallaDemo) {
        when (pantallaDemo) {
            "detalle-compra" -> {
                pestana = Pestana.Cartera
                detalleAbierto = Demo.ORDEN
            }
            "recuperar" -> {
                pestana = Pestana.Cartera
                recuperarAbierto = true
            }
            "comprar-desglose", "fila-espera", "fila-turno" -> pestana = Pestana.Boletos
            "aviso-activo" -> pestana = Pestana.Inicio
            "cartera-sesion" -> pestana = Pestana.Cartera
            "asistente" -> {
                pestana = Pestana.Info
                asistenteAbierto = true
            }
            "cuenta", "cuenta-correo", "cuenta-sesion" -> {
                pestana = Pestana.Cartera
                cuentaAbierta = true
            }
            // Ronda 9 (clientes de muestra, `-e cliente cartelera|marca`).
            "evento" -> eventoAbierto = true
            "comprar-varias", "datos-asistentes", "comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar" -> irAComprar()
        }
    }
    LaunchedEffect(abrirEventoEnlace) {
        val (host, slug) = abrirEventoEnlace ?: return@LaunchedEffect
        modelo.abrirEvento(host, slug)
        boletoAbierto = null
        detalleAbierto = null
        recuperarAbierto = false
        // El evento principal ya es Inicio. Con otro encima, Comprar no se queda abierta detrás.
        pestana = Pestana.Inicio
        eventoAbierto = modoCartelera || !modelo.activoEsPrincipal
        alAbrirOrden()
    }
    // Una pestaña escondida (Comprar en modo cartelera) nunca queda activa.
    LaunchedEffect(modoCartelera) {
        if (modoCartelera && pestana == Pestana.Boletos) pestana = Pestana.Inicio
    }
    LaunchedEffect(abrirCuenta) {
        if (abrirCuenta) {
            cuentaAbierta = true
            alAbrirOrden()
        }
    }
    LaunchedEffect(abrirOrden) {
        if (abrirOrden != null) {
            pestana = Pestana.Cartera
            boletoAbierto = abrirOrden
            alAbrirOrden()
        }
    }
    // Abrir «Mis boletos» apaga el punto.
    LaunchedEffect(pestana, hayNuevo) {
        if (pestana == Pestana.Cartera && hayNuevo) modelo.marcarVistas()
    }
    LaunchedEffect(aviso) {
        aviso?.let {
            avisos.showSnackbar(it)
            modelo.avisar(null)
        }
    }

    BackHandler(enabled = boletoAbierto != null) { boletoAbierto = null }
    BackHandler(enabled = boletoAbierto == null && pestana != Pestana.Inicio) { pestana = Pestana.Inicio }
    // Los registrados después mandan: la pantalla de más arriba se cierra primero.
    BackHandler(enabled = eventoAbierto) {
        eventoAbierto = false
        if (!modoCartelera) modelo.volverAPrincipal()
    }
    BackHandler(enabled = detalleAbierto != null) { detalleAbierto = null }
    BackHandler(enabled = asistenteAbierto) { asistenteAbierto = false }
    BackHandler(enabled = recuperarAbierto) { recuperarAbierto = false }
    BackHandler(enabled = cuentaAbierta) { cuentaAbierta = false }
    BackHandler(enabled = enFila) { modelo.salirFila() }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Scaffold(
            containerColor = p.fondo,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
                BarraInferior(
                    pestanas.map { t ->
                        PestanaBarra(t.titulo, t.icono, t.iconoActivo, t == pestana, if (t == Pestana.Cartera && t != pestana) pendientes else 0) { pestana = t }
                    },
                )
            },
        ) { relleno ->
            // El contenido se mete un poco debajo de la barra, donde se desvanece.
            val abajo = (relleno.calculateBottomPadding() - VeloBarra).coerceAtLeast(0.dp)
            Box(Modifier.fillMaxSize().padding(bottom = abajo).consumeWindowInsets(relleno)) {
                // En tableta el contenido va centrado con ancho de lectura, no estirado a toda la pantalla.
                AnimatedContent(
                    modifier = Modifier.align(Alignment.TopCenter).widthIn(max = 640.dp).fillMaxSize(),
                    targetState = pestana,
                    transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) },
                    label = "pestanas",
                ) { actual ->
                    when (actual) {
                        Pestana.Inicio -> if (modoCartelera) {
                            PantallaCartelera(
                                modelo,
                                abrirEvento = {
                                    modelo.abrirEvento(it.host, it.slug)
                                    eventoAbierto = true
                                },
                                abrirBoleto = {
                                    pestana = Pestana.Cartera
                                    boletoAbierto = it
                                },
                            )
                        } else PantallaInicio(
                            modelo,
                            irABoletos = { pestana = Pestana.Boletos },
                            irAInfo = { pestana = Pestana.Info },
                            abrirBoleto = {
                                pestana = Pestana.Cartera
                                boletoAbierto = it
                            },
                            irACartera = { pestana = Pestana.Cartera },
                            abrirCuenta = { cuentaAbierta = true },
                            abrirAsistente = { asistenteAbierto = true },
                            abrirRecuperar = { recuperarAbierto = true },
                        )
                        Pestana.Boletos -> PantallaBoletos(modelo, verBoleto = {
                            pestana = Pestana.Cartera
                            boletoAbierto = it
                        })
                        Pestana.Cartera -> PantallaCartera(
                            modelo,
                            abrir = { boletoAbierto = it },
                            irABoletos = {
                                if (modoCartelera) {
                                    pestana = Pestana.Inicio
                                } else {
                                    pestana = Pestana.Boletos
                                }
                            },
                            irAInfo = { pestana = Pestana.Info },
                            abrirDetalle = { detalleAbierto = it },
                            abrirRecuperar = { recuperarAbierto = true },
                            abrirCuenta = { cuentaAbierta = true },
                        )
                        Pestana.Info -> PantallaInfo(modelo, abrirAsistente = { asistenteAbierto = true }, abrirCuenta = { cuentaAbierta = true })
                    }
                }
            }
        }

        // Velo bajo la barra de estado: el contenido que sube no choca con los íconos del sistema.
        Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(p.fondo))

        // Un evento y su compra, encima de las pestañas (sin barra inferior).
        AnimatedVisibility(
            visible = eventoAbierto,
            enter = slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180)),
            exit = fadeOut(tween(140)),
        ) {
            Box(Modifier.fillMaxSize().background(p.fondo), contentAlignment = Alignment.TopCenter) {
                Box(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
                    PantallaEvento(
                        modelo,
                        cerrar = {
                            eventoAbierto = false
                            if (!modoCartelera) modelo.volverAPrincipal()
                        },
                        verBoleto = {
                            eventoAbierto = false
                            pestana = Pestana.Cartera
                            boletoAbierto = it
                        },
                        irAInfo = {
                            eventoAbierto = false
                            pestana = Pestana.Info
                        },
                    )
                }
            }
        }
        // El estado animado es solo el id: la orden se lee en vivo, así refrescar los pases no reinicia la pantalla.
        AnimatedContent(
            targetState = boletoAbierto?.takeIf { id -> ordenes.any { it.publicId == id } },
            transitionSpec = {
                (slideInVertically(tween(240)) { it / 6 } + fadeIn(tween(200))) togetherWith
                    (slideOutVertically(tween(200)) { it / 6 } + fadeOut(tween(160)))
            },
            label = "boleto",
        ) { id ->
            val orden = id?.let { abierto -> ordenes.firstOrNull { it.publicId == abierto } }
            if (orden != null) {
                PantallaBoleto(
                    modelo, orden,
                    cerrar = { boletoAbierto = null },
                    quitar = {
                        modelo.cartera.quitar(orden.publicId)
                        boletoAbierto = null
                        modelo.avisar("Boleto quitado de este equipo")
                    },
                    detalles = { detalleAbierto = orden.publicId },
                    abrirCuenta = { cuentaAbierta = true },
                    comprarDeNuevo = {
                        boletoAbierto = null
                        // El evento de esa orden, si se sabe; si no, el principal.
                        val slug = orden.eventoSlug
                        if (slug != null) modelo.abrirEvento(orden.host, slug) else modelo.volverAPrincipal()
                        if (modoCartelera || !modelo.activoEsPrincipal) {
                            eventoAbierto = true
                        } else {
                            pestana = Pestana.Boletos
                        }
                    },
                    recuperar = { recuperarAbierto = true },
                )
            }
        }

        // Detalle de la compra: sobre el boleto o la cartera, con el tema de la app (no el negro de sala).
        AnimatedContent(
            targetState = detalleAbierto?.takeIf { id -> ordenes.any { it.publicId == id } },
            transitionSpec = { (slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180))) togetherWith fadeOut(tween(140)) },
            label = "detalle",
        ) { id ->
            val orden = id?.let { abierto -> ordenes.firstOrNull { it.publicId == abierto } }
            if (orden != null) {
                PantallaDetalle(
                    modelo, orden, cerrar = { detalleAbierto = null }, recuperar = { recuperarAbierto = true },
                    abrirQr = { detalleAbierto = null; boletoAbierto = orden.publicId },
                )
            }
        }

        AnimatedVisibility(
            visible = asistenteAbierto,
            enter = slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180)),
            exit = fadeOut(tween(140)),
        ) {
            PantallaAsistente(
                modelo,
                cerrar = { asistenteAbierto = false },
                abrirBoleto = { id ->
                    asistenteAbierto = false
                    pestana = Pestana.Cartera
                    boletoAbierto = id
                },
                comprar = {
                    asistenteAbierto = false
                    irAComprar()
                },
                recuperar = { recuperarAbierto = true },
            )
        }

        AnimatedVisibility(
            visible = recuperarAbierto,
            enter = slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180)),
            exit = fadeOut(tween(140)),
        ) {
            PantallaRecuperar(modelo, cerrar = { recuperarAbierto = false })
        }

        AnimatedVisibility(
            visible = cuentaAbierta,
            enter = slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180)),
            exit = fadeOut(tween(140)),
        ) {
            PantallaCuenta(
                modelo, cerrar = { cuentaAbierta = false },
                irACartera = {
                    cuentaAbierta = false
                    boletoAbierto = null
                    detalleAbierto = null
                    pestana = Pestana.Cartera
                },
            )
        }

        // Fila virtual: pantalla completa, sin barra inferior, encima de todo.
        AnimatedVisibility(visible = enFila, enter = fadeIn(tween(180)), exit = fadeOut(tween(140))) {
            PantallaFila(modelo, alUsarTurno = irAComprar)
        }

        // Mensajes (folio copiado, aviso activo…) por encima de las pantallas completas.
        SnackbarHost(avisos, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 84.dp))
    }
}
