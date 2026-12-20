package mx.experiencebt.boletos.ui.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Agriculture
import androidx.compose.material.icons.outlined.Attractions
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.SoupKitchen
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.ExperimentalMaterial3Api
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.data.IconoAtraccion
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.BotonCalendario
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.EncabezadoMarca
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.PastillaVidrio
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.bordeCromo
import mx.experiencebt.boletos.ui.components.fechaPase
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.PaletaOscura
import mx.experiencebt.boletos.ui.theme.Medidas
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

/** Apertura de la venta si la API aún no la manda: 15 ene 2027, 10:00 en Puebla. */
internal val AperturaVenta: Instant = Instant.parse("2027-01-15T16:00:00Z")

/**
 * Inicio: marca compacta; si ya hay boletos, primero «Tu acceso»; luego el héroe con un solo primario debajo
 * («Comprar boletos» o «Avisarme cuando abra»), y después «Qué vivir» y «En la feria» como listas limpias.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaInicio(modelo: AppModelo, irABoletos: () -> Unit, irAInfo: () -> Unit, abrirBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val acceso = ordenes.firstOrNull { it.pagada }

    PullToRefreshBox(isRefreshing = carga is Carga.Cargando, onRefresh = modelo::recargar, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = Medidas.s)) {
            item {
                EncabezadoMarca(Modifier.statusBarsPadding().padding(horizontal = Medidas.margen))
            }

            val error = carga as? Carga.Error
            if (error != null) {
                item {
                    Franja(
                        Icons.Outlined.WifiOff,
                        if (error.sinRed) "Sin conexión" else "No cargó la información",
                        Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                        texto = "Desliza hacia abajo para reintentar. Tus boletos siguen disponibles.",
                    )
                }
            }

            if (acceso != null) {
                item { TuAcceso(acceso, abrir = { abrirBoleto(acceso.publicId) }) }
            }

            item { HeroFeria(modelo, irABoletos, tieneBoletos = acceso != null) }

            item {
                TituloSeccion("Qué vivir", Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xxl, bottom = Medidas.m))
            }
            item {
                LazyRow(contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
                    items(c.vivencias) { v ->
                        Column(
                            Modifier
                                .width(264.dp)
                                .padding(vertical = Medidas.xs)
                                .superficie()
                                .clickable {
                                    if (v.titulo == "Cómo llegar") Acciones.abrirMapa(ctx, c.mapsQuery) else irAInfo()
                                },
                        ) {
                            Box {
                                Image(
                                    painterResource(v.foto), contentDescription = v.titulo, contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxWidth().aspectRatio(16f / 10f),
                                )
                                PastillaVidrio(v.etiqueta, Modifier.padding(Medidas.m).align(Alignment.TopStart))
                            }
                            Column(Modifier.padding(Medidas.l)) {
                                Text(v.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                                Spacer(Modifier.height(Medidas.xs))
                                Text(v.texto, style = MaterialTheme.typography.bodyMedium, color = p.apagado, minLines = 2)
                            }
                        }
                    }
                }
            }

            item {
                // Cifras en una cuadrícula 2×2: a letra 2.0 las palabras no se parten.
                Tarjeta(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.l).fillMaxWidth()) {
                    c.cifras.chunked(2).forEachIndexed { i, par ->
                        if (i > 0) Spacer(Modifier.height(Medidas.l))
                        Row(Modifier.fillMaxWidth()) {
                            par.forEach { (valor, etiqueta) ->
                                Column(Modifier.weight(1f)) {
                                    Text(valor, style = Dato.medio, color = p.texto)
                                    Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                                }
                            }
                        }
                    }
                }
            }

            item {
                TituloSeccion("En la feria", Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xxl, bottom = Medidas.m))
            }
            item {
                Grupo(Modifier.padding(horizontal = Medidas.margen)) {
                    c.atracciones.forEachIndexed { i, a ->
                        Fila(a.nombre, icono = a.icono.vector(), subtitulo = a.texto, divisor = i > 0)
                    }
                }
            }
            item {
                Grupo(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl), encabezado = "Sede") {
                    Fila(
                        c.sede, icono = Icons.Outlined.Place, subtitulo = "${c.horario} · Abrir en Mapas", chevron = true,
                        onClick = { Acciones.abrirMapa(ctx, c.mapsQuery) },
                    )
                }
            }
            item { SelloEbt() }
        }
    }
}

/** «Tu acceso»: el pase en miniatura y un solo primario para abrir el QR en la puerta. */
@Composable
private fun TuAcceso(o: OrdenGuardada, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Tarjeta(Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l).fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(56.dp).clip(RoundedCornerShape(Medidas.radioFila)).bordeCromo(Medidas.radioFila, 1.dp),
            ) {
                Image(painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
                Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = 0.25f)))
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Etiqueta("Tu acceso")
                Text(o.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2)
                // Sin pases descargados todavía accesos es 0: mejor no mostrar «0 accesos».
                if (o.accesos > 0) {
                    Text(
                        if (o.accesos == 1) "1 acceso" else "${o.accesos} accesos",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                }
            }
        }
        Spacer(Modifier.height(Medidas.l))
        BotonPrimario("Abrir QR", onClick = abrir, icono = Icons.Outlined.QrCode2, modifier = Modifier.fillMaxWidth())
    }
}

/**
 * «A la venta» sobre la foto oscura: vidrio negro, punto en el verde de la paleta oscura y texto blanco
 * (blanco sobre negro al 60 % sobre el degradado ≥ 4.5:1; el verde claro de la paleta clara no se leía).
 */
@Composable
private fun PastillaALaVenta() {
    Row(
        Modifier
            .clip(RoundedCornerShape(50))
            .background(Color.Black.copy(alpha = 0.6f))
            .border(1.dp, PaletaOscura.exito.copy(alpha = 0.6f), RoundedCornerShape(50))
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(PaletaOscura.exito))
        Spacer(Modifier.width(8.dp))
        Text("A la venta", style = MaterialTheme.typography.labelMedium, color = Color.White, maxLines = 1)
    }
}

/** Portada: foto nocturna, fecha en mono, «Feria de Puebla 2027» en un solo bloque y la cuenta regresiva en vidrio. */
@Composable
private fun HeroFeria(modelo: AppModelo, irABoletos: () -> Unit, tieneBoletos: Boolean) =
    TopeLetra(1.15f) { HeroFeriaContenido(modelo, irABoletos, tieneBoletos) }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HeroFeriaContenido(modelo: AppModelo, irABoletos: () -> Unit, tieneBoletos: Boolean) {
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
    val apertura = listo?.evento?.ventaInicia ?: AperturaVenta
    val falta = Duration.between(Instant.ofEpochMilli(ahora), apertura)
    val abierta = listo?.ventaAbierta == true
    val forma = RoundedCornerShape(Medidas.radioPase)
    // Teléfonos chicos (360 dp de ancho o poca altura): portada y título más compactos.
    val conf = LocalConfiguration.current
    val compacto = conf.screenHeightDp < 760 || conf.screenWidthDp < 380
    val tamTitulo = if (compacto) 34.sp else 42.sp

    Column(Modifier.padding(horizontal = Medidas.margen)) {
        Box(
            Modifier
                .fillMaxWidth()
                // Con «Tu acceso» arriba la portada cede altura: si no, el botón de debajo quedaba tapado por la barra.
                .height(
                    when {
                        compacto && tieneBoletos -> 340.dp
                        compacto -> 400.dp
                        tieneBoletos -> 420.dp
                        else -> 480.dp
                    },
                )
                .superficie(Medidas.radioPase, Color.Black)
                .clip(forma),
        ) {
            Image(painterResource(R.drawable.foto_llegar), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(
                Modifier.matchParentSize().background(
                    Brush.verticalGradient(
                        0f to Color.Black.copy(alpha = 0.15f),
                        0.3f to Color.Transparent,
                        0.55f to Color.Black.copy(alpha = 0.7f),
                        1f to Color.Black.copy(alpha = 0.94f),
                    ),
                ),
            )
            Column(Modifier.matchParentSize().padding(Medidas.l)) {
                Spacer(Modifier.weight(1f))
                Text(fechaPase(c.fechas), style = Dato.etiqueta, color = Color.White.copy(alpha = 0.85f))
                Spacer(Modifier.height(Medidas.s))
                Text(
                    "${c.nombre} ${c.edicion}",
                    style = MaterialTheme.typography.displayLarge.copy(fontSize = tamTitulo, lineHeight = tamTitulo * 1.08f),
                    color = Color.White,
                    modifier = Modifier.semantics { heading() },
                )
                Spacer(Modifier.height(Medidas.s))
                Text(
                    "Desde ${pesos(listo?.evento?.precioMin ?: 50.0)} · Teatro del Pueblo incluido",
                    style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.85f),
                )
                Spacer(Modifier.height(Medidas.l))
                if (abierta) {
                    PastillaALaVenta()
                } else {
                    CuentaRegresiva(falta)
                }
            }
        }
        Spacer(Modifier.height(Medidas.l))
        // Un primario por pantalla: si ya hay boletos, el primario es «Abrir QR» (arriba) y aquí va tonal.
        when {
            abierta && !tieneBoletos -> BotonPrimario("Comprar boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth(), icono = Icons.Outlined.ConfirmationNumber)
            abierta -> BotonTonal("Comprar más boletos", onClick = irABoletos, modifier = Modifier.fillMaxWidth(), icono = Icons.Outlined.ConfirmationNumber)
            // «Avisarme cuando abra» con notificación local; activo pasa a tonal «Te avisaremos · 15 ene, 10:00».
            else -> ControlAviso(modelo, primario = !tieneBoletos, modifier = Modifier.fillMaxWidth())
        }
        if (!abierta) {
            // Secundarios de texto lado a lado; con letra grande bajan uno bajo otro, enteros.
            FlowRow(
                Modifier.fillMaxWidth().padding(top = Medidas.xs),
                horizontalArrangement = Arrangement.Center,
            ) {
                BotonTexto("Ver precios", onClick = irABoletos)
                BotonCalendario(modelo)
            }
        }
    }
}

/** Cuenta regresiva en mono sobre vidrio: días · horas · min. */
@Composable
private fun CuentaRegresiva(falta: Duration) {
    val dias = falta.toDays().coerceAtLeast(0)
    val horas = (falta.toHours() % 24).coerceAtLeast(0)
    val minutos = (falta.toMinutes() % 60).coerceAtLeast(0)
    Column {
        Etiqueta("La venta en línea abre en", color = Color.White.copy(alpha = 0.75f))
        Spacer(Modifier.height(Medidas.s))
        Row(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Medidas.radioFila))
                .background(Color.White.copy(alpha = 0.12f))
                .padding(vertical = Medidas.m)
                .semantics(mergeDescendants = true) { contentDescription = "Faltan $dias días, $horas horas y $minutos minutos" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Unidad(dias, "días", Modifier.weight(1f))
            Box(Modifier.width(1.dp).height(32.dp).background(Color.White.copy(alpha = 0.2f)))
            Unidad(horas, "horas", Modifier.weight(1f))
            Box(Modifier.width(1.dp).height(32.dp).background(Color.White.copy(alpha = 0.2f)))
            Unidad(minutos, "min", Modifier.weight(1f))
        }
    }
}

@Composable
private fun Unidad(valor: Long, etiqueta: String, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("%02d".format(valor), style = Dato.grande, color = Color.White, textAlign = TextAlign.Center)
        Text(etiqueta, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.75f))
    }
}
