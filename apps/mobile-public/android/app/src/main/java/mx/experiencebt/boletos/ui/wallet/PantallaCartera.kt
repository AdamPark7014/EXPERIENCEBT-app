package mx.experiencebt.boletos.ui.wallet

import androidx.compose.material.icons.outlined.EventRepeat
import androidx.compose.material.icons.outlined.EventBusy
import mx.experiencebt.boletos.ui.components.pesos
import androidx.compose.runtime.LongState
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.foundation.pager.PagerState
import mx.experiencebt.boletos.ui.components.IconosSistema
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.runtime.derivedStateOf
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.layout.layout
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.TituloSeccion
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material.icons.automirrored.outlined.Send
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.BuildConfig
import android.app.Activity
import android.view.WindowManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.PhonelinkRing
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.EstadoPago
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Situacion
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.PasesOrden
import mx.experiencebt.boletos.data.QrDinamico
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import mx.experiencebt.boletos.ui.components.colorProfundo
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.FormaPase
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.Perforacion
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.TemaPaleta
import mx.experiencebt.boletos.ui.theme.paletaPara
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.components.LocalAncho
import androidx.compose.foundation.layout.fillMaxHeight

/** Lo del cliente de una orden que pinta su pase sin red: su host, la foto del evento y sus fechas. */
data class ClienteApp(val host: String = "", val portada: String? = null, val fechas: String = "", val portadaEsFoto: Boolean = false)

/** Da lo del cliente de cada orden: Mis boletos junta los de todos. */
val LocalClienteApp = staticCompositionLocalOf<(OrdenGuardada) -> ClienteApp> { { ClienteApp() } }

/** «22 abr – 9 may 2027»: las fechas guardadas con la orden o, si es del cliente de la app, las de su evento. */
@Composable
internal fun fechasPase(o: OrdenGuardada): String {
    val cli = LocalClienteApp.current(o)
    val propias = o.fechas
    if (o.host != cli.host) return propias
    // Una orden vieja sin fecha de cierre diría «22 abr 2027» en un evento de 18 días: mandan las del evento.
    return if (propias.isBlank() || (o.termina == null && cli.fechas.startsWith(propias.replace(",", "").substringBeforeLast(" ") + " –"))) cli.fechas else propias
}

/** Cabecera del pase: la foto del evento si es del cliente de la app; si no, la superficie plana de su marca. */
@Composable
internal fun FondoEvento(o: OrdenGuardada, modifier: Modifier = Modifier) {
    val cli = LocalClienteApp.current(o)
    Box(modifier.background(colorProfundo(o))) {
        if (o.host == cli.host && cli.portada != null) ImagenCliente(cli.portada, null, Modifier.matchParentSize(), respaldo = {})
    }
}

@Composable
internal fun ConClienteApp(modelo: AppModelo, content: @Composable () -> Unit) {
    val de = remember(modelo, modelo.catalogo) { { o: OrdenGuardada -> modelo.clienteApp(o) } }
    CompositionLocalProvider(LocalClienteApp provides de, content = content)
}

/**
 * Mis boletos: el del próximo evento con su QR a la vista, sin abrir nada; debajo, los demás en filas. Los pasados, aparte.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaCartera(
    modelo: AppModelo,
    abrir: (String) -> Unit,
    irABoletos: () -> Unit,
    irAInfo: () -> Unit,
    abrirDetalle: (String) -> Unit,
    abrirRecuperar: () -> Unit,
    abrirCuenta: () -> Unit = {},
) {
    ConClienteApp(modelo) { PantallaCarteraContenido(modelo, abrir, irABoletos, irAInfo, abrirDetalle, abrirRecuperar, abrirCuenta) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PantallaCarteraContenido(
    modelo: AppModelo,
    abrir: (String) -> Unit,
    irABoletos: () -> Unit,
    irAInfo: () -> Unit,
    abrirDetalle: (String) -> Unit,
    abrirRecuperar: () -> Unit,
    abrirCuenta: () -> Unit = {},
) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    var agregar by rememberSaveable { mutableStateOf(false) }
    // 0 = Próximos, 1 = Pasados.
    var lista by rememberSaveable { mutableIntStateOf(0) }
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { modelo.cargarBuzon() }
    // Ronda 9 §1.8: «Próximos» el más cercano primero y «Pasados» aparte.
    val ahora = remember(ordenes) { System.currentTimeMillis() }
    val (pasadas, proximas) = remember(ordenes, ahora) { ordenes.partition { it.pasada(ahora) } }
    val proximasOrdenadas = remember(proximas) {
        proximas.groupBy { it.host + "|" + (it.eventoSlug ?: it.titulo) }.values
            .sortedBy { g -> g.minOf { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE } }
            .flatten()
    }
    val pasadasOrdenadas = remember(pasadas) { pasadas.sortedByDescending { it.iniciaEn?.toEpochMilli() ?: 0L } }
    // El primero que ya se puede enseñar en la puerta va entero, con su QR; los demás, en filas.
    val vivo = proximasOrdenadas.firstOrNull { it.pagada && it.qrListo && !it.pases?.pases.isNullOrEmpty() }
    val resto = proximasOrdenadas.filter { it.publicId != vivo?.publicId }
    val recibidas = remember(buzon) { buzon.recibidas.filter { it.pendiente(System.currentTimeMillis()) && it.codigo != null } }
    var enviar by rememberSaveable { mutableStateOf<String?>(null) }
    // En tableta horizontal los demás boletos van a un lado.
    val doble = LocalAncho.current.doble && vivo != null && lista == 0

    fun LazyListScope.otros() {
        if (resto.isNotEmpty()) {
            if (vivo != null) item(key = "otros") { TituloSeccion("Tus otros boletos", Modifier.padding(top = Medidas.xl, bottom = Medidas.xs)) }
            items(resto, key = { it.publicId }) { o -> FilaCompacta(o, divisor = o != resto.first()) { abrir(o.publicId) } }
        }
        // Con cuenta los boletos siguen a la persona a otro teléfono: solo se ofrece a quien no ha entrado.
        if (sesion == null && ordenes.isNotEmpty()) item(key = "cuenta") {
            Column(Modifier.padding(top = Medidas.l)) {
                Divisor()
                Fila("Tus boletos en cualquier teléfono", icono = Icons.Outlined.PhonelinkRing, subtitulo = "Entra o crea tu cuenta", chevron = true, onClick = abrirCuenta)
            }
        }
    }

    Row(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.weight(1f).fillMaxHeight(), contentPadding = PaddingValues(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.xl)) {
            item(key = "titulo") {
                TituloGrande(
                    "Mis boletos", Modifier.statusBarsPadding(),
                    accion = { if (ordenes.isNotEmpty()) BotonRedondo(Icons.Outlined.Add, "Agregar boleto", { agregar = true }, lado = 44.dp) },
                )
            }
            if (ordenes.isEmpty()) {
                items(recibidas, key = { "recibida-" + it.id }) { t -> AvisoRecibido(modelo, t, Modifier.padding(bottom = Medidas.l)) }
                item(key = "vacio") { Vacio(irABoletos, agregar = { agregar = true }, recuperar = abrirRecuperar, cuenta = abrirCuenta.takeIf { sesion == null }) }
                return@LazyColumn
            }
            // Sin pasados no hay nada que separar.
            if (pasadas.isNotEmpty()) item(key = "segmentos") { SegmentosBoletos(proximas.size, pasadas.size, lista, { lista = it }, Modifier.padding(bottom = Medidas.l).widthIn(max = 560.dp)) }
            if (lista == 1 && pasadas.isNotEmpty()) {
                items(pasadasOrdenadas, key = { it.publicId }) { o -> FilaCompacta(o, divisor = o != pasadasOrdenadas.first()) { abrir(o.publicId) } }
                return@LazyColumn
            }
            items(recibidas, key = { "recibida-" + it.id }) { t -> AvisoRecibido(modelo, t, Modifier.padding(bottom = Medidas.l)) }
            if (vivo != null) item(key = "vivo") {
                BoletoVivo(
                    vivo, abrir = { abrir(vivo.publicId) }, alEnviar = { enviar = vivo.publicId },
                    alLlegar = if (modelo.marketplace) modelo.comoLlegar(vivo)?.let { q -> { Acciones.abrirMapa(ctx, q) } } else irAInfo,
                    alCompra = if (vivo.recibida) null else ({ abrirDetalle(vivo.publicId) }),
                )
            }
            if (proximasOrdenadas.isEmpty() && recibidas.isEmpty()) item(key = "sin-proximos") {
                Text("No tienes boletos de eventos próximos.", style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(vertical = Medidas.l))
            }
            if (!doble) otros()
        }
        if (doble) LazyColumn(Modifier.width(400.dp).fillMaxHeight().statusBarsPadding(), contentPadding = PaddingValues(end = Medidas.margen, top = 72.dp, bottom = Medidas.xl)) { otros() }
    }
    enviar?.let { id -> ordenes.firstOrNull { it.publicId == id }?.let { HojaTransferir(modelo, it, cerrar = { enviar = null }, abrirCuenta = abrirCuenta) } }

    if (agregar) {
        ModalBottomSheet(onDismissRequest = { agregar = false }, containerColor = p.superficie, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            HojaAgregar(modelo, cerrar = { agregar = false }, recuperar = {
                agregar = false
                abrirRecuperar()
            })
        }
    }
}

@Composable
private fun Vacio(irABoletos: () -> Unit, agregar: () -> Unit, recuperar: () -> Unit, cuenta: (() -> Unit)? = null) {
    val p = LocalPaleta.current
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Image(
            painterResource(R.drawable.arte_boletos), contentDescription = null, contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f).clip(RoundedCornerShape(Medidas.radioPase)),
        )
        Spacer(Modifier.height(Medidas.xl))
        Text("Aquí vivirán tus boletos", style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center)
        Spacer(Modifier.height(Medidas.s))
        Text(
            "Al comprar, tu QR queda guardado en este equipo y entra sin señal en la puerta.",
            style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario("Comprar boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(Medidas.s))
        BotonTexto("Ya compré: pegar enlace", onClick = agregar, icono = Icons.Outlined.ContentPaste, modifier = Modifier.fillMaxWidth())
        BotonTexto("Recuperar mis boletos por correo", onClick = recuperar, icono = Icons.Outlined.MarkEmailRead, modifier = Modifier.fillMaxWidth())
        // Teléfono nuevo: con la cuenta, las compras de antes llegan solas.
        if (cuenta != null) BotonTexto("Entrar a mi cuenta", onClick = cuenta, icono = Icons.Outlined.PhonelinkRing, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun HojaAgregar(modelo: AppModelo, cerrar: () -> Unit, recuperar: () -> Unit) {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().imePadding().padding(bottom = Medidas.l)) {
        Text("Agregar desde tu correo", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(Medidas.xs))
        Text(
            "Pega el enlace «Ver mis boletos» del correo de compra. Si abres ese enlace en este equipo, el boleto se agrega solo.",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado,
        )
        Spacer(Modifier.height(Medidas.l))
        CampoEnlace(modelo, alAgregar = cerrar, primario = true)
        Spacer(Modifier.height(Medidas.s))
        BotonTexto("¿No encuentras el correo? Recupéralo", onClick = recuperar, icono = Icons.Outlined.MarkEmailRead, modifier = Modifier.fillMaxWidth())
    }
}

// --- Boleto abierto: QR dinámico ------------------------------------------------------------

/**
 * El boleto en pantalla completa, siempre en negro de sala: brillo al máximo, un pase por acceso con el QR dinámico
 * (cambia cada 15 s), reloj en vivo con segundos y la barra «Cambia en N s». Al abrir y al volver a primer plano
 * refresca los pases en segundo plano; sin señal usa la copia guardada.
 */
@Composable
fun PantallaBoleto(
    modelo: AppModelo,
    o: OrdenGuardada,
    cerrar: () -> Unit,
    quitar: () -> Unit,
    detalles: () -> Unit,
    abrirCuenta: () -> Unit,
    comprarDeNuevo: () -> Unit,
    recuperar: () -> Unit,
) {
    // Negro de sala siempre; el acento es el del cliente de la orden (el QR y los neutros no cambian).
    TemaPaleta(paletaPara(oscuro = true, acento = modelo.acentoDeOrden(o))) {
        ConClienteApp(modelo) { PantallaBoletoContenido(modelo, o, cerrar, quitar, detalles, abrirCuenta, comprarDeNuevo, recuperar) }
    }
}

@Composable
private fun PantallaBoletoContenido(
    modelo: AppModelo,
    o: OrdenGuardada,
    cerrar: () -> Unit,
    quitar: () -> Unit,
    detalles: () -> Unit,
    abrirCuenta: () -> Unit,
    comprarDeNuevo: () -> Unit,
    recuperar: () -> Unit,
) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    IconosSistema(todoOscuro = true)
    DisposableEffect(Unit) {
        val w = (ctx as? Activity)?.window
        val antes = w?.attributes?.screenBrightness
        w?.attributes = w?.attributes?.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL }
        w?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            w?.attributes = w?.attributes?.apply { screenBrightness = antes ?: WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
            w?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }
    // Al abrir (el observador recibe ON_START al registrarse) y cada vez que la app vuelve a primer plano.
    LifecycleEventEffect(Lifecycle.Event.ON_START) { modelo.refrescarPases(o.publicId) }

    val descargando by modelo.descargando.collectAsStateWithLifecycle()
    val fallos by modelo.falloPases.collectAsStateWithLifecycle()
    val trabajando = o.publicId in descargando
    val fallo = fallos[o.publicId]
    val datos = o.pases
    var confirmarQuitar by remember { mutableStateOf(false) }
    var transferir by rememberSaveable { mutableStateOf(BuildConfig.DEMO && Demo.pantalla?.startsWith("transferir") == true) }
    var paginaActual by remember { mutableIntStateOf(0) }
    if (transferir) HojaTransferir(modelo, o, cerrar = { transferir = false }, abrirCuenta = abrirCuenta)

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        FondoEvento(o, Modifier.matchParentSize().blur(40.dp).graphicsLayer { alpha = 0.4f })
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.3f), Color.Black.copy(alpha = 0.9f)))))
        BoxWithConstraints(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            // Alto útil (sin barras del sistema): el QR se dimensiona para que el pase entero quepa sin desplazar.
            val altoUtil = maxHeight
            val anchoUtil = maxWidth
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                val conPases = (o.situacion(System.currentTimeMillis()) == Situacion.PAGADA || o.situacion(System.currentTimeMillis()) == Situacion.REEMBOLSO_PARCIAL) &&
                    datos != null && datos.pases.isNotEmpty()
                val totalPases = datos?.pases?.size ?: 0
                TopeLetra(1.3f) {
                    Row(
                        Modifier.fillMaxWidth().height(BarraBoleto).padding(horizontal = Medidas.margen),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        BotonRedondo(Icons.Outlined.Close, "Cerrar boleto", cerrar, vidrio = true)
                        Text(
                            if (conPases && totalPases > 1) "Boleto ${paginaActual + 1} de $totalPases" else "Tu boleto",
                            style = MaterialTheme.typography.titleMedium, color = Color.White, textAlign = TextAlign.Center, maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f).padding(horizontal = Medidas.s).semantics { heading() },
                        )
                        // Sin QR (pago por confirmar, reembolso…) «Detalles» sigue aquí; con QR va en «Compra», abajo.
                        if (!conPases && !o.recibida) {
                            BotonRedondo(Icons.Outlined.Receipt, "Detalles de la compra", detalles, vidrio = true)
                            Spacer(Modifier.width(Medidas.s))
                        }
                        BotonRedondo(Icons.Outlined.DeleteOutline, "Quitar de este equipo", { confirmarQuitar = true }, vidrio = true)
                    }
                }

                val actualizar: () -> Unit = { modelo.actualizarOrden(o.publicId) }
                val pedirQuitar: () -> Unit = { confirmarQuitar = true }
                val ahora = System.currentTimeMillis()
                val vencido = "Vuelve a abrir el enlace «Ver mis boletos» de tu correo para actualizar este boleto."
                when (o.situacion(ahora)) {
                    Situacion.CONFIRMANDO -> {
                        val continuar = o.puedeContinuarPago(ahora)
                        EstadoBoleto(
                            o,
                            Icons.Outlined.HourglassTop, "Confirmando tu pago",
                            "Tu QR aparece aquí en cuanto se acredite el pago. Si cerraste la página de cobro, puedes continuar.",
                            detalle = fallo?.message,
                            primario = if (continuar) "Continuar pago" else "Actualizar",
                            alPrimario = { if (continuar) o.urlPago?.let { Acciones.abrirWeb(ctx, it) } else actualizar() },
                            cargando = trabajando && !continuar,
                            secundario = if (continuar) "Actualizar" else null, alSecundario = actualizar,
                        )
                    }
                    Situacion.PAGO_PENDIENTE -> EstadoBoleto(
                        o,
                        Icons.Outlined.Schedule, "Tu pago no se confirmó",
                        "Si se hizo un cargo, se refleja en minutos. Actualiza para revisar.",
                        detalle = fallo?.message, primario = "Actualizar", alPrimario = actualizar, cargando = trabajando,
                        terciario = "Quitar de este equipo", alTerciario = pedirQuitar,
                    )
                    Situacion.NO_COMPLETADA -> EstadoBoleto(
                        o,
                        Icons.Outlined.Block, "No se completó el pago",
                        "No se hizo ningún cargo. Puedes intentarlo de nuevo.",
                        primario = "Comprar de nuevo", alPrimario = comprarDeNuevo,
                        terciario = "Quitar de este equipo", alTerciario = pedirQuitar,
                    )
                    Situacion.REQUIERE_ATENCION -> EstadoBoleto(
                        o,
                        Icons.Outlined.ErrorOutline, "Tu pago llegó cuando ya no había lugar",
                        "Te contactaremos para devolverlo. Ten a la mano tu folio ${o.publicId}.",
                        tinta = p.error,
                        secundario = "Actualizar", alSecundario = actualizar, cargando = trabajando,
                        extra = {
                            Grupo(Modifier.padding(top = Medidas.l), encabezado = "Ayuda con esta compra") {
                                FilasContacto(modelo.catalogoApp, o.publicId)
                            }
                        },
                    )
                    Situacion.REEMBOLSADA -> EstadoBoleto(
                        o,
                        Icons.Outlined.CurrencyExchange, "Esta compra fue reembolsada",
                        "Sus accesos ya no entran. Si tienes dudas, revisa el detalle de la compra.",
                        secundario = "Ver detalle", alSecundario = detalles,
                        terciario = "Quitar de este equipo", alTerciario = pedirQuitar,
                    )
                    Situacion.EVENTO_CANCELADO -> EstadoBoleto(
                        o,
                        Icons.Outlined.EventBusy, "Tu evento se canceló", o.textoCancelado(::pesos),
                        secundario = if (o.recibida) null else "Ver detalle", alSecundario = detalles,
                        terciario = "Quitar de este equipo", alTerciario = pedirQuitar,
                    )
                    Situacion.PAGADA, Situacion.REEMBOLSO_PARCIAL -> when {
                        datos == null && o.enlaceVencido -> EstadoBoleto(
                            o,
                            Icons.Outlined.LinkOff, "Enlace vencido", vencido,
                            primario = "Recuperar mis boletos", alPrimario = recuperar,
                        )
                        datos == null -> EstadoBoleto(
                            o,
                            Icons.Outlined.CloudOff, "Conéctate una vez para activar tu QR",
                            "Tu QR es dinámico: cambia cada 15 s y lo firma este equipo. Lo descargamos una sola vez con señal; " +
                                "después funciona sin señal en la puerta.",
                            detalle = fallo?.message,
                            primario = "Reintentar", alPrimario = { modelo.refrescarPases(o.publicId) }, cargando = trabajando,
                            iconoPrimario = Icons.Outlined.Refresh,
                        )
                        datos.pases.isEmpty() -> EstadoBoleto(
                            o,
                            Icons.Outlined.QrCode2,
                            if (o.pago == EstadoPago.REEMBOLSO_PARCIAL) "No quedan accesos vigentes" else "No hay boletos en esta compra",
                            if (o.pago == EstadoPago.REEMBOLSO_PARCIAL) "Los accesos reembolsados ya no entran." else "Si los transferiste, ya los tiene la otra persona. Si acabas de pagar, espera unos segundos e inténtalo de nuevo.",
                            primario = "Reintentar", alPrimario = { modelo.refrescarPases(o.publicId) }, cargando = trabajando,
                            iconoPrimario = Icons.Outlined.Refresh,
                        )
                        else -> {
                            val destino = modelo.comoLlegar(o)
                            Pases(
                                o, datos, sinSenal = fallo?.sinRed == true, altoUtil = altoUtil - BarraBoleto, anchoUtil = anchoUtil,
                                vencido = if (o.enlaceVencido) vencido else null, recuperar = recuperar,
                                alCambiarPagina = { paginaActual = it },
                                alEnviar = if (o.qrListo) ({ transferir = true }) else null,
                                alLlegar = destino?.let { q -> { Acciones.abrirMapa(ctx, q) } },
                                alCompra = if (!o.recibida) detalles else null,
                            )
                        }
                    }
                }
            }
        }

        if (confirmarQuitar) {
            Box(
                Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f)).clickable { confirmarQuitar = false },
                contentAlignment = Alignment.BottomCenter,
            ) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(topStart = Medidas.radioPase, topEnd = Medidas.radioPase))
                        .background(p.superficie)
                        .clickable(enabled = false) {}
                        .navigationBarsPadding()
                        .padding(Medidas.margen),
                ) {
                    Text("¿Quitar de este equipo?", style = MaterialTheme.typography.headlineSmall, color = p.texto)
                    Spacer(Modifier.height(Medidas.s))
                    Text(
                        if (o.pagada) {
                            if (o.recibida) "El boleto sigue siendo tuyo: vuelve a aparecer al actualizar tu cuenta." else "El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo."
                        } else {
                            "Esta compra no tiene accesos que entren. Puedes volver a agregarla con el enlace del correo."
                        },
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                    Spacer(Modifier.height(Medidas.xl))
                    BotonTonal("Quitar de este equipo", onClick = quitar, colorTexto = p.error, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(Medidas.s))
                    BotonTexto("Cancelar", onClick = { confirmarQuitar = false }, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }
}

/**
 * Estado sin QR (pago por confirmar, fallido, reembolsado, pases nunca descargados): explica y ofrece la acción que
 * toca. Nunca un QR viejo. Un solo primario; [secundario] tonal y [terciario] de texto.
 */
@Composable
private fun EstadoBoleto(
    o: OrdenGuardada,
    icono: ImageVector,
    titulo: String,
    texto: String,
    detalle: String? = null,
    tinta: Color = LocalPaleta.current.texto,
    primario: String? = null,
    alPrimario: () -> Unit = {},
    cargando: Boolean = false,
    iconoPrimario: ImageVector? = null,
    secundario: String? = null,
    alSecundario: () -> Unit = {},
    terciario: String? = null,
    alTerciario: () -> Unit = {},
    extra: (@Composable () -> Unit)? = null,
) {
    val p = LocalPaleta.current
    Column(
        Modifier
            .padding(Medidas.margen)
            .fillMaxWidth()
            .clip(RoundedCornerShape(Medidas.radioPase))
            .background(p.superficie),
    ) {
        QueCompra(o)
        Column(Modifier.fillMaxWidth().padding(Medidas.xl)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconoCirculo(icono, lado = 40.dp, tinta = tinta)
                Spacer(Modifier.width(Medidas.m))
                Text(
                    titulo, style = MaterialTheme.typography.titleLarge, color = p.texto,
                    modifier = Modifier.weight(1f).semantics { heading() },
                )
            }
            Spacer(Modifier.height(Medidas.m))
            Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            if (detalle != null) {
                Spacer(Modifier.height(Medidas.s))
                Text(detalle, style = MaterialTheme.typography.bodyMedium, color = p.aviso)
            }
            if (extra != null) extra()
            if (primario != null || secundario != null || terciario != null) Spacer(Modifier.height(Medidas.xl))
            if (primario != null) {
                BotonPrimario(primario, onClick = alPrimario, cargando = cargando, icono = iconoPrimario, modifier = Modifier.fillMaxWidth())
            }
            if (secundario != null) {
                if (primario != null) Spacer(Modifier.height(Medidas.s))
                BotonTonal(secundario, onClick = alSecundario, cargando = cargando && primario == null, modifier = Modifier.fillMaxWidth())
            }
            if (terciario != null) {
                Spacer(Modifier.height(Medidas.xs))
                BotonTexto(terciario, onClick = alTerciario, color = p.apagado, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

/** De qué era la compra: la foto del evento con su nombre y fecha y, si se sabe, qué boletos y cuánto. */
@Composable
private fun QueCompra(o: OrdenGuardada) {
    val p = LocalPaleta.current
    val cuando = fechasPase(o)
    Box(Modifier.fillMaxWidth().heightIn(min = 148.dp), contentAlignment = Alignment.BottomStart) {
        FondoEvento(o, Modifier.matchParentSize())
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.1f), Color.Black.copy(alpha = 0.8f)))))
        Column(Modifier.padding(horizontal = Medidas.xl, vertical = Medidas.l)) {
            Text(
                o.detalle?.eventoTitulo ?: o.titulo, style = MaterialTheme.typography.headlineSmall, color = Color.White,
                maxLines = 3, overflow = TextOverflow.Ellipsis,
            )
            if (cuando.isNotBlank()) Text(fechaSinRomper(cuando), style = MaterialTheme.typography.bodyMedium, color = Color.White)
        }
    }
    val d = o.detalle ?: return
    val boletos = d.lineas.joinToString(", ") { "${it.cantidad} × ${it.nombre}" }
    if (boletos.isEmpty()) return
    Row(Modifier.fillMaxWidth().padding(horizontal = Medidas.xl, vertical = Medidas.l), verticalAlignment = Alignment.CenterVertically) {
        Text(boletos, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(Medidas.m))
        Text(pesos(d.total), style = Dato.normal, color = p.texto)
    }
    Divisor()
}

/** Alto de la barra de arriba del boleto (cerrar, número de boleto y quitar). */
private val BarraBoleto = 64.dp

/** Lo que ocupa el pase fuera del QR y de su foto, con la letra topada a 1.15×: reloj, perforación, lugar y rellenos. */
private val PaseSinQr = 160.dp

/** Puntos, acciones y la línea de ayuda que van debajo del pase. */
private val DebajoDelPase = 180.dp

/** El QR no pasa de aquí: más grande no se lee mejor y saca de la pantalla lo demás. */
private val QrMaximo = 300.dp

/** El QR nunca baja de aquí (canon: ≥ 240 dp; 232 deja aire en 360×640 sin perder lectura en el torniquete). */
private val QrMinimo = 232.dp

/** El boleto del próximo evento tal cual, sin abrir nada; con varios accesos se desliza. Tocarlo lo abre con todo el brillo. */
@Composable
private fun BoletoVivo(o: OrdenGuardada, abrir: () -> Unit, alEnviar: () -> Unit, alLlegar: (() -> Unit)?, alCompra: (() -> Unit)?) {
    val datos = o.pases ?: return
    val alto = LocalConfiguration.current.screenHeightDp.dp
    BoxWithConstraints(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        val cabecera = if (alto < 700.dp) 92.dp else 128.dp
        val lado = minOf(minOf(maxWidth, AnchoPase) - Medidas.margen * 2, maxOf(QrMinimo, minOf(alto - 500.dp, 264.dp)))
        val pager = rememberPagerState { datos.pases.size }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            // El pase llega a la orilla al deslizar, y su sombra no se corta.
            Paginas(o, datos, pager, lado, cabecera, Modifier.sangrar(Medidas.margen), Modifier.clickable(onClickLabel = "Abrir el boleto con el brillo al máximo", onClick = abrir))
            AccionesBoleto(LocalPaleta.current.texto, alEnviar, alLlegar, alCompra)
        }
    }
}

/** Deja que la pieza se salga [lado] a izquierda y derecha del relleno de su lista. */
private fun Modifier.sangrar(lado: Dp) = layout { medible, limites ->
    val extra = lado.roundToPx()
    val pieza = medible.measure(limites.copy(minWidth = limites.maxWidth + extra * 2, maxWidth = limites.maxWidth + extra * 2))
    layout(limites.maxWidth, pieza.height) { pieza.place(-extra, 0) }
}

/** Los accesos de una orden, uno por página, con el mismo reloj: todos cambian en el mismo instante. */
@Composable
private fun Paginas(
    o: OrdenGuardada, datos: PasesOrden, pager: PagerState, ladoQr: Dp, cabecera: Dp, modifier: Modifier = Modifier, enPase: Modifier = Modifier,
) {
    val p = LocalPaleta.current
    val total = datos.pases.size
    // El reloj solo lo lee el anillo; el pase se vuelve a pintar cuando cambia la ventana del QR.
    val reloj = remember { mutableLongStateOf(System.currentTimeMillis()) }
    val vida = LocalLifecycleOwner.current
    LaunchedEffect(vida) {
        vida.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                reloj.longValue = System.currentTimeMillis()
                delay(250)
            }
        }
    }
    val ventana by remember(datos) { derivedStateOf { QrDinamico.ventana(datos.horaServidor(reloj.longValue), datos.rotacion) } }
    HorizontalPager(pager, modifier, contentPadding = PaddingValues(start = Medidas.margen, end = Medidas.margen, top = Medidas.xs, bottom = 28.dp), pageSpacing = Medidas.m) { i ->
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
            TopeLetra(1.15f) { PaseQr(o, datos, datos.pases[i], i + 1, total, ventana, reloj, ladoQr, cabecera, Modifier.widthIn(max = AnchoPase), enPase) }
        }
    }
    if (total > 1) {
        Row(
            Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = "Boleto ${pager.currentPage + 1} de $total. Desliza para ver los demás." },
            horizontalArrangement = Arrangement.Center,
        ) {
            repeat(total) { i ->
                val activa = i == pager.currentPage
                Box(Modifier.padding(Medidas.xs).size(if (activa) 20.dp else 8.dp, 8.dp).clip(CircleShape).background(if (activa) p.texto else p.texto.copy(alpha = 0.3f)))
            }
        }
    }
}

/** El boleto abierto: sus pases, lo que se puede hacer con él y la ayuda para la puerta. */
@Composable
private fun Pases(
    o: OrdenGuardada,
    datos: PasesOrden,
    sinSenal: Boolean,
    altoUtil: Dp,
    anchoUtil: Dp,
    vencido: String? = null,
    recuperar: () -> Unit = {},
    alCambiarPagina: (Int) -> Unit = {},
    alEnviar: (() -> Unit)? = null,
    alLlegar: (() -> Unit)? = null,
    alCompra: (() -> Unit)? = null,
) {
    val p = LocalPaleta.current
    val pager = rememberPagerState { datos.pases.size }
    LaunchedEffect(pager.currentPage) { alCambiarPagina(pager.currentPage) }
    val nuevaFecha = if (o.cambioDeFecha) o.iniciaEn?.let { if (o.variosDias) o.fechas else o.reloj.diaYHora(it) } else null
    // Cabecera más baja en pantallas cortas; el QR toma el resto del alto, sin pasar del ancho del pase.
    val cabecera = if (altoUtil < 640.dp) 84.dp else 128.dp
    val ladoQr = minOf(minOf(anchoUtil - Medidas.margen * 2, AnchoPase) - Medidas.margen * 2, maxOf(QrMinimo, minOf(altoUtil - PaseSinQr - cabecera - DebajoDelPase - (if (nuevaFecha != null) 76.dp else 0.dp), QrMaximo)))
    // En tableta el pase queda al centro de la pantalla, no pegado arriba con media pantalla vacía debajo.
    Column(
        Modifier.fillMaxWidth().heightIn(min = altoUtil),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (nuevaFecha != null) {
            Row(
                Modifier.widthIn(max = AnchoPase).fillMaxWidth().padding(horizontal = Medidas.margen).padding(bottom = Medidas.s)
                    .clip(RoundedCornerShape(Medidas.radioTarjeta)).background(Color.White.copy(alpha = 0.12f)).padding(Medidas.m),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.EventRepeat, contentDescription = null, tint = Color.White)
                Spacer(Modifier.width(Medidas.m))
                Column {
                    Text("Cambió la fecha: $nuevaFecha", style = MaterialTheme.typography.titleSmall, color = Color.White)
                    Text("Tu boleto sigue sirviendo.", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.8f))
                }
            }
        }
        Paginas(o, datos, pager, ladoQr, cabecera)
        AccionesBoleto(Color.White, alEnviar, alLlegar, alCompra)
        // Ayuda del mismo ancho que el pase y centrada: en tableta corría a todo lo ancho, desalineada del pase.
        Column(
            Modifier.widthIn(max = AnchoPase).fillMaxWidth().padding(horizontal = Medidas.margen, vertical = Medidas.m),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (vencido != null) {
                // La llave venció: el QR guardado sigue entrando, pero «Usado» y los cambios ya no llegan.
                Text(vencido, style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center)
                BotonTexto("Recuperar mis boletos", onClick = recuperar)
                Spacer(Modifier.height(Medidas.s))
            } else if (sinSenal) {
                Text(
                    "Sin señal: usando la copia guardada en este equipo.",
                    style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(Medidas.s))
            }
            Text(
                "No sirven capturas: el código cambia cada ${datos.rotacion} s.",
                style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.7f), textAlign = TextAlign.Center,
            )
            // El folio del acceso es lo que pide la puerta si un código no lee.
            Text("Folio ${datos.pases[pager.currentPage].ticketId.takeLast(8).uppercase()}", style = Dato.chico, color = Color.White.copy(alpha = 0.7f), modifier = Modifier.padding(top = Medidas.xs))
        }
    }
}

/** Enviar, Llegar y Compra: solo las que tienen algo real que hacer con esta orden. */
@Composable
private fun AccionesBoleto(tinta: Color, alEnviar: (() -> Unit)?, alLlegar: (() -> Unit)?, alCompra: (() -> Unit)?) {
    if (alEnviar == null && alLlegar == null && alCompra == null) return
    TopeLetra(1.3f) {
        Row(Modifier.widthIn(max = AnchoPase).fillMaxWidth().padding(horizontal = Medidas.margen).padding(top = Medidas.s)) {
            alEnviar?.let { AccionBoleto(Icons.AutoMirrored.Outlined.Send, "Enviar", tinta, Modifier.weight(1f), it) }
            alLlegar?.let { AccionBoleto(Icons.Outlined.Place, "Llegar", tinta, Modifier.weight(1f), it) }
            alCompra?.let { AccionBoleto(Icons.Outlined.Receipt, "Compra", tinta, Modifier.weight(1f), it) }
        }
    }
}

@Composable
private fun AccionBoleto(icono: ImageVector, texto: String, tinta: Color, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier.clip(RoundedCornerShape(Medidas.radioFila)).clickable(role = Role.Button, onClick = onClick).heightIn(min = 60.dp).padding(vertical = Medidas.s),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Icon(icono, null, tint = tinta, modifier = Modifier.size(24.dp))
        Text(texto, style = MaterialTheme.typography.labelMedium, color = tinta, maxLines = 1, modifier = Modifier.padding(top = Medidas.xs))
    }
}

/** Ancho máximo del pase (tableta y horizontal). */
private val AnchoPase = 440.dp

private val TintaPase = Color(0xFF07080A)
private val TintaPaseSuave = Color(0xFF4F5661)
private val VerdePase = Color(0xFF0B7A4B)
private val RojoPase = Color(0xFFB3261E)

/**
 * El pase, como un boleto de papel: la foto con el nombre y la fecha, el QR grande, negro sobre blanco, y, tras la
 * perforación, zona, fila y lugar (solo lo que dicen los datos). Es lo único de la app con sombra.
 */
@Composable
private fun PaseQr(
    o: OrdenGuardada, datos: PasesOrden, pase: Pase, n: Int, total: Int, ventana: Long, reloj: LongState, ladoQr: Dp, cabecera: Dp,
    modifier: Modifier, alTocar: Modifier,
) {
    val matriz = remember(pase.ticketId, pase.eventId, pase.key, ventana) {
        QrDinamico.payload(pase, ventana)?.let { runCatching { matrizQr(it) }.getOrNull() }
    }
    // Un cartel con letras no aguanta texto encima: el nombre baja a la placa blanca. Foto o color de marca, sí.
    val cli = LocalClienteApp.current(o)
    val titularSobre = !(o.host == cli.host && cli.portada != null) || cli.portadaEsFoto
    val titulo = datos.eventTitle ?: o.titulo
    val fecha = listOfNotNull(
        o.iniciaEn?.takeIf { o.termina == null || !fechasPase(o).contains(" – ") }?.let(o.reloj::corta) ?: fechasPase(o).ifBlank { null },
        o.detalle?.sede?.ifBlank { null },
    ).joinToString(" · ")
    val dens = LocalDensity.current
    var altoArriba by remember { mutableIntStateOf(0) }
    val forma = remember(altoArriba) { FormaPase(Medidas.radioPase, 11.dp, altoArriba.toFloat()) }
    Column(modifier.fillMaxWidth().shadow(14.dp, forma, ambientColor = Color.Black.copy(alpha = 0.3f), spotColor = Color.Black.copy(alpha = 0.3f)).clip(forma).background(Color.White).then(alTocar)) {
        Column(Modifier.onSizeChanged { altoArriba = it.height - with(dens) { 1.dp.roundToPx() } }, horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth().height(cabecera)) {
                FondoEvento(o, Modifier.matchParentSize())
                if (titularSobre) {
                    Box(Modifier.matchParentSize().background(Brush.verticalGradient(0.1f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.8f))))
                    Column(Modifier.align(Alignment.BottomStart).padding(Medidas.l)) { TituloPase(titulo, fecha, Color.White, Color.White.copy(alpha = 0.92f)) }
                }
            }
            if (!titularSobre) Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.l).padding(top = Medidas.m)) { TituloPase(titulo, fecha, TintaPase, TintaPaseSuave) }
            Spacer(Modifier.height(Medidas.m))
            Box(
                Modifier.size(ladoQr).semantics { contentDescription = if (pase.usado) "Acceso $n de $total, ya usado" else "Código QR dinámico del acceso $n de $total, válido" },
                contentAlignment = Alignment.Center,
            ) {
                if (matriz != null) {
                    CodigoQr(matriz, Modifier.fillMaxSize().graphicsLayer { alpha = if (pase.usado) 0.12f else 1f })
                } else {
                    Text("No pudimos dibujar este QR. Reintenta con señal.", style = MaterialTheme.typography.bodyMedium, color = RojoPase, textAlign = TextAlign.Center)
                }
                if (pase.usado) {
                    Text(
                        "USADO", style = MaterialTheme.typography.displaySmall.copy(textDecoration = TextDecoration.LineThrough), color = RojoPase,
                        modifier = Modifier.graphicsLayer { rotationZ = -12f },
                    )
                }
            }
            Spacer(Modifier.height(Medidas.s))
            if (pase.usado) Text("Este acceso ya entró.", style = MaterialTheme.typography.bodyMedium, color = TintaPaseSuave) else RenovacionQr(datos, reloj)
            Spacer(Modifier.height(Medidas.m))
            Perforacion(TintaPase.copy(alpha = 0.25f), Modifier.padding(horizontal = Medidas.xl))
        }
        val campos = buildList {
            pase.section?.takeIf { it.isNotBlank() }?.let { add("Zona" to it) }
            pase.row?.takeIf { it.isNotBlank() }?.let { add("Fila" to it) }
            pase.seatNumber?.takeIf { it.isNotBlank() }?.let { add("Lugar" to it) }
            if (isEmpty()) add("Zona" to "Entrada general")
            if (total > 1) add("Boleto" to "$n de $total")
        }
        Row(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen, vertical = Medidas.l), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
            campos.forEach { (t, v) ->
                Column(Modifier.weight(if (v.length > 12) 2f else 1f).semantics(mergeDescendants = true) { }) {
                    Etiqueta(t, color = TintaPaseSuave)
                    Text(
                        v, maxLines = 2, overflow = TextOverflow.Ellipsis, color = TintaPase,
                        style = MaterialTheme.typography.titleMedium.copy(textDecoration = if (pase.usado && t != "Boleto") TextDecoration.LineThrough else null),
                    )
                }
            }
        }
    }
}

@Composable
private fun TituloPase(titulo: String, fecha: String, tinta: Color, segunda: Color) {
    Text(titulo, style = MaterialTheme.typography.headlineSmall, color = tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
    if (fecha.isNotBlank()) Text(fechaSinRomper(fecha), style = MaterialTheme.typography.bodyMedium, color = segunda, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** «Se renueva solo · funciona sin señal» y un anillo que se vacía hasta el próximo cambio: el QR está vivo, una captura no sirve. */
@Composable
private fun RenovacionQr(datos: PasesOrden, reloj: LongState) {
    Row(
        Modifier.padding(horizontal = Medidas.l).semantics(mergeDescendants = true) {
            contentDescription = "Código vivo. Se renueva solo cada ${datos.rotacion} segundos y funciona sin señal."
        },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(18.dp)) {
            val avance = QrDinamico.dentroDeVentana(datos.horaServidor(reloj.longValue), datos.rotacion) / (datos.rotacion * 1000f)
            val trazo = 2.5.dp.toPx()
            val lado = size.minDimension - trazo
            drawCircle(TintaPase.copy(alpha = 0.12f), radius = lado / 2f, style = Stroke(trazo))
            drawArc(
                VerdePase, startAngle = -90f, sweepAngle = 360f * (1f - avance), useCenter = false,
                topLeft = Offset(trazo / 2f, trazo / 2f), size = Size(lado, lado), style = Stroke(trazo, cap = StrokeCap.Round),
            )
        }
        Spacer(Modifier.width(Medidas.s))
        Text("Se renueva solo · funciona sin señal", style = MaterialTheme.typography.bodySmall, color = TintaPaseSuave)
    }
}

/** QR dibujado módulo por módulo, con celdas de píxeles enteros (nítido a cualquier tamaño), negro sobre blanco. */
@Composable
private fun CodigoQr(m: BitMatrix, modifier: Modifier = Modifier) {
    Canvas(modifier.background(Color.White)) {
        val n = m.width
        if (n <= 0) return@Canvas
        val celda = kotlin.math.floor(minOf(size.width, size.height) / n)
        if (celda <= 0f) return@Canvas
        val lado = celda * n
        val x0 = kotlin.math.floor((size.width - lado) / 2f)
        val y0 = kotlin.math.floor((size.height - lado) / 2f)
        for (y in 0 until m.height) {
            var x = 0
            while (x < n) {
                if (m.get(x, y)) {
                    val inicio = x
                    while (x < n && m.get(x, y)) x++
                    drawRect(Color.Black, topLeft = Offset(x0 + inicio * celda, y0 + y * celda), size = Size((x - inicio) * celda, celda))
                } else {
                    x++
                }
            }
        }
    }
}

/** Matriz del QR con 2 módulos de margen; la placa blanca del pase completa la zona de silencio, también en oscuro. */
private fun matrizQr(texto: String): BitMatrix =
    QRCodeWriter().encode(
        texto, BarcodeFormat.QR_CODE, 0, 0,
        mapOf(EncodeHintType.MARGIN to 2, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M),
    )
