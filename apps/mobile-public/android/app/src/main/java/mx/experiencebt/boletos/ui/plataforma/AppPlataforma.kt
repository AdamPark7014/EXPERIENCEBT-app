package mx.experiencebt.boletos.ui.plataforma

import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.distinctUntilChanged
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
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
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.PasoFila
import mx.experiencebt.boletos.ui.Pestana
import mx.experiencebt.boletos.ui.asistente.PantallaAsistente
import mx.experiencebt.boletos.ui.cuenta.PantallaCuenta
import mx.experiencebt.boletos.ui.evento.PantallaEvento
import mx.experiencebt.boletos.ui.fila.PantallaFila
import mx.experiencebt.boletos.ui.info.PantallaInfo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.TemaAcento
import mx.experiencebt.boletos.ui.wallet.PantallaBoleto
import mx.experiencebt.boletos.ui.wallet.PantallaCartera
import mx.experiencebt.boletos.ui.wallet.PantallaDetalle
import mx.experiencebt.boletos.ui.wallet.PantallaRecuperar
import androidx.compose.ui.unit.Dp
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.ui.components.VeloBarra

/**
 * La app ExperienceBT: los eventos de todos los clientes. El casco (Inicio, Buscar, Boletos, Guardados y Cuenta) lleva la marca
 * de ExperienceBT; el color de un cliente solo aparece dentro de su evento, en su compra y en su boleto.
 */
@Composable
fun AppPlataforma(
    modelo: AppModelo,
    abrirOrden: String?,
    abrirPestana: Pestana?,
    pantallaDemo: String?,
    abrirEventoEnlace: Pair<String, String>?,
    abrirCuenta: Boolean,
    abrirBuscar: Boolean,
    alAbrir: () -> Unit,
) {
    val p = LocalPaleta.current
    var lugar by rememberSaveable { mutableStateOf(Lugar.Inicio) }
    // Filtro con el que se abre Buscar (una categoría de Inicio o «Guardados»).
    var filtro by rememberSaveable { mutableStateOf<String?>(null) }
    // Del evento hacia arriba: detalle, su compra, su día y su asistente.
    var evento by rememberSaveable { mutableStateOf(false) }
    var dia by rememberSaveable { mutableStateOf(false) }
    var asistente by rememberSaveable { mutableStateOf(false) }
    var boleto by rememberSaveable { mutableStateOf<String?>(null) }
    var detalle by rememberSaveable { mutableStateOf<String?>(null) }
    var recuperar by rememberSaveable { mutableStateOf(false) }
    var entrar by rememberSaveable { mutableStateOf(false) }
    // Inicio lleva una foto hasta arriba, detrás de la hora.
    var fotoArriba by remember { mutableStateOf(false) }

    // Solo si hay fila o no: su avance lo lee la pantalla de la fila, no toda la app.
    val enFila by remember(modelo) { modelo.fila.map { it !is PasoFila.Fuera }.distinctUntilChanged() }.collectAsStateWithLifecycle(modelo.fila.value !is PasoFila.Fuera)
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val aviso by modelo.aviso.collectAsStateWithLifecycle()
    val avisos = remember { SnackbarHostState() }
    val hayNuevo = ordenes.any { it.pagada && !it.vista }
    val pendientes = ordenes.count { it.pagada && !it.vista } + buzon.recibidas.count { it.pendiente(System.currentTimeMillis()) }

    val limpiar = {
        evento = false; dia = false; asistente = false
        boleto = null; detalle = null; recuperar = false; entrar = false
    }
    val verEvento: (EventoResumen) -> Unit = { e ->
        modelo.abrirEvento(e.host, e.slug)
        evento = true
    }
    val verBoleto: (String) -> Unit = { id ->
        limpiar()
        lugar = Lugar.Boletos
        boleto = id
    }

    LaunchedEffect(abrirPestana) {
        val destino = when (abrirPestana) {
            null -> return@LaunchedEffect
            Pestana.Cartera -> Lugar.Boletos
            Pestana.Info -> Lugar.Cuenta
            else -> Lugar.Inicio
        }
        limpiar()
        lugar = destino
        alAbrir()
    }
    LaunchedEffect(abrirEventoEnlace) {
        val (host, slug) = abrirEventoEnlace ?: return@LaunchedEffect
        limpiar()
        modelo.abrirEvento(host, slug)
        evento = true
        alAbrir()
    }
    LaunchedEffect(abrirOrden) {
        if (abrirOrden != null) {
            verBoleto(abrirOrden)
            alAbrir()
        }
    }
    LaunchedEffect(abrirCuenta) {
        if (abrirCuenta) {
            limpiar()
            lugar = Lugar.Cuenta
            // Si Google no dejó entrar, la pantalla de entrar dice por qué.
            entrar = modelo.cuenta.value == null
            alAbrir()
        }
    }
    LaunchedEffect(abrirBuscar) {
        if (abrirBuscar) {
            limpiar()
            filtro = null
            lugar = Lugar.Buscar
            alAbrir()
        }
    }
    LaunchedEffect(sesion != null) {
        if (sesion != null && entrar) {
            entrar = false
            lugar = Lugar.Cuenta
        }
    }
    // Android cerró la app con un evento abierto: se vuelve a cargar o, si no se sabe cuál era, se regresa a Inicio.
    LaunchedEffect(Unit) { if (evento && !modelo.retomarEvento()) limpiar() }
    LaunchedEffect(lugar, hayNuevo) { if (lugar == Lugar.Boletos && hayNuevo) modelo.marcarVistas() }
    LaunchedEffect(aviso) {
        aviso?.let {
            avisos.showSnackbar(it)
            modelo.avisar(null)
        }
    }
    LaunchedEffect(pantallaDemo) {
        when (pantallaDemo) {
            "buscar" -> lugar = Lugar.Buscar
            "guardados" -> lugar = Lugar.Guardados
            "cuenta", "cuenta-sesion" -> lugar = Lugar.Cuenta
            "entrar", "cuenta-correo", "cuenta-codigo" -> { lugar = Lugar.Cuenta; entrar = true }
            "cartera-sesion" -> lugar = Lugar.Boletos
            "evento", "evento-feria", "aviso-activo" -> evento = true
            "tu-dia" -> { evento = true; dia = true }
            "asistente" -> { evento = true; asistente = true }
            "recuperar" -> { lugar = Lugar.Boletos; recuperar = true }
            "detalle-compra" -> { lugar = Lugar.Boletos; detalle = Demo.ORDEN }
            "comprar-varias", "datos-asistentes", "comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar", "comprar-desglose" -> evento = true
            else -> if (pantallaDemo?.startsWith("cuenta-") == true) lugar = Lugar.Cuenta
        }
    }

    // El último registrado manda: se cierra primero lo de más arriba.
    BackHandler(enabled = lugar != Lugar.Inicio) { lugar = Lugar.Inicio }
    BackHandler(enabled = evento) { evento = false }
    BackHandler(enabled = dia) { dia = false }
    BackHandler(enabled = boleto != null) { boleto = null }
    BackHandler(enabled = detalle != null) { detalle = null }
    BackHandler(enabled = asistente) { asistente = false }
    BackHandler(enabled = recuperar) { recuperar = false }
    BackHandler(enabled = entrar) { entrar = false }
    BackHandler(enabled = enFila) { modelo.salirFila() }

    val ancho = LocalAncho.current
    // En tableta el menú sigue a la vista con un evento abierto: elegir un lugar cierra lo que haya encima.
    val irA: (Lugar) -> Unit = { limpiar(); if (it == Lugar.Buscar) filtro = null; lugar = it }
    val globo: (Lugar) -> Int = { l -> if (l == Lugar.Boletos && l != lugar) pendientes else 0 }
    val estados = rememberSaveableStateHolder()
    Box(Modifier.fillMaxSize().background(p.fondo)) {
        if (ancho.grande) RielPlataforma(lugar, ancho, irA, globo)
        Scaffold(
            modifier = Modifier.padding(start = ancho.riel),
            containerColor = p.fondo,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
                if (!ancho.grande) BarraPlataforma(lugar, irA, globo)
            },
        ) { relleno ->
            // El contenido se mete un poco debajo de la barra, donde se desvanece.
            val abajo = (relleno.calculateBottomPadding() - VeloBarra).coerceAtLeast(0.dp)
            Box(Modifier.fillMaxSize().padding(bottom = abajo).consumeWindowInsets(relleno)) {
                AnimatedContent(
                    targetState = lugar, modifier = Modifier.align(Alignment.TopCenter).widthIn(max = if (ancho.grande) 1200.dp else 640.dp)
                        .then(if (ancho.grande) Modifier.navigationBarsPadding().padding(horizontal = 12.dp) else Modifier).fillMaxSize(),
                    transitionSpec = { fadeIn(tween(180)) togetherWith fadeOut(tween(120)) }, label = "lugares",
                ) { actual ->
                    // Volver a una pestaña la deja donde estaba.
                    estados.SaveableStateProvider(actual.name) {
                        when (actual) {
                            Lugar.Inicio -> PantallaInicioEbt(
                                modelo, verEvento = verEvento, verBoleto = verBoleto,
                                buscar = { f -> filtro = f; lugar = Lugar.Buscar }, irACuenta = { lugar = Lugar.Cuenta },
                                irABoletos = { lugar = Lugar.Boletos }, irAGuardados = { lugar = Lugar.Guardados },
                                verCompra = { detalle = it }, recuperar = { recuperar = true }, entrar = { entrar = true },
                                tapada = evento || dia || asistente || entrar || recuperar || enFila || boleto != null || detalle != null,
                                conFoto = { fotoArriba = it },
                            )
                            Lugar.Buscar -> PantallaBuscar(modelo, filtro, filtrar = { filtro = it }, verEvento = verEvento)
                            Lugar.Guardados -> PantallaBuscar(modelo, GUARDADOS, filtrar = {}, verEvento = verEvento)
                            Lugar.Boletos -> PantallaCartera(
                                modelo, abrir = { boleto = it }, irABoletos = { lugar = Lugar.Inicio }, irAInfo = {},
                                abrirDetalle = { detalle = it }, abrirRecuperar = { recuperar = true }, abrirCuenta = { entrar = true },
                            )
                            Lugar.Cuenta -> PantallaCuentaEbt(
                                modelo, entrar = { entrar = true }, irABoletos = { lugar = Lugar.Boletos }, recuperar = { recuperar = true },
                            )
                        }
                    }
                }
            }
        }
        // El contenido que sube no choca con la hora y la batería.
        if (!fotoArriba) Box(Modifier.padding(start = ancho.riel).fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(p.fondo))

        // Dentro del evento manda el color de su cliente.
        TemaAcento(modelo.acentoEvento) {
            Encima(evento, maximo = if (ancho.doble) 1200.dp else 760.dp) {
                PantallaEvento(
                    modelo, cerrar = { evento = false }, verBoleto = verBoleto, irAInfo = { dia = true }, abrirAsistente = { asistente = true },
                )
            }
            Encima(dia, maximo = 760.dp) { PantallaInfo(modelo, abrirAsistente = { asistente = true }, cerrar = { dia = false }) }
        }

        AnimatedContent(
            targetState = boleto?.takeIf { id -> ordenes.any { it.publicId == id } },
            transitionSpec = {
                (slideInVertically(tween(240)) { it / 6 } + fadeIn(tween(200))) togetherWith (slideOutVertically(tween(200)) { it / 6 } + fadeOut(tween(160)))
            },
            label = "boleto",
        ) { id ->
            val orden = id?.let { abierto -> ordenes.firstOrNull { it.publicId == abierto } }
            if (orden != null) {
                PantallaBoleto(
                    modelo, orden, cerrar = { boleto = null },
                    quitar = {
                        modelo.cartera.quitar(orden.publicId)
                        boleto = null
                        modelo.avisar("Boleto quitado de este equipo")
                    },
                    detalles = { detalle = orden.publicId }, abrirCuenta = { entrar = true },
                    comprarDeNuevo = {
                        boleto = null
                        val slug = orden.eventoSlug ?: modelo.clienteDe(orden.host).eventoPrincipal
                        if (slug == null) {
                            lugar = Lugar.Inicio
                        } else {
                            modelo.abrirEvento(orden.host, slug)
                            evento = true
                        }
                    },
                    recuperar = { recuperar = true },
                )
            }
        }
        AnimatedContent(
            targetState = detalle?.takeIf { id -> ordenes.any { it.publicId == id } },
            transitionSpec = { (slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180))) togetherWith fadeOut(tween(140)) },
            label = "detalle",
        ) { id ->
            val orden = id?.let { abierto -> ordenes.firstOrNull { it.publicId == abierto } }
            if (orden != null) {
                Box(Modifier.padding(start = ancho.riel)) {
                    PantallaDetalle(
                        modelo, orden, cerrar = { detalle = null }, recuperar = { recuperar = true },
                        abrirQr = { detalle = null; boleto = orden.publicId },
                    )
                }
            }
        }

        TemaAcento(modelo.acentoEvento) {
            Encima(asistente, maximo = 760.dp) {
                PantallaAsistente(
                    modelo, cerrar = { asistente = false }, abrirBoleto = verBoleto,
                    comprar = { asistente = false; dia = false; evento = true }, recuperar = { recuperar = true },
                )
            }
        }
        Encima(recuperar) { PantallaRecuperar(modelo, cerrar = { recuperar = false }) }
        Encima(entrar && sesion == null, maximo = Dp.Unspecified, conMenu = false) { PantallaCuenta(modelo, cerrar = { entrar = false }) }

        TemaAcento(modelo.acentoEvento) {
            AnimatedVisibility(visible = enFila, enter = fadeIn(tween(180)), exit = fadeOut(tween(140))) {
                PantallaFila(modelo, modelo.acentoEvento, alUsarTurno = { evento = true })
            }
        }
        SnackbarHost(avisos, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 84.dp))
    }
}

/** Una pantalla completa sobre las pestañas, con ancho de lectura en tableta. [conMenu]: el menú lateral queda a la vista. */
@Composable
private fun Encima(visible: Boolean, maximo: Dp = 640.dp, conMenu: Boolean = true, contenido: @Composable () -> Unit) {
    val riel = if (conMenu) LocalAncho.current.riel else 0.dp
    AnimatedVisibility(
        visible = visible, modifier = Modifier.padding(start = riel),
        enter = slideInHorizontally(tween(220)) { it / 4 } + fadeIn(tween(180)), exit = fadeOut(tween(140)),
    ) {
        Box(Modifier.fillMaxSize().background(LocalPaleta.current.fondo), contentAlignment = Alignment.TopCenter) {
            Box(Modifier.widthIn(max = maximo).fillMaxSize()) { contenido() }
        }
    }
}
