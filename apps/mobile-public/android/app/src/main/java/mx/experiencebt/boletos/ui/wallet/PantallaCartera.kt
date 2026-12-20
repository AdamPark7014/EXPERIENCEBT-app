package mx.experiencebt.boletos.ui.wallet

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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Pase
import mx.experiencebt.boletos.data.PasesOrden
import mx.experiencebt.boletos.data.QrDinamico
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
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
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * Mis boletos: título grande con «Agregar» como botón de texto, un pase tipo Wallet por orden (foto, nombre en cromo,
 * fecha en mono, accesos y estado del QR) y, debajo, la lista agrupada «Para el día de la feria».
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaCartera(modelo: AppModelo, abrir: (String) -> Unit, irABoletos: () -> Unit, irAInfo: () -> Unit) {
    val p = LocalPaleta.current
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    var agregar by rememberSaveable { mutableStateOf(false) }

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
            item { Vacio(irABoletos) { agregar = true } }
        } else {
            items(ordenes, key = { it.publicId }) { o ->
                Box(Modifier.padding(bottom = Medidas.l)) { PaseOrden(o) { abrir(o.publicId) } }
            }
            item {
                Grupo(
                    Modifier.padding(top = Medidas.l),
                    encabezado = "Para el día de la feria",
                    pie = "Tus QR quedan guardados en este teléfono y se abren sin señal.",
                ) {
                    val c = modelo.catalogo
                    Fila("Cómo llegar", icono = Icons.Outlined.Place, subtitulo = c.sede, chevron = true, onClick = irAInfo)
                    Fila(
                        "Agregar otro boleto", icono = Icons.Outlined.ContentPaste, subtitulo = "Pega el enlace de tu correo",
                        chevron = true, divisor = true, onClick = { agregar = true },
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
        ModalBottomSheet(onDismissRequest = { agregar = false }, containerColor = p.superficie) {
            HojaAgregar(modelo) { agregar = false }
        }
    }
}

@Composable
private fun Vacio(irABoletos: () -> Unit, agregar: () -> Unit) {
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
    }
}

@Composable
private fun PaseOrden(o: OrdenGuardada, abrir: () -> Unit) = TopeLetra(1.15f) { PaseOrdenContenido(o, abrir) }

/** El pase de la orden, tipo Wallet: foto, nombre en cromo, fecha en mono, accesos y el estado del QR. */
@Composable
private fun PaseOrdenContenido(o: OrdenGuardada, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(Medidas.radioPase)
    val usados = o.pases?.pases?.count { it.usado } ?: 0
    Column(
        Modifier
            .fillMaxWidth()
            .shadow(if (p.oscuro) 0.dp else 12.dp, forma, spotColor = Color.Black.copy(alpha = 0.18f))
            .clip(forma)
            .background(p.superficie)
            .bordeCromo(Medidas.radioPase, 1.2.dp)
            .clickable(onClickLabel = "Abrir el código QR", onClick = abrir),
    ) {
        Box(Modifier.fillMaxWidth().height(156.dp)) {
            Image(painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f)))))
            Column(Modifier.align(Alignment.BottomStart).padding(Medidas.l)) {
                Text(o.evento?.fechas?.let(::fechaPase) ?: "BOLETO", style = Dato.etiqueta, color = Color.White.copy(alpha = 0.85f))
                Spacer(Modifier.height(Medidas.xs))
                Text(o.titulo, style = MaterialTheme.typography.headlineSmall.copy(brush = Cromo.brocha(600f, 120f)))
            }
        }
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Pagada pero sin pases descargados: accesos es 0; no se muestra la cuenta.
            if (o.pagada && o.accesos > 0) {
                Text(
                    if (o.accesos == 1) "1 acceso" else "${o.accesos} accesos",
                    style = MaterialTheme.typography.titleMedium, color = p.texto,
                )
                Spacer(Modifier.width(Medidas.s))
            }
            when {
                !o.pagada -> Pastilla("Confirmando pago", icono = Icons.Outlined.HourglassTop, tono = Tono.Aviso)
                o.qrListo && usados == o.accesos -> Pastilla("Usado", tono = Tono.Neutro)
                o.qrListo -> Pastilla("QR dinámico listo", icono = Icons.Outlined.QrCode2, tono = Tono.Exito)
                else -> Pastilla("Sin descargar", icono = Icons.Outlined.CloudOff, tono = Tono.Neutro)
            }
            Spacer(Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
        }
    }
}

@Composable
private fun HojaAgregar(modelo: AppModelo, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    var texto by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l)) {
        Text("Agregar desde tu correo", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(Medidas.xs))
        Text("Pega el enlace «Ver mis boletos» del correo de compra.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        Spacer(Modifier.height(Medidas.l))
        OutlinedTextField(
            value = texto, onValueChange = { texto = it; error = false }, label = { Text("Enlace del correo") },
            isError = error, supportingText = if (error) ({ Text("Ese enlace no es de un boleto de ExperienceBT") }) else null,
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
                focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
            ),
            shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(), maxLines = 3,
        )
        Spacer(Modifier.height(Medidas.s))
        BotonTonal("Pegar del portapapeles", onClick = {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            texto = cm.primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString().orEmpty()
        }, icono = Icons.Outlined.ContentPaste, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(Medidas.s))
        BotonPrimario("Agregar boleto", onClick = {
            if (modelo.agregarDesdeEnlace(texto)) {
                cerrar()
                modelo.avisar("Boleto agregado")
            } else {
                error = true
            }
        }, habilitado = texto.isNotBlank(), modifier = Modifier.fillMaxWidth())
    }
}

// --- Boleto abierto: QR dinámico ------------------------------------------------------------

/**
 * El boleto en pantalla completa, siempre en negro de sala: brillo al máximo, un pase por acceso con el QR dinámico
 * (cambia cada 15 s), reloj en vivo con segundos y la barra «Cambia en N s». Al abrir y al volver a primer plano
 * refresca los pases en segundo plano; sin señal usa la copia guardada.
 */
@Composable
fun PantallaBoleto(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, quitar: () -> Unit) {
    TemaPaleta(PaletaOscura) { PantallaBoletoContenido(modelo, o, cerrar, quitar) }
}

@Composable
private fun PantallaBoletoContenido(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, quitar: () -> Unit) {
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

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Image(
            painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop,
            modifier = Modifier.matchParentSize().blur(40.dp).graphicsLayer { alpha = 0.4f },
        )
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
                    IconButton(onClick = { confirmarQuitar = true }, modifier = Modifier.semantics { contentDescription = "Quitar de este teléfono" }) {
                        Icon(Icons.Outlined.DeleteOutline, null, tint = p.apagado)
                    }
                }

                when {
                    !o.pagada -> EstadoBoleto(
                        Icons.Outlined.HourglassTop, "Confirmando tu pago",
                        "Tu QR aparece aquí en cuanto se acredite el pago. Abre la app con señal para actualizar.",
                        detalle = fallo?.message,
                        trabajando = trabajando, reintentar = { modelo.refrescarPases(o.publicId) },
                    )
                    datos == null -> EstadoBoleto(
                        Icons.Outlined.CloudOff, "Conéctate una vez para activar tu QR",
                        "Tu QR es dinámico: cambia cada 15 s y lo firma este teléfono. Lo descargamos una sola vez con señal; " +
                            "después funciona sin señal en la puerta.",
                        detalle = fallo?.message,
                        trabajando = trabajando, reintentar = { modelo.refrescarPases(o.publicId) },
                    )
                    datos.pases.isEmpty() -> EstadoBoleto(
                        Icons.Outlined.QrCode2, "Aún no hay accesos en esta orden",
                        "Si acabas de pagar, espera unos segundos e inténtalo de nuevo.",
                        trabajando = trabajando, reintentar = { modelo.refrescarPases(o.publicId) },
                    )
                    else -> Pases(o, datos, sinSenal = fallo?.sinRed == true, altoUtil = altoUtil - BarraBoleto, anchoUtil = anchoUtil)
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
                        "El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo.",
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

/** Estado sin QR (pago por confirmar, pases nunca descargados): explica y ofrece reintentar. Nunca un QR viejo. */
@Composable
private fun EstadoBoleto(
    icono: ImageVector,
    titulo: String,
    texto: String,
    trabajando: Boolean,
    reintentar: () -> Unit,
    detalle: String? = null,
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
        IconoCirculo(icono, lado = 64.dp)
        Spacer(Modifier.height(Medidas.l))
        Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center)
        Spacer(Modifier.height(Medidas.s))
        Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, textAlign = TextAlign.Center)
        if (detalle != null) {
            Spacer(Modifier.height(Medidas.s))
            Text(detalle, style = MaterialTheme.typography.bodyMedium, color = p.aviso, textAlign = TextAlign.Center)
        }
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario("Reintentar", onClick = reintentar, cargando = trabajando, icono = Icons.Outlined.Refresh, modifier = Modifier.fillMaxWidth())
    }
}

/** Alto de la barra de arriba del boleto (cerrar y quitar). */
private val BarraBoleto = 56.dp

/**
 * Lo que ocupa el pase fuera del QR, con la letra topada a 1.15×: cabecera con foto, renglón de acceso, reloj, barra,
 * perforación y folio, con sus rellenos. Sirve para dar al QR todo el alto que sobra y que el pase quepa entero.
 */
private val PaseSinQr = 250.dp

/** El QR nunca baja de aquí (canon: ≥ 240 dp; 232 deja aire en 360×640 sin perder lectura en el torniquete). */
private val QrMinimo = 232.dp

/** Paginador de accesos con el reloj compartido: todos los pases cambian en el mismo instante. */
@Composable
private fun Pases(o: OrdenGuardada, datos: PasesOrden, sinSenal: Boolean, altoUtil: Dp, anchoUtil: Dp) {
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
    val cabecera = if (corta) 96.dp else 112.dp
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
            if (sinSenal) {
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

/** El pase: cabecera con foto y nombre en cromo, QR grande en placa blanca, reloj en vivo, folio y orden en mono. */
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
    Column(modifier.fillMaxWidth().shadow(24.dp, forma).clip(forma).background(Color.White).bordeCromo(Medidas.radioPase, 1.5.dp)) {
        Box(Modifier.fillMaxWidth().height(cabecera)) {
            Image(painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.15f), Color.Black.copy(alpha = 0.85f)))))
            Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(Medidas.l), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Text(fechaPase(o.evento?.fechas ?: ""), style = Dato.etiqueta, color = Color.White.copy(alpha = 0.85f))
                    Spacer(Modifier.height(Medidas.xs))
                    Text(
                        datos.eventTitle ?: o.titulo, maxLines = 2,
                        style = MaterialTheme.typography.headlineSmall.copy(brush = Cromo.brocha(600f, 120f)),
                    )
                }
                MarcaEbt(lado = 24.dp)
            }
        }
        Column(Modifier.fillMaxWidth().padding(Medidas.margen), horizontalAlignment = Alignment.CenterHorizontally) {
            // Un solo renglón de encabezado, como el pase de Wallet: tipo y número de acceso a la izquierda, estado a
            // la derecha (antes «Válido» iba en un renglón propio y empujaba el folio fuera de la pantalla).
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        lugar.uppercase(), maxLines = 1, overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.labelSmall.copy(textDecoration = if (pase.usado) TextDecoration.LineThrough else null),
                        color = TintaPaseSuave,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text("Acceso $n de $total", style = Dato.chico, color = TintaPase, maxLines = 1)
                }
                Spacer(Modifier.width(Medidas.s))
                EstadoPase(pase.usado)
            }
            Spacer(Modifier.height(Medidas.l))
            Box(
                Modifier
                    .size(ladoQr)
                    .semantics {
                        contentDescription = if (pase.usado) "Acceso $n de $total, ya usado" else "Código QR dinámico del acceso $n de $total"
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
                DatoPase("Orden", o.publicId, Modifier.weight(1f), alFinal = true)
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
