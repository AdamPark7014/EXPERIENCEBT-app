package mx.experiencebt.boletos.ui.wallet

import androidx.compose.material.icons.automirrored.outlined.Send
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.BuildConfig
import android.app.Activity
import android.content.ClipboardManager
import android.content.Context
import android.view.WindowManager
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.PhonelinkRing
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.Receipt
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.colorProfundo
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.material.icons.outlined.History
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.MarcaEbt
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.Perforacion
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.Tono
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.bordeCromo
import mx.experiencebt.boletos.ui.components.fechaPase
import mx.experiencebt.boletos.ui.components.movimientoReducido
import mx.experiencebt.boletos.ui.theme.Cromo
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.theme.PaletaOscura
import mx.experiencebt.boletos.ui.theme.TemaPaleta
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Lo del cliente de esta app que pinta un pase sin red: su host, la foto de su evento principal y sus fechas. */
data class ClienteApp(val host: String = "", val portada: String? = null, val fechas: String = "")

val LocalClienteApp = staticCompositionLocalOf { ClienteApp() }

/** «22 abr – 9 may, 2027»: las fechas guardadas con la orden o, si es del cliente de la app, las de su evento. */
@Composable
internal fun fechasPase(o: OrdenGuardada): String {
    val cli = LocalClienteApp.current
    val propias = o.fechas
    if (o.host != cli.host) return propias
    // Una orden vieja sin fecha de cierre diría «22 abr, 2027» en un evento de 18 días: mandan las del evento.
    return if (propias.isBlank() || (o.termina == null && cli.fechas.startsWith(propias.substringBefore(",") + " –"))) cli.fechas else propias
}

/** Cabecera del pase: la foto del evento si es del cliente de la app; si no, la superficie plana de su marca. */
@Composable
internal fun FondoEvento(o: OrdenGuardada, modifier: Modifier = Modifier) {
    val cli = LocalClienteApp.current
    Box(modifier.background(colorProfundo(o))) {
        if (o.host == cli.host && cli.portada != null) ImagenCliente(cli.portada, null, Modifier.matchParentSize(), respaldo = {})
    }
}

@Composable
internal fun ConClienteApp(modelo: AppModelo, content: @Composable () -> Unit) {
    val c = modelo.catalogo
    CompositionLocalProvider(LocalClienteApp provides ClienteApp(modelo.hostCliente, c.portada, c.fechas), content = content)
}

/**
 * Mis boletos: título grande con «Agregar» como botón de texto, un pase tipo Wallet por orden (foto, nombre en cromo,
 * fecha en mono, accesos y estado del QR) y, debajo, la lista agrupada «Para el día de la feria».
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
    var verPasados by rememberSaveable { mutableStateOf(false) }
    // Ronda 9 §1.8: «Próximos» agrupados por evento (el más cercano arriba) y «Pasados» plegado.
    val ahora = remember(ordenes) { System.currentTimeMillis() }
    val (pasadas, proximas) = remember(ordenes, ahora) { ordenes.partition { it.pasada(ahora) } }
    val proximasOrdenadas = remember(proximas) {
        proximas.groupBy { it.host + "|" + (it.eventoSlug ?: it.titulo) }.values
            .sortedBy { g -> g.minOf { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE } }
            .flatten()
    }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.xl),
    ) {
        item {
            TituloGrande(
                "Mis boletos",
                Modifier.statusBarsPadding(),
                accion = {
                    if (ordenes.isNotEmpty()) {
                        // Con letra grande o en teléfono de 360 dp, «+ Agregar» con texto empujaba el título a dos
                        // renglones: ahí queda solo el «+» (48 dp) con su nombre para el lector de pantalla.
                        val compacto = LocalDensity.current.fontScale > 1.15f || LocalConfiguration.current.screenWidthDp < 380
                        if (compacto) {
                            IconButton(onClick = { agregar = true }, modifier = Modifier.semantics { contentDescription = "Agregar boleto" }) {
                                Icon(Icons.Outlined.Add, null, tint = p.texto)
                            }
                        } else {
                            BotonTexto("Agregar", onClick = { agregar = true }, icono = Icons.Outlined.Add)
                        }
                    }
                },
            )
        }

        if (ordenes.isEmpty()) {
            item { Vacio(irABoletos, agregar = { agregar = true }, recuperar = abrirRecuperar, cuenta = abrirCuenta.takeIf { sesion == null }) }
        } else {
            if (pasadas.isNotEmpty() && proximasOrdenadas.isNotEmpty()) {
                item { Etiqueta("Próximos", Modifier.padding(start = Medidas.l, bottom = Medidas.s).semantics { heading() }) }
            }
            items(proximasOrdenadas, key = { it.publicId }) { o ->
                Box(Modifier.padding(bottom = Medidas.l)) {
                    PaseOrden(o, abrir = { abrir(o.publicId) }, detalles = { abrirDetalle(o.publicId) }, copiarFolio = {
                        Acciones.copiar(ctx, "Folio", o.publicId)
                        modelo.avisar("Folio copiado")
                    })
                }
            }
            if (pasadas.isNotEmpty()) {
                item {
                    Grupo(Modifier.padding(bottom = Medidas.l)) {
                        Fila(
                            "Pasados", icono = Icons.Outlined.History,
                            subtitulo = if (pasadas.size == 1) "1 compra de un evento que ya pasó" else "${pasadas.size} compras de eventos que ya pasaron",
                            chevron = true, onClick = { verPasados = !verPasados },
                        )
                    }
                }
                if (verPasados) {
                    items(pasadas.sortedByDescending { it.iniciaEn?.toEpochMilli() ?: 0L }, key = { it.publicId }) { o ->
                        Box(Modifier.padding(bottom = Medidas.l)) {
                            PaseOrden(o, abrir = { abrir(o.publicId) }, detalles = { abrirDetalle(o.publicId) }, copiarFolio = {
                                Acciones.copiar(ctx, "Folio", o.publicId)
                                modelo.avisar("Folio copiado")
                            })
                        }
                    }
                }
            }
            item {
                Grupo(
                    Modifier.padding(top = Medidas.l),
                    encabezado = if (modelo.hostCliente == Catalogo.HOST_FERIA) "Para el día de la feria" else "Para el día del evento",
                    pie = "Tus QR quedan guardados en este teléfono y se abren sin señal.",
                ) {
                    val c = modelo.catalogo
                    Fila("Cómo llegar", icono = Icons.Outlined.Place, subtitulo = c.sede, chevron = true, onClick = irAInfo)
                    Fila(
                        "Agregar otro boleto", icono = Icons.Outlined.ContentPaste, subtitulo = "Pega el enlace de tu correo",
                        chevron = true, divisor = true, onClick = { agregar = true },
                    )
                    Fila(
                        "Recuperar mis boletos", icono = Icons.Outlined.MarkEmailRead, subtitulo = "Te reenviamos los enlaces a tu correo",
                        chevron = true, divisor = true, onClick = abrirRecuperar,
                    )
                    Fila(
                        if (sesion == null) "Tus boletos en cualquier teléfono" else "Tu cuenta",
                        icono = Icons.Outlined.PhonelinkRing,
                        subtitulo = sesion?.correo ?: "Entra o crea tu cuenta",
                        chevron = true, divisor = true, onClick = abrirCuenta,
                    )
                    Fila(
                        "En la puerta", icono = Icons.Outlined.LightMode,
                        subtitulo = "Abre tu boleto: el brillo sube solo para el lector", divisor = true,
                    )
                }
            }
        }
    }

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
            "Al comprar, tu QR queda guardado en este teléfono y entra sin señal en la puerta.",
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
private fun PaseOrden(o: OrdenGuardada, abrir: () -> Unit, detalles: () -> Unit, copiarFolio: () -> Unit) =
    TopeLetra(1.15f) { PaseOrdenContenido(o, abrir, detalles, copiarFolio) }

/** El pase de la orden: foto y, debajo, nombre, fecha, boletos y el estado del QR. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PaseOrdenContenido(o: OrdenGuardada, abrir: () -> Unit, detalles: () -> Unit, copiarFolio: () -> Unit) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(Medidas.radioPase)
    var menu by remember { mutableStateOf(false) }
    Column(
        Modifier
            .fillMaxWidth()
            .shadow(if (p.oscuro) 0.dp else 12.dp, forma, spotColor = Color.Black.copy(alpha = 0.18f))
            .clip(forma)
            .background(p.superficie)
            .clickable(onClickLabel = "Abrir el código QR", onClick = abrir),
    ) {
        FondoEvento(o, Modifier.fillMaxWidth().height(132.dp))
        Column(Modifier.fillMaxWidth().padding(start = Medidas.l, end = Medidas.l, top = Medidas.l), verticalArrangement = Arrangement.spacedBy(Medidas.xs)) {
            Text(o.titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto)
            fechasPase(o).takeIf { it.isNotBlank() }?.let { Text(it, style = Dato.chico, color = p.apagado) }
        }
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Accesos y estado en un renglón que baja entero si no cabe (teléfono de 360 dp, letra grande), sin
            // empujar el menú «…» fuera de la tarjeta.
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(Medidas.s),
                verticalArrangement = Arrangement.spacedBy(Medidas.xs),
            ) {
                // Pagada pero sin pases descargados: accesos es 0; no se muestra la cuenta.
                if (o.pagada && o.accesos > 0) {
                    Text(
                        if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos",
                        style = MaterialTheme.typography.titleMedium, color = p.texto,
                        modifier = Modifier.align(Alignment.CenterVertically),
                    )
                }
                PastillaSituacion(o)
            }
            // Menú «…» de la tarjeta: detalle de la compra (recibo) y copiar folio.
            if (!o.recibida) Box {
                IconButton(onClick = { menu = true }, modifier = Modifier.semantics { contentDescription = "Más opciones de esta compra" }) {
                    Icon(Icons.Outlined.MoreVert, null, tint = p.apagado)
                }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = p.superficie) {
                    DropdownMenuItem(
                        text = { Text("Detalles de la compra", color = p.texto) },
                        leadingIcon = { Icon(Icons.Outlined.Receipt, null, tint = p.texto) },
                        onClick = { menu = false; detalles() },
                    )
                    DropdownMenuItem(
                        text = { Text("Copiar folio", color = p.texto) },
                        leadingIcon = { Icon(Icons.Outlined.ContentCopy, null, tint = p.texto) },
                        onClick = { menu = false; copiarFolio() },
                    )
                }
            }
        }
    }
}

@Composable
private fun HojaAgregar(modelo: AppModelo, cerrar: () -> Unit, recuperar: () -> Unit) {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().imePadding().padding(bottom = Medidas.l)) {
        Text("Agregar desde tu correo", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(Medidas.xs))
        Text(
            "Pega el enlace «Ver mis boletos» del correo de compra. Si abres ese enlace en este teléfono, el boleto se agrega solo.",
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
    TemaPaleta(PaletaOscura) {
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
    DisposableEffect(Unit) {
        val w = (ctx as? Activity)?.window
        val antes = w?.attributes?.screenBrightness
        w?.attributes = w?.attributes?.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL }
        w?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val barras = w?.let { androidx.core.view.WindowCompat.getInsetsController(it, it.decorView) }
        val claras = barras?.isAppearanceLightStatusBars
        barras?.isAppearanceLightStatusBars = false
        barras?.isAppearanceLightNavigationBars = false
        onDispose {
            if (barras != null && claras != null) {
                barras.isAppearanceLightStatusBars = claras
                barras.isAppearanceLightNavigationBars = claras
            }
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
    if (transferir) HojaTransferir(modelo, o, cerrar = { transferir = false }, abrirCuenta = abrirCuenta)

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        FondoEvento(o, Modifier.matchParentSize().blur(40.dp).graphicsLayer { alpha = 0.4f })
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.3f), Color.Black.copy(alpha = 0.9f)))))
        BoxWithConstraints(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            // Alto útil (sin barras del sistema): el QR se dimensiona para que el pase entero quepa sin desplazar.
            val altoUtil = maxHeight
            val anchoUtil = maxWidth
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                Row(
                    Modifier.fillMaxWidth().height(BarraBoleto).padding(horizontal = Medidas.xs),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Cerrar boleto" }) {
                        Icon(Icons.Outlined.Close, null, tint = p.texto)
                    }
                    Spacer(Modifier.weight(1f))
                    if (o.qrListo) {
                        BotonTexto("Transferir", onClick = { transferir = true }, icono = Icons.AutoMirrored.Outlined.Send)
                    }
                    if (!o.recibida) {
                        IconButton(onClick = detalles, modifier = Modifier.semantics { contentDescription = "Detalles de la compra" }) {
                            Icon(Icons.Outlined.Receipt, null, tint = p.texto)
                        }
                    }
                    IconButton(onClick = { confirmarQuitar = true }, modifier = Modifier.semantics { contentDescription = "Quitar de este teléfono" }) {
                        Icon(Icons.Outlined.DeleteOutline, null, tint = p.apagado)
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
                        Icons.Outlined.Schedule, "Tu pago no se confirmó",
                        "Si se hizo un cargo, se refleja en minutos. Actualiza para revisar.",
                        detalle = fallo?.message, primario = "Actualizar", alPrimario = actualizar, cargando = trabajando,
                        terciario = "Quitar de este teléfono", alTerciario = pedirQuitar,
                    )
                    Situacion.NO_COMPLETADA -> EstadoBoleto(
                        Icons.Outlined.Block, "No se completó el pago",
                        "No se hizo ningún cargo. Puedes intentarlo de nuevo.",
                        primario = "Comprar de nuevo", alPrimario = comprarDeNuevo,
                        terciario = "Quitar de este teléfono", alTerciario = pedirQuitar,
                    )
                    Situacion.REQUIERE_ATENCION -> EstadoBoleto(
                        Icons.Outlined.ErrorOutline, "Tu pago llegó cuando ya no había lugar",
                        "Te contactaremos para devolverlo. Ten a la mano tu folio ${o.publicId}.",
                        tinta = p.error,
                        secundario = "Actualizar", alSecundario = actualizar, cargando = trabajando,
                        extra = {
                            Grupo(Modifier.padding(top = Medidas.l), encabezado = "Ayuda con esta compra") {
                                FilasContacto(modelo.catalogo, o.publicId)
                            }
                        },
                    )
                    Situacion.REEMBOLSADA -> EstadoBoleto(
                        Icons.Outlined.CurrencyExchange, "Esta compra fue reembolsada",
                        "Sus accesos ya no entran. Si tienes dudas, revisa el detalle de la compra.",
                        secundario = "Ver detalle", alSecundario = detalles,
                        terciario = "Quitar de este teléfono", alTerciario = pedirQuitar,
                    )
                    Situacion.PAGADA, Situacion.REEMBOLSO_PARCIAL -> when {
                        datos == null && o.enlaceVencido -> EstadoBoleto(
                            Icons.Outlined.LinkOff, "Enlace vencido", vencido,
                            primario = "Recuperar mis boletos", alPrimario = recuperar,
                        )
                        datos == null -> EstadoBoleto(
                            Icons.Outlined.CloudOff, "Conéctate una vez para activar tu QR",
                            "Tu QR es dinámico: cambia cada 15 s y lo firma este teléfono. Lo descargamos una sola vez con señal; " +
                                "después funciona sin señal en la puerta.",
                            detalle = fallo?.message,
                            primario = "Reintentar", alPrimario = { modelo.refrescarPases(o.publicId) }, cargando = trabajando,
                            iconoPrimario = Icons.Outlined.Refresh,
                        )
                        datos.pases.isEmpty() -> EstadoBoleto(
                            Icons.Outlined.QrCode2,
                            if (o.pago == EstadoPago.REEMBOLSO_PARCIAL) "No quedan accesos vigentes" else "No hay boletos en esta compra",
                            if (o.pago == EstadoPago.REEMBOLSO_PARCIAL) "Los accesos reembolsados ya no entran." else "Si los transferiste, ya los tiene la otra persona. Si acabas de pagar, espera unos segundos e inténtalo de nuevo.",
                            primario = "Reintentar", alPrimario = { modelo.refrescarPases(o.publicId) }, cargando = trabajando,
                            iconoPrimario = Icons.Outlined.Refresh,
                        )
                        else -> Pases(
                            o, datos, sinSenal = fallo?.sinRed == true, altoUtil = altoUtil - BarraBoleto, anchoUtil = anchoUtil,
                            vencido = if (o.enlaceVencido) vencido else null, recuperar = recuperar,
                        )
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
                    Text("¿Quitar de este teléfono?", style = MaterialTheme.typography.headlineSmall, color = p.texto)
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
                    BotonTonal("Quitar de este teléfono", onClick = quitar, colorTexto = p.error, modifier = Modifier.fillMaxWidth())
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
            .background(p.superficie)
            .padding(Medidas.xl),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        IconoCirculo(icono, lado = 64.dp, tinta = tinta)
        Spacer(Modifier.height(Medidas.l))
        Text(
            titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center,
            modifier = Modifier.semantics { heading() },
        )
        Spacer(Modifier.height(Medidas.s))
        Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.Center)
        if (detalle != null) {
            Spacer(Modifier.height(Medidas.s))
            Text(detalle, style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center)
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

/** Alto de la barra de arriba del boleto (cerrar y quitar). */
private val BarraBoleto = 56.dp

/**
 * Lo que ocupa el pase fuera del QR, con la letra topada a 1.15×: cabecera con foto, renglón de acceso, reloj, barra,
 * perforación y folio, con sus rellenos. Sirve para dar al QR todo el alto que sobra y que el pase quepa entero.
 */
private val PaseSinQr = 312.dp

/** El QR nunca baja de aquí (canon: ≥ 240 dp; 232 deja aire en 360×640 sin perder lectura en el torniquete). */
private val QrMinimo = 232.dp

/** Paginador de accesos con el reloj compartido: todos los pases cambian en el mismo instante. */
@Composable
private fun Pases(
    o: OrdenGuardada,
    datos: PasesOrden,
    sinSenal: Boolean,
    altoUtil: Dp,
    anchoUtil: Dp,
    vencido: String? = null,
    recuperar: () -> Unit = {},
) {
    val p = LocalPaleta.current
    var ahora by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            ahora = System.currentTimeMillis()
            delay(200)
        }
    }
    val total = datos.pases.size
    val pager = rememberPagerState { total }
    // Cabecera más baja en pantallas cortas; el QR toma el resto del alto, sin pasar del ancho del pase.
    val corta = altoUtil < 640.dp
    val cabecera = if (corta) 40.dp else 72.dp
    val anchoPase = minOf(anchoUtil - Medidas.margen * 2, AnchoPase)
    val qrPorAncho = anchoPase - Medidas.margen * 2
    val qrPorAlto = altoUtil - PaseSinQr - cabecera
    val ladoQr = minOf(qrPorAncho, maxOf(QrMinimo, qrPorAlto))
    // En tableta el pase queda al centro de la pantalla, no pegado arriba con media pantalla vacía debajo.
    Column(
        Modifier.fillMaxWidth().heightIn(min = altoUtil),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        HorizontalPager(pager, contentPadding = PaddingValues(horizontal = Medidas.margen), pageSpacing = Medidas.m) { i ->
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                PaseQr(o, datos, datos.pases[i], i + 1, total, ahora, ladoQr, cabecera, Modifier.widthIn(max = AnchoPase))
            }
        }
        if (total > 1) {
            Row(Modifier.fillMaxWidth().padding(top = Medidas.l), horizontalArrangement = Arrangement.Center) {
                repeat(total) { i ->
                    val activa = i == pager.currentPage
                    Box(
                        Modifier.padding(Medidas.xs).size(if (activa) 20.dp else 8.dp, 8.dp).clip(CircleShape)
                            .background(if (activa) p.texto else p.superficie2),
                    )
                }
            }
        }
        // Ayuda del mismo ancho que el pase y centrada: en tableta corría a todo lo ancho, desalineada del pase.
        Column(
            Modifier.widthIn(max = AnchoPase).fillMaxWidth().padding(horizontal = Medidas.margen, vertical = Medidas.xl),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (vencido != null) {
                // La llave venció: el QR guardado sigue entrando, pero «Usado» y los cambios ya no llegan.
                Text(vencido, style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center)
                BotonTexto("Recuperar mis boletos", onClick = recuperar)
                Spacer(Modifier.height(Medidas.s))
            } else if (sinSenal) {
                Text(
                    "Sin señal: usando la copia guardada en este teléfono.",
                    style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(Medidas.s))
            }
            Text(
                "Funciona sin señal. No sirven capturas: el código cambia cada ${datos.rotacion} s.",
                style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.Center,
            )
        }
    }
}

/** Ancho máximo del pase (tableta y horizontal). */
private val AnchoPase = 440.dp

private val TintaPase = Color(0xFF07080A)
private val TintaPaseSuave = Color(0xFF4F5661)
private val VerdePase = Color(0xFF0B7A4B)
private val RojoPase = Color(0xFFB3261E)

@Composable
private fun PaseQr(
    o: OrdenGuardada, datos: PasesOrden, pase: Pase, n: Int, total: Int, ahora: Long, ladoQr: Dp, cabecera: Dp,
    modifier: Modifier = Modifier,
) = TopeLetra(1.15f) { PaseQrContenido(o, datos, pase, n, total, ahora, ladoQr, cabecera, modifier) }

/** El pase: foto, nombre y fecha, QR grande en placa blanca, reloj en vivo, folio y orden en mono. */
@Composable
private fun PaseQrContenido(
    o: OrdenGuardada, datos: PasesOrden, pase: Pase, n: Int, total: Int, ahora: Long, ladoQr: Dp, cabecera: Dp, modifier: Modifier,
) {
    val servidor = datos.horaServidor(ahora)
    val rotacion = datos.rotacion
    val ventana = QrDinamico.ventana(servidor, rotacion)
    val matriz = remember(pase.ticketId, pase.eventId, pase.key, ventana) {
        QrDinamico.payload(pase, ventana)?.let { runCatching { matrizQr(it) }.getOrNull() }
    }
    val forma = RoundedCornerShape(Medidas.radioPase)
    val lugar = pase.lugar ?: "Entrada general"
    Column(modifier.fillMaxWidth().shadow(24.dp, forma).clip(forma).background(Color.White)) {
        FondoEvento(o, Modifier.fillMaxWidth().height(cabecera))
        Column(Modifier.fillMaxWidth().padding(Medidas.margen), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                datos.eventTitle ?: o.titulo, maxLines = 1, overflow = TextOverflow.Ellipsis,
                style = MaterialTheme.typography.headlineSmall, color = TintaPase, modifier = Modifier.fillMaxWidth(),
            )
            fechasPase(o).takeIf { it.isNotBlank() }?.let {
                Text(it, style = Dato.chico, color = TintaPaseSuave, modifier = Modifier.fillMaxWidth())
            }
            Spacer(Modifier.height(Medidas.m))
            // Un solo renglón de encabezado, como el pase de Wallet: tipo y número de acceso a la izquierda, estado a
            // la derecha (antes «Válido» iba en un renglón propio y empujaba el folio fuera de la pantalla).
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        lugar, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.titleMedium.copy(textDecoration = if (pase.usado) TextDecoration.LineThrough else null),
                        color = TintaPase,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text("Boleto $n de $total", style = Dato.chico, color = TintaPaseSuave, maxLines = 1)
                }
                Spacer(Modifier.width(Medidas.s))
                EstadoPase(pase.usado)
            }
            Spacer(Modifier.height(Medidas.l))
            Box(
                Modifier
                    .size(ladoQr)
                    .semantics {
                        contentDescription = if (pase.usado) "Acceso $n de $total, ya usado" else "Código QR dinámico del acceso $n de $total, válido"
                    },
                contentAlignment = Alignment.Center,
            ) {
                if (matriz != null) {
                    CodigoQr(matriz, Modifier.fillMaxSize().graphicsLayer { alpha = if (pase.usado) 0.12f else 1f })
                } else {
                    Text("No pudimos dibujar este QR. Reintenta con señal.", style = MaterialTheme.typography.bodyMedium, color = RojoPase, textAlign = TextAlign.Center)
                }
                if (pase.usado) {
                    Text(
                        "USADO",
                        style = MaterialTheme.typography.displaySmall.copy(textDecoration = TextDecoration.LineThrough),
                        color = RojoPase,
                        modifier = Modifier.graphicsLayer { rotationZ = -12f },
                    )
                }
            }
            Spacer(Modifier.height(Medidas.l))
            if (!pase.usado) {
                RelojVivo(servidor, rotacion)
                Spacer(Modifier.height(Medidas.l))
            }
            Perforacion(TintaPase.copy(alpha = 0.25f))
            Spacer(Modifier.height(Medidas.l))
            Row(Modifier.fillMaxWidth()) {
                DatoPase("Folio", pase.ticketId.takeLast(8).uppercase(), Modifier.weight(1f))
                if (!o.recibida) DatoPase("Orden", o.publicId, Modifier.weight(1f), alFinal = true)
            }
        }
    }
}

/** «Válido» en verde o «Usado» en rojo, sobre la placa blanca del pase. */
@Composable
private fun EstadoPase(usado: Boolean) {
    val color = if (usado) RojoPase else VerdePase
    Text(
        if (usado) "Usado" else "Válido",
        style = MaterialTheme.typography.labelMedium.copy(textDecoration = if (usado) TextDecoration.LineThrough else null),
        color = color,
        modifier = Modifier.clip(CircleShape).background(color.copy(alpha = 0.10f)).padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

@Composable
private fun DatoPase(etiqueta: String, valor: String, modifier: Modifier = Modifier, alFinal: Boolean = false) {
    Column(modifier, horizontalAlignment = if (alFinal) Alignment.End else Alignment.Start) {
        Etiqueta(etiqueta, color = TintaPaseSuave)
        Text(valor, style = Dato.chico, color = TintaPase, maxLines = 1)
    }
}

private val formatoHora: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm:ss")

/**
 * Reloj con segundos (hora del servidor) y la barra que se vacía hasta el próximo cambio: muestra que el QR está
 * vivo y que una captura no sirve.
 */
@Composable
private fun RelojVivo(servidor: Long, rotacion: Int) {
    val rotMs = rotacion * 1000L
    val dentro = QrDinamico.dentroDeVentana(servidor, rotacion)
    val faltan = ((rotMs - dentro + 999) / 1000).coerceAtLeast(1)
    val avance = dentro.toFloat() / rotMs.toFloat()
    val hora = Instant.ofEpochMilli(servidor).atZone(ZoneId.systemDefault()).format(formatoHora)
    val quieto = movimientoReducido()
    val pulso = rememberInfiniteTransition(label = "vivo")
    val alfa by pulso.animateFloat(1f, 0.25f, infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Reverse), label = "punto")
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(8.dp).graphicsLayer { alpha = if (quieto) 1f else alfa }.clip(CircleShape).background(VerdePase))
            Spacer(Modifier.width(Medidas.s))
            Text(hora, style = Dato.medio, color = TintaPase, modifier = Modifier.weight(1f))
            Text("Cambia en $faltan s", style = Dato.chico, color = TintaPaseSuave)
        }
        Spacer(Modifier.height(Medidas.s))
        Box(Modifier.fillMaxWidth().height(4.dp).clip(CircleShape).background(TintaPase.copy(alpha = 0.10f))) {
            Box(Modifier.fillMaxWidth(1f - avance).height(4.dp).clip(CircleShape).background(TintaPase))
        }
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
