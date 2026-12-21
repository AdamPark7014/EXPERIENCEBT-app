package mx.experiencebt.boletos.ui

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
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import mx.experiencebt.boletos.ui.home.Globo
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.components.TopeLetra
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

/**
 * Etiqueta de la barra inferior: crece con la letra del sistema hasta 1.3× (como Material e iOS) pero solo hasta
 * donde quepa entera en su casilla. Con 1.3× fijo, «Mis boletos» se cortaba en «Mis boleto:» en un Pixel 6 (411 dp)
 * y en teléfonos de 360 dp; aquí se mide y, si no cabe, baja la escala en pasos de 0.05 (piso 0.8).
 */
@Composable
private fun EtiquetaBarra(texto: String) {
    val d = LocalDensity.current
    val estilo = MaterialTheme.typography.labelMedium
    val medidor = rememberTextMeasurer()
    // 5 dp por lado: la casilla tiene esquinas redondas y le comían la primera y la última letra en 360 dp.
    BoxWithConstraints(Modifier.padding(horizontal = 5.dp)) {
        val ancho = constraints.maxWidth
        val escala = remember(texto, ancho, d.density, d.fontScale, estilo) {
            var e = minOf(d.fontScale, 1.3f)
            if (ancho != Constraints.Infinity) {
                while (e > 0.8f) {
                    val medido = medidor.measure(
                        texto, estilo, maxLines = 1, softWrap = false, density = Density(d.density, e),
                    ).size.width
                    if (medido <= ancho) break
                    e -= 0.05f
                }
            }
            e.coerceAtLeast(0.8f)
        }
        CompositionLocalProvider(LocalDensity provides Density(d.density, escala)) {
            Text(texto, style = estilo, maxLines = 1, softWrap = false)
        }
    }
}

/** Pestañas de la barra inferior: monocromas (ya no un color por sección). */
enum class Pestana(val titulo: String, val icono: ImageVector, val iconoActivo: ImageVector) {
    Inicio("Inicio", Icons.Outlined.Explore, Icons.Filled.Explore),
    Boletos("Comprar", Icons.Outlined.ConfirmationNumber, Icons.Filled.ConfirmationNumber),
    Cartera("Mis boletos", Icons.Outlined.QrCode2, Icons.Filled.QrCode2),
    Info("Info", Icons.Outlined.Map, Icons.Filled.Map),
}

/** Barra flotante en cápsula: la pestaña activa va llena con el color del cliente; los pendientes, con un globo rojo. */
@Composable
private fun BarraCapsula(pestanas: List<Pestana>, activa: Pestana, elegir: (Pestana) -> Unit, globo: (Pestana) -> Int) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(30.dp)
    Box(
        Modifier.fillMaxWidth().background(p.fondo).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Row(
            Modifier.widthIn(max = 520.dp).fillMaxWidth()
                .shadow(
                    if (p.oscuro) 0.dp else 14.dp, forma, clip = false,
                    ambientColor = Color.Black.copy(alpha = 0.10f), spotColor = Color.Black.copy(alpha = 0.18f),
                )
                .clip(forma).background(p.superficie)
                .then(if (p.oscuro) Modifier.border(1.dp, p.linea, forma) else Modifier)
                .selectableGroup().padding(horizontal = 6.dp, vertical = 6.dp),
        ) {
            pestanas.forEach { t ->
                val si = t == activa
                val n = globo(t)
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(24.dp))
                        .selectable(selected = si, role = Role.Tab, onClick = { elegir(t) })
                        .padding(vertical = 4.dp)
                        .semantics { if (n > 0) contentDescription = "$n por ver" },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box {
                        Box(
                            Modifier.width(56.dp).height(30.dp).clip(CircleShape).background(if (si) p.acento else Color.Transparent),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(if (si) t.iconoActivo else t.icono, null, Modifier.size(22.dp), tint = if (si) p.sobreAcento else p.apagado)
                        }
                        if (n > 0) Globo(n, Modifier.align(Alignment.TopEnd))
                    }
                    // La barra no crece con la letra: así las cuatro etiquetas miden igual y ninguna se corta.
                    TopeLetra(1f) {
                        CompositionLocalProvider(LocalContentColor provides if (si) p.texto else p.apagado) { EtiquetaBarra(t.titulo) }
                    }
                }
            }
        }
    }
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
    // Detalle de un evento (cartelera o enlace) y su «Comprar», como pantallas completas sobre las pestañas.
    var eventoAbierto by rememberSaveable { mutableStateOf(false) }
    var comprarAbierto by rememberSaveable { mutableStateOf(false) }
    // Ir a comprar: en modo cartelera (o con otro evento abierto) es la pantalla completa; si no, la pestaña.
    val irAComprar: () -> Unit = {
        if (modoCartelera || eventoAbierto) comprarAbierto = true else pestana = Pestana.Boletos
    }
    var boletoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Pantallas completas sobre las pestañas (ronda 8): detalle de la compra y recuperar boletos.
    var detalleAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    var recuperarAbierto by rememberSaveable { mutableStateOf(false) }
    // «Pregúntale a {evento}» (ola 3).
    var asistenteAbierto by rememberSaveable { mutableStateOf(false) }
    // Cuenta entre teléfonos (ola 3 §3.1).
    var cuentaAbierta by rememberSaveable { mutableStateOf(false) }
    val fila by modelo.fila.collectAsStateWithLifecycle()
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
                comprarAbierto = true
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
            "comprar-varias", "datos-asistentes", "comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar" -> if (modoCartelera) {
                eventoAbierto = true
                comprarAbierto = true
            } else {
                pestana = Pestana.Boletos
            }
        }
    }
    LaunchedEffect(abrirEventoEnlace) {
        val (host, slug) = abrirEventoEnlace ?: return@LaunchedEffect
        modelo.abrirEvento(host, slug)
        boletoAbierto = null
        detalleAbierto = null
        recuperarAbierto = false
        comprarAbierto = false
        if (!modoCartelera && modelo.activoEsPrincipal) {
            // El evento principal ya es Inicio.
            eventoAbierto = false
            pestana = Pestana.Inicio
        } else {
            eventoAbierto = true
        }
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
    BackHandler(enabled = comprarAbierto) { comprarAbierto = false }
    BackHandler(enabled = detalleAbierto != null) { detalleAbierto = null }
    BackHandler(enabled = asistenteAbierto) { asistenteAbierto = false }
    BackHandler(enabled = recuperarAbierto) { recuperarAbierto = false }
    BackHandler(enabled = cuentaAbierta) { cuentaAbierta = false }
    BackHandler(enabled = fila !is PasoFila.Fuera) { modelo.salirFila() }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Scaffold(
            containerColor = p.fondo,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
                BarraCapsula(pestanas, pestana, { pestana = it }) { t -> if (t == Pestana.Cartera && t != pestana) pendientes else 0 }
            },
        ) { relleno ->
            Box(Modifier.fillMaxSize().padding(relleno).consumeWindowInsets(relleno)) {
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
                // El contenido se desvanece antes de la barra flotante, en vez de cortarse en seco.
                Box(
                    Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(20.dp)
                        .background(Brush.verticalGradient(listOf(p.fondo.copy(alpha = 0f), p.fondo))),
                )
            }
        }

        // Velo bajo la barra de estado: el contenido que sube no choca con los íconos del sistema.
        Box(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(p.fondo))

        // Detalle de un evento (ronda 9 §1.4) y su compra, encima de las pestañas (sin barra inferior).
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
                        comprar = { comprarAbierto = true },
                        irAInfo = {
                            eventoAbierto = false
                            pestana = Pestana.Info
                        },
                    )
                }
            }
        }
        AnimatedVisibility(
            visible = comprarAbierto,
            enter = slideInVertically(tween(240)) { it / 6 } + fadeIn(tween(200)),
            exit = fadeOut(tween(140)),
        ) {
            Box(Modifier.fillMaxSize().background(p.fondo), contentAlignment = Alignment.TopCenter) {
                Box(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
                    PantallaBoletos(
                        modelo,
                        verBoleto = {
                            comprarAbierto = false
                            eventoAbierto = false
                            pestana = Pestana.Cartera
                            boletoAbierto = it
                        },
                        cerrar = { comprarAbierto = false },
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
                        modelo.avisar("Boleto quitado de este teléfono")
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
                            comprarAbierto = true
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
        AnimatedVisibility(visible = fila !is PasoFila.Fuera, enter = fadeIn(tween(180)), exit = fadeOut(tween(140))) {
            PantallaFila(modelo, fila, alUsarTurno = irAComprar)
        }

        // Mensajes (folio copiado, aviso activo…) por encima de las pantallas completas.
        SnackbarHost(avisos, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 84.dp))
    }
}
