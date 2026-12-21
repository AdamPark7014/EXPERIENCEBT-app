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
import androidx.compose.material3.Icon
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
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.colorProfundo
import mx.experiencebt.boletos.ui.evento.ContextoSecciones
import mx.experiencebt.boletos.ui.evento.seccionesPagina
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
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.Tono
import androidx.compose.material.icons.outlined.CheckCircle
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

/** Apertura de la venta de la Feria si la API aún no la manda: 15 ene 2027, 10:00 en Puebla. */
internal val AperturaVenta: Instant = Instant.parse("2027-01-15T16:00:00Z")

/**
 * Inicio de evento único (ronda 9 §1.3: el cliente tiene un evento): marca compacta; si ya hay boletos, primero
 * «Tu acceso»; luego el héroe con un solo primario debajo («Comprar boletos» o «Avisarme cuando abra»), y después las
 * secciones de la ficha IA del cliente en nativo (en la Feria: «Qué vivir», cifras, «En la feria» y la sede).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaInicio(modelo: AppModelo, irABoletos: () -> Unit, irAInfo: () -> Unit, abrirBoleto: (String) -> Unit) {
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val config by modelo.config.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val ahora = System.currentTimeMillis()
    // «Tu acceso»: el boleto vigente más próximo (de cualquier evento), no uno ya pasado.
    val acceso = ordenes.filter { it.pagada && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }
    val pagina = config.pagina?.takeIf { !it.versionNueva }
    val abrirMapa = { abrirSede(ctx, c) }
    val contexto = ContextoSecciones(
        sede = c.sede, sedeDetalle = c.direccion, abrirMapa = abrirMapa, irAInfo = irAInfo, comprar = irABoletos,
        ofertas = (carga as? Carga.Listo)?.evento?.ofertas.orEmpty(), enInicio = true,
    )

    PullToRefreshBox(
        isRefreshing = carga is Carga.Cargando,
        onRefresh = {
            modelo.recargar()
            modelo.refrescarCliente()
        },
        modifier = Modifier.fillMaxSize(),
    ) {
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
                item { TuAcceso(acceso, foto = if (acceso.host == modelo.hostCliente) c.portada else null, abrir = { abrirBoleto(acceso.publicId) }) }
            }

            item { HeroFeria(modelo, irABoletos, tieneBoletos = acceso != null) }

            if (pagina != null) {
                seccionesPagina(pagina.secciones, contexto)
            } else if (c.sede.isNotBlank()) {
                // Página básica (el cliente aún no publica su ficha o es de una versión más nueva): la sede.
                item {
                    Grupo(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl), encabezado = "Sede") {
                        Fila(
                            c.sede, icono = Icons.Outlined.Place,
                            subtitulo = listOf(c.horario, "Abrir en Mapas").filter { it.isNotBlank() }.joinToString(" · "),
                            chevron = true, onClick = abrirMapa,
                        )
                    }
                }
            }
            item { SelloEbt() }
        }
    }
}

/** Abre la sede del evento principal en Mapas: `mapsUrl` de la ficha si existe; si no, la consulta por nombre. */
internal fun abrirSede(ctx: android.content.Context, c: EventoCatalogo) {
    val url = c.mapsUrl
    if (url != null) Acciones.abrirWeb(ctx, url) else Acciones.abrirMapa(ctx, c.mapsQuery)
}



/** «Tu acceso»: el pase en miniatura y un solo primario para abrir el QR en la puerta. */
@Composable
internal fun TuAcceso(o: OrdenGuardada, foto: String?, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Tarjeta(Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l).fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(56.dp).clip(RoundedCornerShape(Medidas.radioFila)),
            ) {
                // La foto del evento si es de este cliente; si no, la superficie de su marca.
                Box(Modifier.matchParentSize().background(colorProfundo(o)))
                if (foto != null) {
                    ImagenCliente(foto, null, Modifier.matchParentSize())
                } else {
                    // Boleto de otro cliente: sin su foto, el ícono de boleto; antes quedaba un cuadro vacío.
                    Icon(Icons.Outlined.ConfirmationNumber, null, Modifier.align(Alignment.Center).size(28.dp), tint = Color.White)
                }
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Etiqueta("Tu acceso")
                Text(o.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2)
                // Sin pases descargados todavía accesos es 0: mejor no mostrar «0 accesos».
                if (o.accesos > 0) {
                    Text(
                        if (o.accesos == 1) "1 boleto" else "${o.accesos} boletos",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                }
            }
        }
        Spacer(Modifier.height(Medidas.l))
        BotonPrimario("Abrir QR", onClick = abrir, icono = Icons.Outlined.QrCode2, modifier = Modifier.fillMaxWidth())
    }
}

/** Portada: foto nocturna, fecha en mono, «Feria de Puebla 2027» en un solo bloque y la cuenta regresiva, debajo de la foto. */
@Composable
private fun HeroFeria(modelo: AppModelo, irABoletos: () -> Unit, tieneBoletos: Boolean) =
    TopeLetra(1.5f) { HeroFeriaContenido(modelo, irABoletos, tieneBoletos) }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HeroFeriaContenido(modelo: AppModelo, irABoletos: () -> Unit, tieneBoletos: Boolean) {
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val config by modelo.config.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    var ahora by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            ahora = System.currentTimeMillis()
        }
    }
    val esFeria = modelo.hostCliente == Catalogo.HOST_FERIA
    val apertura = listo?.evento?.ventaInicia ?: listo?.evento?.venta?.siguienteCambio ?: if (esFeria) AperturaVenta else null
    val falta = apertura?.let { Duration.between(Instant.ofEpochMilli(ahora), it) }
    val abierta = listo?.ventaAbierta == true
    // Teléfonos chicos (360 dp de ancho o poca altura): portada y título más compactos.
    val conf = LocalConfiguration.current
    val compacto = conf.screenHeightDp < 760 || conf.screenWidthDp < 380
    val tamTitulo = if (compacto) 30.sp else 34.sp
    val p = LocalPaleta.current

    Column(Modifier.padding(horizontal = Medidas.margen).fillMaxWidth().superficie(Medidas.radioPase)) {
        // Foto de la ficha (`hero.image` > portada); sin foto, una franja baja de la marca con su ícono.
        val conFoto = !c.portada.isNullOrBlank()
        Box(
            Modifier.fillMaxWidth().height(if (!conFoto) 88.dp else if (compacto) 180.dp else 220.dp).background(p.profundo),
            contentAlignment = Alignment.Center,
        ) {
            if (conFoto) {
                ImagenCliente(c.portada, null, Modifier.matchParentSize(), respaldo = {})
            } else {
                Icon(Icons.Outlined.ConfirmationNumber, null, Modifier.size(36.dp), tint = Color.White)
            }
        }
        Column(Modifier.fillMaxWidth().padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.margen, bottom = Medidas.m)) {
        Text(
            c.titulo,
            style = MaterialTheme.typography.displaySmall.copy(fontSize = tamTitulo, lineHeight = tamTitulo * 1.1f),
            color = p.texto, modifier = Modifier.semantics { heading() },
        )
        if (c.fechas.isNotBlank()) {
            Text(
                mx.experiencebt.boletos.ui.components.datoSinCortes(c.fechas), style = Dato.normal, color = p.texto,
                modifier = Modifier.padding(top = Medidas.s),
            )
        }
        // «Desde $50 · Teatro del Pueblo incluido»: el precio real y el primer beneficio de la ficha.
        val desde = (listo?.evento?.precioMin ?: config.hechos?.ofertas?.filter { it.disponible }?.minOfOrNull { it.precio })
            ?.let { "Desde ${pesos(it)}" }
        val linea = listOfNotNull(desde, c.beneficios.firstOrNull()).joinToString(" · ")
        if (linea.isNotBlank()) {
            Text(linea, style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(top = Medidas.xs))
        }
        Spacer(Modifier.height(Medidas.l))
        when {
            abierta -> Pastilla("A la venta", icono = Icons.Outlined.CheckCircle, tono = Tono.Exito)
            falta != null -> CuentaRegresiva(falta)
            else -> Pastilla(listo?.evento?.extra?.mensajeVenta ?: "Muy pronto")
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
}

/** Cuenta regresiva: días · horas · min. */
@Composable
private fun CuentaRegresiva(falta: Duration) {
    val dias = falta.toDays().coerceAtLeast(0)
    val horas = (falta.toHours() % 24).coerceAtLeast(0)
    val minutos = (falta.toMinutes() % 60).coerceAtLeast(0)
    val p = LocalPaleta.current
    Column {
        Text("La venta en línea abre en", style = MaterialTheme.typography.titleMedium, color = p.texto)
        Spacer(Modifier.height(Medidas.s))
        Row(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(Medidas.radioFila))
                .background(p.superficie2)
                .padding(vertical = Medidas.m)
                .semantics(mergeDescendants = true) { contentDescription = "Faltan $dias días, $horas horas y $minutos minutos" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Unidad(dias, "días", Modifier.weight(1f))
            Box(Modifier.width(1.dp).height(32.dp).background(p.linea))
            Unidad(horas, "horas", Modifier.weight(1f))
            Box(Modifier.width(1.dp).height(32.dp).background(p.linea))
            Unidad(minutos, "min", Modifier.weight(1f))
        }
    }
}

@Composable
private fun Unidad(valor: Long, etiqueta: String, modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("%02d".format(valor), style = Dato.grande, color = LocalPaleta.current.texto, textAlign = TextAlign.Center)
        Text(etiqueta, style = MaterialTheme.typography.bodySmall, color = LocalPaleta.current.apagado)
    }
}
