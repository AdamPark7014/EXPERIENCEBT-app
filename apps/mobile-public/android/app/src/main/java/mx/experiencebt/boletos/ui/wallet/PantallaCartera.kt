package mx.experiencebt.boletos.ui.wallet

import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.bordeCromo
import android.app.Activity
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.view.WindowManager
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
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
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Place
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.OfflinePin
import androidx.compose.material.icons.outlined.QrCode2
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonCromo
import mx.experiencebt.boletos.ui.components.BotonVidrio
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.FormaBoleto
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.IconoTinta
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.Perforacion
import mx.experiencebt.boletos.ui.theme.LocalPaleta

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaCartera(modelo: AppModelo, abrir: (String) -> Unit, irABoletos: () -> Unit, irAInfo: () -> Unit) {
    val p = LocalPaleta.current
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    var agregar by rememberSaveable { mutableStateOf(false) }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 24.dp)) {
        item {
            Row(Modifier.fillMaxWidth().statusBarsPadding().padding(top = 18.dp, bottom = 16.dp), verticalAlignment = Alignment.Bottom) {
                TituloSeccion("Mis boletos", mx.experiencebt.boletos.ui.Pestana.Cartera.color, Modifier.weight(1f))
                if (ordenes.isNotEmpty()) {
                    Pastilla("Agregar", icono = Icons.Outlined.Add, tinta = mx.experiencebt.boletos.ui.Pestana.Cartera.color, modifier = Modifier
                        .clip(CircleShape)
                        .clickable(onClickLabel = "Agregar un boleto del correo") { agregar = true }
                        .heightIn(min = 48.dp)
                        .wrapContentHeight())
                }
            }
        }

        if (ordenes.isEmpty()) {
            item { Vacio(irABoletos) { agregar = true } }
        } else {
            items(ordenes, key = { it.publicId }) { o -> TarjetaOrden(o) { abrir(o.publicId) } }
            item {
                Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.OfflinePin, null, tint = p.exito, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Tus QR se abren sin señal.", style = MaterialTheme.typography.labelMedium, color = p.apagado)
                }
            }
            item { DiaDeLaFeria(modelo, irAInfo = irAInfo, agregar = { agregar = true }) }
        }
    }

    if (agregar) {
        ModalBottomSheet(onDismissRequest = { agregar = false }, containerColor = p.superficie) {
            HojaAgregar(modelo) { agregar = false }
        }
    }
}

/** Lo que sirve tener a la mano el día del evento: llegar, agregar otro boleto y cómo entrar. */
@Composable
private fun DiaDeLaFeria(modelo: AppModelo, irAInfo: () -> Unit, agregar: () -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    Text("Para el día de la feria", style = MaterialTheme.typography.titleLarge, color = p.texto,
        modifier = Modifier.padding(top = 28.dp, bottom = 10.dp))
    Tarjeta(Modifier.fillMaxWidth(), relleno = PaddingValues(0.dp)) {
        Column {
            FilaAyuda(Icons.Outlined.Place, c.acentos[2], "Cómo llegar", c.sede, onClick = irAInfo)
            Box(Modifier.padding(horizontal = 18.dp).fillMaxWidth().height(1.dp).background(p.linea))
            FilaAyuda(Icons.Outlined.ContentPaste, c.acentos[3], "Agregar otro boleto", "Pega el enlace de tu correo", onClick = agregar)
            Box(Modifier.padding(horizontal = 18.dp).fillMaxWidth().height(1.dp).background(p.linea))
            FilaAyuda(Icons.Outlined.LightMode, c.acentos[1], "En la puerta", "Abre tu boleto: el brillo sube solo para el lector", onClick = null)
        }
    }
}

@Composable
private fun FilaAyuda(icono: ImageVector, color: Color, titulo: String, texto: String, onClick: (() -> Unit)?) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth()
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconoTinta(icono, color, lado = 44.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(titulo, style = MaterialTheme.typography.titleSmall, color = p.texto)
            Text(texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        }
        if (onClick != null) Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
    }
}

@Composable
private fun Vacio(irABoletos: () -> Unit, agregar: () -> Unit) {
    val p = LocalPaleta.current
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Image(
            painterResource(R.drawable.arte_boletos), contentDescription = null, contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f).clip(RoundedCornerShape(26.dp)).border(1.dp, Color.White.copy(alpha = 0.2f), RoundedCornerShape(26.dp)),
        )
        Spacer(Modifier.height(22.dp))
        Text("Aquí vivirán tus boletos", style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(
            "Al comprar, tu QR queda guardado en este teléfono y entra sin señal en la puerta.",
            style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(22.dp))
        BotonCromo("Ver boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        BotonVidrio("Ya compré: pegar el enlace del correo", onClick = agregar, icono = Icons.Outlined.ContentPaste, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun TarjetaOrden(o: OrdenGuardada, abrir: () -> Unit) =
    mx.experiencebt.boletos.ui.components.TopeLetra(1.15f) { TarjetaOrdenContenido(o, abrir) }

@Composable
private fun TarjetaOrdenContenido(o: OrdenGuardada, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val forma = RoundedCornerShape(26.dp)
    val turquesa = mx.experiencebt.boletos.ui.Pestana.Cartera.color
    Column(
        Modifier
            .padding(vertical = 8.dp)
            .fillMaxWidth()
            .shadow(16.dp, forma, spotColor = Color.Black.copy(alpha = if (p.oscuro) 0.5f else 0.2f))
            .clip(forma)
            .background(p.superficie)
            .bordeCromo(26.dp, 1.2.dp)
            .clickable(onClickLabel = "Abrir el código QR", onClick = abrir),
    ) {
        Box(Modifier.fillMaxWidth().height(170.dp)) {
            Image(painterResource(mx.experiencebt.boletos.R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.85f)))))
            Column(Modifier.align(Alignment.BottomStart).padding(18.dp)) {
                Etiqueta(o.evento?.fechas ?: "Boleto", color = Color(0xFFD9DDE3))
                Spacer(Modifier.height(4.dp))
                Text(o.titulo, style = MaterialTheme.typography.headlineSmall.copy(brush = mx.experiencebt.boletos.ui.theme.Cromo.brocha(600f, 120f)))
            }
        }
        Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
            if (o.pagada) {
                Pastilla(if (o.codigos.size == 1) "1 acceso" else "${o.codigos.size} accesos", icono = Icons.Outlined.QrCode2, tinta = turquesa)
                Spacer(Modifier.weight(1f))
                Text("Ver QR", style = MaterialTheme.typography.labelLarge, color = p.texto)
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
            } else {
                Pastilla("Confirmando pago", icono = Icons.Outlined.HourglassTop, tinta = p.aviso)
            }
        }
    }
}

@Composable
private fun HojaAgregar(modelo: AppModelo, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    var texto by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = 22.dp).navigationBarsPadding().padding(bottom = 16.dp)) {
        Text("Agregar desde tu correo", style = MaterialTheme.typography.headlineSmall, color = p.texto)
        Spacer(Modifier.height(4.dp))
        Text("Pega el enlace «Ver mis boletos» del correo de compra.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        Spacer(Modifier.height(16.dp))
        OutlinedTextField(
            value = texto, onValueChange = { texto = it; error = false }, label = { Text("Enlace del correo") },
            isError = error, supportingText = if (error) ({ Text("Ese enlace no es de un boleto de ExperienceBT") }) else null,
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedTextColor = p.texto, unfocusedTextColor = p.texto),
            shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth(), maxLines = 3,
        )
        Spacer(Modifier.height(10.dp))
        BotonVidrio("Pegar del portapapeles", onClick = {
            val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            texto = cm.primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString().orEmpty()
        }, icono = Icons.Outlined.ContentPaste, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        BotonCromo("Agregar boleto", onClick = {
            if (modelo.agregarDesdeEnlace(texto)) {
                cerrar()
                modelo.avisar("Boleto agregado")
            } else {
                error = true
            }
        }, habilitado = texto.isNotBlank(), modifier = Modifier.fillMaxWidth())
    }
}

/** El boleto en pantalla completa: blanco, QR grande y brillo al máximo para el lector. */
@Composable
fun PantallaBoleto(o: OrdenGuardada, cerrar: () -> Unit, quitar: () -> Unit) {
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
            if (claras != null) {
                barras.isAppearanceLightStatusBars = claras
                barras.isAppearanceLightNavigationBars = claras
            }
            w?.attributes = w?.attributes?.apply { screenBrightness = antes ?: WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
            w?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }
    val ev = o.evento
    var confirmarQuitar by remember { mutableStateOf(false) }
    Box(Modifier.fillMaxSize().background(Color(0xFF060708))) {
        Image(
            painterResource(mx.experiencebt.boletos.R.drawable.foto_llegar), null, contentScale = ContentScale.Crop,
            modifier = Modifier.matchParentSize().blur(40.dp).graphicsLayer { alpha = 0.45f },
        )
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.2f), Color.Black.copy(alpha = 0.85f)))))
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState())) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Cerrar boleto" }) {
                    Icon(Icons.Outlined.Close, null, tint = Color.White)
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = { confirmarQuitar = true }, modifier = Modifier.semantics { contentDescription = "Quitar de este teléfono" }) {
                    Icon(Icons.Outlined.DeleteOutline, null, tint = Color(0xFFA3AAB4))
                }
            }
            if (!o.pagada || o.codigos.isEmpty()) {
                Column(Modifier.padding(20.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Color(0xFF14171C)).padding(22.dp)) {
                    Text("Confirmando tu pago", style = MaterialTheme.typography.titleMedium, color = Color.White)
                    Spacer(Modifier.height(4.dp))
                    Text("El QR aparece aquí en cuanto Mercado Pago lo acredite. Abre la app con señal para actualizar.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFFA3AAB4))
                }
            } else {
                val pager = rememberPagerState { o.codigos.size }
                HorizontalPager(pager, contentPadding = PaddingValues(horizontal = 20.dp), pageSpacing = 12.dp) { i ->
                    BoletoQr(o, o.codigos[i], i + 1, o.codigos.size)
                }
                if (o.codigos.size > 1) {
                    Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.Center) {
                        repeat(o.codigos.size) { i ->
                            Box(
                                Modifier.padding(4.dp).size(if (i == pager.currentPage) 22.dp else 8.dp, 8.dp).clip(CircleShape)
                                    .background(if (i == pager.currentPage) Color(0xFFE3E7EC) else Color(0xFF3A3F47)),
                            )
                        }
                    }
                }
            }
            Row(Modifier.padding(20.dp), verticalAlignment = Alignment.Top) {
                Icon(Icons.Outlined.OfflinePin, null, tint = Color(0xFF3DDC97), modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
                Text(
                    "Guardado en este teléfono: funciona sin señal. Cada QR entra una sola vez; no compartas capturas.",
                    style = MaterialTheme.typography.bodyMedium, color = Color(0xFFA3AAB4),
                )
            }
            Spacer(Modifier.height(20.dp))
        }
        if (confirmarQuitar) {
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f)).clickable { confirmarQuitar = false }, contentAlignment = Alignment.BottomCenter) {
                Column(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(Color(0xFF14171C))
                        .clickable(enabled = false) {}.navigationBarsPadding().padding(22.dp),
                ) {
                    Text("¿Quitar de este teléfono?", style = MaterialTheme.typography.headlineSmall, color = Color.White)
                    Spacer(Modifier.height(6.dp))
                    Text("El boleto sigue siendo tuyo: puedes volver a agregarlo con el enlace del correo.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFFA3AAB4))
                    Spacer(Modifier.height(18.dp))
                    BotonCromo("Quitar", onClick = quitar, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    Box(Modifier.fillMaxWidth().height(52.dp).clip(CircleShape).border(1.dp, Color.White.copy(alpha = 0.22f), CircleShape).clickable { confirmarQuitar = false }, contentAlignment = Alignment.Center) {
                        Text("Cancelar", style = MaterialTheme.typography.labelLarge, color = Color.White)
                    }
                }
            }
        }
    }
}

/** Pase de acceso: cabecera con la foto del evento, QR en blanco y filo de cromo que brilla. */
@Composable
private fun BoletoQr(o: OrdenGuardada, codigo: String, n: Int, total: Int) =
    mx.experiencebt.boletos.ui.components.TopeLetra(1.15f) { BoletoQrContenido(o, codigo, n, total) }

@Composable
private fun BoletoQrContenido(o: OrdenGuardada, codigo: String, n: Int, total: Int) {
    val qr = remember(codigo) { generarQr(codigo, 720) }
    val forma = RoundedCornerShape(30.dp)
    Column(
        Modifier.fillMaxWidth().shadow(30.dp, forma).clip(forma).background(Color.White).bordeCromo(30.dp, 2.dp),
    ) {
        Box(Modifier.fillMaxWidth().height(150.dp)) {
            Image(painterResource(mx.experiencebt.boletos.R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.1f), Color.Black.copy(alpha = 0.85f)))))
            Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Etiqueta(o.evento?.fechas ?: "", color = Color(0xFFD9DDE3))
                    Spacer(Modifier.height(4.dp))
                    Text(o.titulo, style = MaterialTheme.typography.headlineSmall.copy(brush = mx.experiencebt.boletos.ui.theme.Cromo.brocha(600f, 120f)))
                }
                mx.experiencebt.boletos.ui.components.MarcaEbt(lado = 26.dp)
            }
        }
        Column(Modifier.fillMaxWidth().padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Etiqueta("Entrada general", color = Color(0xFF2A2F36), modifier = Modifier.weight(1f))
                Text("Acceso $n de $total", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
            }
            Spacer(Modifier.height(12.dp))
            Image(
                qr.asImageBitmap(), contentDescription = "Código QR del acceso $n", filterQuality = FilterQuality.None,
                modifier = Modifier.fillMaxWidth(0.84f).aspectRatio(1f),
            )
            Spacer(Modifier.height(10.dp))
            Text(codigo, fontFamily = FontFamily.Monospace, style = MaterialTheme.typography.titleMedium, color = Color(0xFF07080A))
            Spacer(Modifier.height(16.dp))
            Perforacion(Color(0xFF07080A).copy(alpha = 0.25f))
            Spacer(Modifier.height(12.dp))
            // En teléfonos de 360 dp las dos notas no caben en un renglón: van una sobre otra.
            if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 380 ||
                androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.05f
            ) {
                Text("Un acceso, cualquier día", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
                Text("Orden ${o.publicId}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36))
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Un acceso, cualquier día", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36),
                        maxLines = 1, modifier = Modifier.weight(1f).padding(end = 8.dp),
                    )
                    Text("Orden ${o.publicId}", style = MaterialTheme.typography.labelMedium, color = Color(0xFF2A2F36), maxLines = 1)
                }
            }
        }
    }
}

private fun generarQr(texto: String, lado: Int): Bitmap {
    val m = QRCodeWriter().encode(texto, BarcodeFormat.QR_CODE, lado, lado, mapOf(EncodeHintType.MARGIN to 1, EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M))
    val px = IntArray(lado * lado) { i -> if (m.get(i % lado, i / lado)) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }
    return Bitmap.createBitmap(px, lado, lado, Bitmap.Config.ARGB_8888)
}
