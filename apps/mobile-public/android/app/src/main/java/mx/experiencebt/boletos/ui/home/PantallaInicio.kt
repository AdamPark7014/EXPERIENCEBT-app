package mx.experiencebt.boletos.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.QrCode2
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.layout.ContentScale
import mx.experiencebt.boletos.ui.components.Tono
import mx.experiencebt.boletos.ui.components.Pastilla
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.data.Catalogo
import mx.experiencebt.boletos.data.cliente.EventoCatalogo
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.PastillaVidrio
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.QuestionAnswer
import androidx.compose.material.icons.outlined.Restore
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.ViewInAr
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.colorProfundo
import mx.experiencebt.boletos.ui.evento.ContextoSecciones
import mx.experiencebt.boletos.ui.evento.seccionesPagina
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import androidx.compose.material.icons.outlined.CheckCircle
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Instant

/** Apertura de la venta de la Feria si la API aún no la manda: 15 ene 2027, 10:00 en Puebla. */
internal val AperturaVenta: Instant = Instant.parse("2027-01-15T16:00:00Z")

/**
 * Inicio de evento único: saludo y lo pendiente en una línea → el cartel del evento con su único botón («Abrir QR» si ya
 * hay boleto, «Comprar boletos» o «Avisarme») → mosaico de accesos → «Lo que sigue» con fechas → la ficha del cliente.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaInicio(
    modelo: AppModelo,
    irABoletos: () -> Unit,
    irAInfo: () -> Unit,
    abrirBoleto: (String) -> Unit,
    irACartera: () -> Unit,
    abrirCuenta: () -> Unit,
    abrirAsistente: () -> Unit,
    abrirRecuperar: () -> Unit,
) {
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val config by modelo.config.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val cuenta by modelo.cuenta.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    var ahora by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            ahora = System.currentTimeMillis()
        }
    }
    val listo = carga as? Carga.Listo
    val evento = listo?.evento
    val abierta = listo?.ventaAbierta == true
    // Boleto vigente más próximo: si es de este evento vive en el cartel; si es de otro, va en su propia tarjeta.
    val vigentes = ordenes.filter { it.pagada && !it.pasada(ahora) }.sortedBy { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }
    val propio = vigentes.firstOrNull { it.host == modelo.hostCliente && (it.eventoSlug == null || it.eventoSlug == c.slug) }
    val ajeno = if (propio == null) vigentes.firstOrNull() else null
    val porAceptar = buzon.recibidas.count { it.pendiente(ahora) }

    val esFeria = modelo.hostCliente == Catalogo.HOST_FERIA
    val instante = Instant.ofEpochMilli(ahora)
    val apertura = (evento?.ventaInicia ?: evento?.venta?.siguienteCambio ?: if (esFeria) AperturaVenta else null)
        ?.takeIf { !abierta && it.isAfter(instante) }
    val inicia = (evento?.inicia ?: config.hechos?.inicia ?: propio?.iniciaEn)?.takeIf { it.isAfter(instante) }
    val termina = evento?.termina ?: config.hechos?.termina

    val pagina = config.pagina?.takeIf { !it.versionNueva }
    val abrirMapa = { abrirSede(ctx, c) }
    val contexto = ContextoSecciones(
        sede = c.sede, sedeDetalle = c.direccion, abrirMapa = abrirMapa, irAInfo = irAInfo, comprar = irABoletos,
        ofertas = evento?.ofertas.orEmpty(), enInicio = true,
    )
    val resumen = when {
        porAceptar == 1 -> "Te enviaron un boleto: acéptalo en Mis boletos"
        porAceptar > 1 -> "Te enviaron $porAceptar boletos: acéptalos en Mis boletos"
        propio != null && inicia != null -> "Tu boleto está listo. Es ${cuantoFalta(inicia, instante)}"
        propio != null -> "Tu boleto está listo para la entrada"
        apertura != null -> "La venta abre ${cuantoFalta(apertura, instante)}"
        abierta -> "Los boletos ya están a la venta"
        else -> c.titulo
    }
    val hitos = buildList {
        apertura?.let { add(Hito(it, "Abre la venta en línea", "${Fechas.hora(it)} · ${cuantoFalta(it, instante)}", ColorModulo.Boleto)) }
        inicia?.let { i ->
            val fin = termina?.takeIf { Fechas.diaDe(it, esFin = true).isAfter(Fechas.diaDe(i)) }
            evento?.extra?.puertas?.takeIf { fin == null && it.isBefore(i) }?.let {
                add(Hito(it, "Abren las puertas", Fechas.hora(it), ColorModulo.Aviso))
            }
            add(Hito(i, if (fin != null) "Primer día" else "Empieza", "${Fechas.hora(i)} · ${c.sede.ifBlank { c.titulo }}", ColorModulo.Fecha))
            // Cierra de madrugada: la hoja enseña el último día del evento, no el siguiente.
            if (fin != null) add(Hito(fin.minusSeconds(6 * 3600), "Último día", "Cierra a las ${Fechas.hora(fin)}", ColorModulo.Mapa))
        }
    }
    val accesos = buildList {
        add(AccesoRapido(if (abierta) "Comprar" else "Precios", Icons.Outlined.ConfirmationNumber, ColorModulo.Boleto, accion = irABoletos))
        add(AccesoRapido("Mis boletos", Icons.Outlined.QrCode2, ColorModulo.Fecha, globo = porAceptar, accion = irACartera))
        add(AccesoRapido("Cómo llegar", Icons.Outlined.Place, ColorModulo.Lugar, accion = abrirMapa))
        val fecha = apertura ?: inicia
        if (evento?.extra?.modoMapa == true) {
            add(AccesoRapido("Mapa 3D", Icons.Outlined.ViewInAr, ColorModulo.Mapa, accion = irABoletos))
        } else if (fecha != null) {
            add(
                AccesoRapido("Calendario", Icons.Outlined.CalendarMonth, ColorModulo.Mapa) {
                    Acciones.agendar(ctx, if (apertura != null) "Abre la venta: ${c.titulo}" else c.titulo, fecha, c.web + "/boletos")
                },
            )
        }
        add(AccesoRapido("Asistente", Icons.Outlined.AutoAwesome, ColorModulo.Magia, accion = abrirAsistente))
        add(AccesoRapido("Recuperar", Icons.Outlined.Restore, ColorModulo.Aviso, accion = abrirRecuperar))
        add(
            AccesoRapido("Compartir", Icons.Outlined.Share, ColorModulo.Persona) {
                Acciones.compartir(ctx, listOf(c.titulo, c.fechas).filter { it.isNotBlank() }.joinToString(" · ") + "\n" + c.web)
            },
        )
        add(AccesoRapido("Preguntas", Icons.Outlined.QuestionAnswer, ColorModulo.Neutro, accion = irAInfo))
    }

    PullToRefreshBox(
        isRefreshing = carga is Carga.Cargando,
        onRefresh = {
            modelo.recargar()
            modelo.refrescarCliente()
        },
        modifier = Modifier.fillMaxSize(),
    ) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = Medidas.l)) {
            item {
                CabeceraInicio(cuenta?.nombre, resumen, abrirCuenta, Modifier.statusBarsPadding().padding(horizontal = Medidas.margen))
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

            if (ajeno != null) {
                item { TuAcceso(ajeno, foto = null, abrir = { abrirBoleto(ajeno.publicId) }) }
            }

            item {
                TopeLetra(1.5f) {
                    CartelEvento(
                        modelo, propio, apertura, inicia, abierta, conPrimario = ajeno == null, comprar = irABoletos,
                        abrirBoleto = abrirBoleto,
                    )
                }
            }

            item { MosaicoAccesos(accesos, Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.l)) }

            if (hitos.isNotEmpty()) {
                item {
                    TituloSeccion("Lo que sigue", Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.m))
                }
                item { LoQueSigue(hitos, Modifier.padding(horizontal = Medidas.margen)) }
            }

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

/**
 * El cartel del evento: su arte a sangre con el nombre encima y, debajo, los días que faltan y un solo botón. Con el
 * boleto ya comprado, el botón abre el QR.
 */
@Composable
private fun CartelEvento(
    modelo: AppModelo,
    boleto: OrdenGuardada?,
    apertura: Instant?,
    inicia: Instant?,
    abierta: Boolean,
    /** `false`: el primario de la pantalla ya está en la tarjeta del boleto de otro evento. */
    conPrimario: Boolean,
    comprar: () -> Unit,
    abrirBoleto: (String) -> Unit,
) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val config by modelo.config.collectAsStateWithLifecycle()
    val evento = (carga as? Carga.Listo)?.evento
    val conf = LocalConfiguration.current
    val compacto = conf.screenHeightDp < 760 || conf.screenWidthDp < 380
    val tam = if (compacto) 30.sp else 36.sp
    val conFoto = !c.portada.isNullOrBlank()
    val desde = (evento?.precioMin ?: config.hechos?.ofertas?.filter { it.disponible }?.minOfOrNull { it.precio })?.let { "desde ${pesos(it)}" }

    val estado = when {
        boleto != null -> Icons.Outlined.CheckCircle to if (boleto.accesos > 1) "${boleto.accesos} boletos listos" else "Tu boleto está listo"
        abierta -> Icons.Outlined.ConfirmationNumber to listOfNotNull("A la venta", desde).joinToString(" ")
        else -> null
    }
    // Una foto va a sangre con el nombre encima; un cartel con letras se enseña entero y el nombre baja a la tarjeta.
    val encima = !conFoto || c.portadaEsFoto
    val nombre: @Composable (Color, Color, Modifier) -> Unit = { tinta, segunda, mod ->
        Column(mod) {
            Text(
                c.titulo, style = MaterialTheme.typography.displaySmall.copy(fontSize = tam, lineHeight = tam * 1.08f),
                color = tinta, modifier = Modifier.semantics { heading() },
            )
            val linea = listOf(c.fechas, c.sede).filter { it.isNotBlank() }
            if (linea.isNotEmpty()) {
                Text(linea.joinToString("\n"), style = Dato.normal, color = segunda, modifier = Modifier.padding(top = 6.dp))
            }
        }
    }

    Column(Modifier.padding(horizontal = Medidas.margen).fillMaxWidth().superficie(28.dp)) {
        if (encima) {
            Box(Modifier.fillMaxWidth().heightIn(min = if (!conFoto) 180.dp else if (compacto) 220.dp else 300.dp).background(p.profundo)) {
                if (conFoto) ImagenCliente(c.portada, null, Modifier.matchParentSize(), respaldo = {})
                Box(
                    Modifier.matchParentSize().background(
                        Brush.verticalGradient(
                            0f to Color.Black.copy(alpha = 0.30f), 0.35f to Color.Black.copy(alpha = 0.12f), 1f to Color.Black.copy(alpha = 0.88f),
                        ),
                    ),
                )
                if (estado != null) PastillaVidrio(estado.second, Modifier.align(Alignment.TopStart).padding(Medidas.l), estado.first)
                nombre(
                    Color.White, Color.White.copy(alpha = 0.92f),
                    Modifier.align(Alignment.BottomStart).padding(start = Medidas.margen, end = Medidas.margen, top = 64.dp, bottom = Medidas.l),
                )
            }
        } else {
            Box(Modifier.fillMaxWidth().background(p.profundo), contentAlignment = Alignment.Center) {
                ImagenCliente(
                    c.portada, "Cartel de ${c.titulo}", Modifier.fillMaxWidth().heightIn(min = 150.dp, max = 420.dp),
                    escala = ContentScale.FillWidth, respaldo = {},
                )
            }
            Column(Modifier.padding(start = Medidas.l, end = Medidas.l, top = Medidas.l)) {
                if (estado != null) Pastilla(estado.second, Modifier.padding(bottom = Medidas.m), icono = estado.first, tono = Tono.Exito)
                nombre(p.texto, p.apagado, Modifier)
            }
        }
        Column(Modifier.fillMaxWidth().padding(Medidas.l)) {
            // Con la venta cerrada se cuenta hacia la apertura (es lo que la persona espera); si no, hacia el evento.
            val meta = if (boleto == null) apertura ?: inicia else inicia
            if (meta != null) {
                Row(
                    Modifier.padding(bottom = Medidas.l).semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    AnilloDias(meta)
                    Spacer(Modifier.width(Medidas.l))
                    Column {
                        Text(
                            when {
                                diasHasta(meta) == 0L -> if (meta == apertura) "La venta abre ${cuantoFalta(meta)}" else "El evento es hoy"
                                meta == apertura -> "Para que abra la venta"
                                else -> "Para el evento"
                            },
                            style = MaterialTheme.typography.titleMedium, color = p.texto,
                        )
                        Text(Fechas.diaYHora(meta), style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                    }
                }
            }
            val ancho = Modifier.fillMaxWidth()
            when {
                boleto != null -> BotonPrimario("Abrir QR", { abrirBoleto(boleto.publicId) }, ancho, icono = Icons.Outlined.QrCode2)
                abierta && conPrimario -> BotonPrimario("Comprar boletos", comprar, ancho, icono = Icons.Outlined.ConfirmationNumber)
                abierta -> BotonTonal("Comprar boletos", comprar, ancho, icono = Icons.Outlined.ConfirmationNumber)
                apertura != null -> ControlAviso(modelo, primario = conPrimario, modifier = ancho)
                else -> BotonTonal("Ver boletos", comprar, ancho, icono = Icons.Outlined.ConfirmationNumber)
            }
        }
    }
}
