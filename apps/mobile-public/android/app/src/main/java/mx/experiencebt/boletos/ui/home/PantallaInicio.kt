package mx.experiencebt.boletos.ui.home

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Attractions
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.SoupKitchen
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.data.IconoAtraccion
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonCromo
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.IconoTinta
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.components.BotonVidrio
import mx.experiencebt.boletos.ui.components.PastillaVidrio
import mx.experiencebt.boletos.ui.components.bordeCromo
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.EncabezadoMarca
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Geist
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Duration
import java.time.Instant

fun IconoAtraccion.vector(): ImageVector = when (this) {
    IconoAtraccion.Microfono -> Icons.Outlined.Mic
    IconoAtraccion.Llama -> Icons.Outlined.LocalFireDepartment
    IconoAtraccion.Rueda -> Icons.Outlined.Attractions
    IconoAtraccion.Pabellon -> Icons.Outlined.Storefront
    IconoAtraccion.Cocina -> Icons.Outlined.SoupKitchen
    IconoAtraccion.Ganado -> Icons.Outlined.Agriculture
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun PantallaInicio(modelo: AppModelo, irABoletos: () -> Unit, irAInfo: () -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val listo = carga as? Carga.Listo

    PullToRefreshBox(isRefreshing = carga is Carga.Cargando, onRefresh = modelo::recargar, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 8.dp)) {
            item { Spacer(Modifier.statusBarsPadding().height(8.dp)) }

            if (carga is Carga.Error) {
                item {
                    val e = carga as Carga.Error
                    Tarjeta(Modifier.padding(horizontal = 20.dp, vertical = 6.dp).fillMaxWidth()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.WifiOff, null, tint = p.aviso)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(if (e.sinRed) "Sin conexión" else "No cargó la información", style = MaterialTheme.typography.titleMedium, color = p.texto)
                                Text("Desliza hacia abajo para reintentar. Tus boletos siguen disponibles.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            }
                        }
                    }
                }
            }

            item { EncabezadoMarca(Modifier.padding(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 12.dp)) }
            item { HeroFeria(modelo, irABoletos) }


            item {
                Row(Modifier.padding(start = 20.dp, end = 20.dp, top = 30.dp, bottom = 12.dp), verticalAlignment = Alignment.Bottom) {
                    Text("Qué vivir", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.weight(1f))
                }
            }
            item {
                LazyRow(contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(c.vivencias) { v ->
                        Column(
                            Modifier
                                .width(272.dp)
                                .clip(RoundedCornerShape(22.dp))
                                .background(p.superficie)
                                .border(1.dp, p.linea, RoundedCornerShape(22.dp))
                                .clickable {
                                    if (v.titulo == "Cómo llegar") Acciones.abrirMapa(ctx, c.mapsQuery) else irAInfo()
                                },
                        ) {
                            Box {
                                Image(painterResource(v.foto), contentDescription = v.titulo, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f))
                                Pastilla(
                                    v.etiqueta,
                                    modifier = Modifier.padding(10.dp).align(Alignment.TopStart).clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = 0.55f)),
                                    tinta = Color.White,
                                )
                            }
                            Column(Modifier.padding(16.dp)) {
                                Text(v.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                                Spacer(Modifier.height(4.dp))
                                Text(v.texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, minLines = 2)
                            }
                        }
                    }
                }
            }

            item {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(top = 18.dp),
                ) {
                    items(c.cifras) { (valor, etiqueta) ->
                        Row(
                            Modifier.clip(RoundedCornerShape(18.dp)).background(p.superficie2).padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(valor, fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, color = p.texto)
                            Spacer(Modifier.width(8.dp))
                            Text(etiqueta, style = MaterialTheme.typography.labelMedium, color = p.apagado)
                        }
                    }
                }
            }

            item {
                Text("En la feria", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 30.dp, bottom = 6.dp))
            }
            items(c.atracciones) { a ->
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconoTinta(a.icono.vector(), a.color, lado = 52.dp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(a.nombre, style = MaterialTheme.typography.titleMedium, color = p.texto)
                        Text(a.texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                    }
                }
            }

            item {
                Tarjeta(Modifier.padding(start = 20.dp, end = 20.dp, top = 22.dp).fillMaxWidth(), onClick = { Acciones.abrirMapa(ctx, c.mapsQuery) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconoTinta(Icons.Outlined.Place, p.foco)
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(c.sede, style = MaterialTheme.typography.titleMedium, color = p.texto)
                            Text("${c.horario} · Abrir en Mapas", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                        }
                    }
                }
            }
            item { SelloEbt() }
        }
    }
}

/** Portada a pantalla: foto nocturna de la feria, título en cromo y la cuenta regresiva en vidrio. */
@Composable
private fun HeroFeria(modelo: AppModelo, irABoletos: () -> Unit) =
    mx.experiencebt.boletos.ui.components.TopeLetra(1.15f) { HeroFeriaContenido(modelo, irABoletos) }

@Composable
private fun HeroFeriaContenido(modelo: AppModelo, irABoletos: () -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    var ahora by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            ahora = System.currentTimeMillis()
        }
    }
    val apertura = listo?.evento?.ventaInicia ?: Instant.parse("2027-01-15T16:00:00Z")
    val falta = Duration.between(Instant.ofEpochMilli(ahora), apertura)
    val abierta = listo?.ventaAbierta == true
    val forma = RoundedCornerShape(32.dp)
    // Teléfonos chicos (360 dp de ancho o poca altura): portada y título más compactos, como el iPhone SE.
    val conf = androidx.compose.ui.platform.LocalConfiguration.current
    val compacto = conf.screenHeightDp < 760 || conf.screenWidthDp < 380
    val tamTitulo = if (compacto) 32.sp else 42.sp

    Column(Modifier.padding(horizontal = 12.dp)) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(if (compacto) 460.dp else 540.dp)
                .shadow(24.dp, forma, ambientColor = Color.Black, spotColor = Color.Black.copy(alpha = if (p.oscuro) 0.6f else 0.3f))
                .clip(forma)
                .bordeCromo(32.dp, 1.2.dp),
        ) {
            Image(painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(
                Modifier.matchParentSize().background(
                    Brush.verticalGradient(
                        0f to Color.Black.copy(alpha = 0.25f),
                        (if (compacto) 0.1f else 0.18f) to Color.Transparent,
                        (if (compacto) 0.14f else 0.3f) to Color.Transparent,
                        (if (compacto) 0.36f else 0.5f) to Color.Black.copy(alpha = if (compacto) 0.8f else 0.72f),
                        1f to Color.Black.copy(alpha = 0.95f),
                    ),
                ),
            )
            Column(Modifier.matchParentSize().padding(20.dp)) {
                Spacer(Modifier.weight(1f))
                Etiqueta("${c.fechas} · Los Fuertes", color = Color(0xFFD9DDE3))
                Spacer(Modifier.height(6.dp))
                Text(
                    "Feria de Puebla",
                    fontFamily = Geist, fontWeight = FontWeight.Bold, fontSize = tamTitulo, lineHeight = tamTitulo * 1.05f, maxLines = 1,
                    style = MaterialTheme.typography.displaySmall.copy(brush = mx.experiencebt.boletos.ui.theme.Cromo.brocha(1400f, 120f)),
                    modifier = Modifier.semantics { heading(); contentDescription = "${c.nombre} ${c.edicion}" },
                )
                Text(c.edicion, fontFamily = Geist, fontWeight = FontWeight.Light, fontSize = tamTitulo, lineHeight = tamTitulo * 1.05f, color = Color.White.copy(alpha = 0.92f))
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PastillaVidrio("Desde ${pesos(listo?.evento?.precioMin ?: 50.0)}", Icons.Outlined.ConfirmationNumber)
                    PastillaVidrio(if (compacto) "Teatro incluido" else "Teatro del Pueblo incluido", Icons.Outlined.Mic)
                }
                if (abierta) {
                    Spacer(Modifier.height(18.dp))
                    Text("La venta está abierta", style = MaterialTheme.typography.titleMedium, color = Color.White)
                } else {
                    Spacer(Modifier.height(18.dp))
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.Black.copy(alpha = 0.38f))
                            .border(1.dp, Color.White.copy(alpha = 0.16f), RoundedCornerShape(20.dp)).padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Unidad(falta.toDays().coerceAtLeast(0), "días", Modifier.weight(1f))
                        Box(Modifier.width(1.dp).height(34.dp).background(Color.White.copy(alpha = 0.2f)))
                        Unidad((falta.toHours() % 24).coerceAtLeast(0), "horas", Modifier.weight(1f))
                        Box(Modifier.width(1.dp).height(34.dp).background(Color.White.copy(alpha = 0.2f)))
                        Unidad((falta.toMinutes() % 60).coerceAtLeast(0), "min", Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(if (compacto) "La venta abre el 15 de enero, 10:00 a. m." else "La venta en línea abre el 15 de enero, 10:00 a. m.", style = MaterialTheme.typography.labelMedium, color = Color(0xFFD9DDE3))
                }
            }
        }
        Spacer(Modifier.height(16.dp))
        Column(Modifier.padding(horizontal = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (abierta) {
                BotonCromo("Comprar boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth(), icono = Icons.Outlined.ConfirmationNumber)
            } else {
                BotonCromo(
                    "Recordármelo en mi calendario",
                    onClick = { Acciones.agendar(ctx, "Abre la venta: ${c.nombre} ${c.edicion}", apertura, c.web + "/boletos") },
                    modifier = Modifier.fillMaxWidth(), icono = Icons.Outlined.CalendarMonth,
                )
                BotonVidrio("Ver precios", onClick = irABoletos, icono = Icons.Outlined.ConfirmationNumber, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
private fun CuentaRegresiva(modelo: AppModelo, irABoletos: () -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    var ahora by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            ahora = System.currentTimeMillis()
        }
    }
    val apertura = listo?.evento?.ventaInicia ?: Instant.parse("2027-01-15T16:00:00Z")
    val falta = Duration.between(Instant.ofEpochMilli(ahora), apertura)
    val abierta = listo?.ventaAbierta == true

    Column(
        Modifier
            .padding(start = 20.dp, end = 20.dp, top = 20.dp)
            .fillMaxWidth()
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.linearGradient(listOf(Color(0xFF14171C), Color(0xFF060708))))
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(26.dp))
            .padding(20.dp),
    ) {
        if (abierta) {
            Etiqueta("Boletos oficiales", color = Color(0xFFC7CCD4))
            Spacer(Modifier.height(6.dp))
            Text("La venta está abierta", style = MaterialTheme.typography.headlineSmall, color = Color(0xFFF4F6F8))
            Spacer(Modifier.height(4.dp))
            Text("Paga con tarjeta o Mercado Pago y recibe tu QR al instante.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFFA3AAB4))
            Spacer(Modifier.height(16.dp))
            BotonCromo("Comprar boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth(), icono = Icons.Outlined.ConfirmationNumber)
        } else {
            Etiqueta("La venta en línea abre en", color = Color(0xFFC7CCD4))
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val dias = falta.toDays().coerceAtLeast(0)
                val horas = (falta.toHours() % 24).coerceAtLeast(0)
                val minutos = (falta.toMinutes() % 60).coerceAtLeast(0)
                Unidad(dias, "días", Modifier.weight(1f))
                Unidad(horas, "horas", Modifier.weight(1f))
                Unidad(minutos, "min", Modifier.weight(1f))
            }
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.EventAvailable, null, tint = Color(0xFFC7CCD4), modifier = Modifier.padding(end = 8.dp))
                Text("15 de enero de 2027 · 10:00 a. m.", style = MaterialTheme.typography.bodyMedium, color = Color(0xFFD9DDE3))
            }
            Spacer(Modifier.height(16.dp))
            BotonCromo(
                "Recordármelo en mi calendario",
                onClick = { Acciones.agendar(ctx, "Abre la venta: ${c.nombre} ${c.edicion}", apertura, c.web + "/boletos") },
                modifier = Modifier.fillMaxWidth(),
                icono = Icons.Outlined.CalendarMonth,
            )
            Spacer(Modifier.height(10.dp))
            BotonVidrioOscuro("Ver precios", irABoletos)
        }
    }
}

@Composable
private fun BotonVidrioOscuro(texto: String, onClick: () -> Unit) {
    Box(
        Modifier
            .fillMaxWidth()
            .height(52.dp)
            .clip(RoundedCornerShape(50))
            .border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(50))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(texto, style = MaterialTheme.typography.labelLarge, color = Color(0xFFF4F6F8))
    }
}

@Composable
private fun Unidad(valor: Long, etiqueta: String, modifier: Modifier = Modifier) {
    Column(
        modifier,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            "%02d".format(valor),
            fontFamily = Geist,
            fontWeight = FontWeight.SemiBold,
            fontSize = 34.sp,
            style = MaterialTheme.typography.displaySmall.copy(brush = mx.experiencebt.boletos.ui.theme.Cromo.brocha(200f, 80f)),
        )
        Text(etiqueta, style = MaterialTheme.typography.labelMedium, color = Color(0xFFA3AAB4))
    }
}

