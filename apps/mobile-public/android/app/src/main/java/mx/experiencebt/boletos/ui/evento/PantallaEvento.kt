package mx.experiencebt.boletos.ui.evento

import kotlinx.coroutines.launch
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.ui.home.ChipCategoria
import mx.experiencebt.boletos.data.cliente.PaginaTienda
import androidx.compose.foundation.lazy.LazyListScope
import mx.experiencebt.boletos.ui.tickets.FilasBoletos
import mx.experiencebt.boletos.ui.tickets.AvisosDeVenta
import mx.experiencebt.boletos.ui.components.TituloSeccion
import androidx.compose.ui.graphics.vector.ImageVector
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.tickets.BarraEleccion
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import mx.experiencebt.boletos.ui.tickets.EsqueletoBoletos
import mx.experiencebt.boletos.ui.home.abrirSede
import mx.experiencebt.boletos.ui.tickets.ErrorEvento
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.remember
import mx.experiencebt.boletos.ui.tickets.FlujoCompra
import mx.experiencebt.boletos.ui.tickets.ConCompra
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.DoorFront
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.withFrameNanos
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.FechasEn
import mx.experiencebt.boletos.data.cliente.VentaResumen
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.RespaldoEvento
import mx.experiencebt.boletos.ui.components.TextoHoja
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.components.LocalAncho

/** Pestañas internas del evento principal (ronda 9 §1.5); las tres últimas solo si `info` trae algo. */
private enum class PestanaEvento(val titulo: String) { Resumen("Resumen"), ElEvento("El evento"), ComoLlegar("Cómo llegar"), Preguntas("Preguntas") }

private val SolapeHoja = 24.dp
private val AnchoCompra = 400.dp

/**
 * Un evento: la foto a sangre y, sobre su orilla, la hoja con el nombre, cuándo y dónde. Los boletos se eligen ahí
 * mismo y la barra de abajo lleva el total; con lugares numerados abre el plano y, si no, va directo a Pagar. Mientras
 * llega el detalle se ve lo que ya decía la cartelera.
 */
@Composable
fun PantallaEvento(
    modelo: AppModelo, cerrar: () -> Unit, verBoleto: (String) -> Unit, irAInfo: () -> Unit = {}, abrirAsistente: () -> Unit = {},
) {
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    if (listo != null) {
        ConCompra(modelo, listo, verBoleto) { flujo -> Detalle(modelo, flujo, null, cerrar, irAInfo, abrirAsistente) }
    } else {
        Detalle(modelo, null, carga as? Carga.Error, cerrar, irAInfo, abrirAsistente)
    }
}

@Composable
private fun Detalle(modelo: AppModelo, flujo: FlujoCompra?, error: Carga.Error?, cerrar: () -> Unit, irAInfo: () -> Unit, abrirAsistente: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val config by modelo.configEvento.collectAsStateWithLifecycle()
    val evento = flujo?.listo?.evento
    val tarjeta = remember(modelo.eventoHost, modelo.eventoSlug) { modelo.resumenAbierto() }
    val resumen = tarjeta.takeIf { evento == null }
    val ancho = LocalAncho.current
    val doble = ancho.doble
    val lista = rememberLazyListState()
    val alcance = rememberCoroutineScope()
    val enlace = "https://${modelo.eventoHost}/events/${modelo.eventoSlug}"
    val foto = evento?.extra?.let { it.banner ?: it.imagen } ?: resumen?.imagen
        ?: modelo.catalogo.takeIf { modelo.activoEsPrincipal && it.portadaEsFoto }?.portada
    val titulo = evento?.titulo ?: resumen?.titulo
    // Lo de abajo se arma después del primer cuadro: abrir pinta solo la foto, los datos y los boletos. Al volver ya está
    // desde el principio, para que la lista caiga donde se dejó.
    var todo by rememberSaveable(modelo.eventoHost, modelo.eventoSlug) { mutableStateOf(false) }
    LaunchedEffect(modelo.eventoHost, modelo.eventoSlug) {
        withFrameNanos { }
        withFrameNanos { }
        todo = true
    }
    val densidad = LocalDensity.current
    var altoFoto by remember { mutableIntStateOf(0) }
    val sobreFoto by remember { derivedStateOf { lista.firstVisibleItemIndex == 0 && lista.firstVisibleItemScrollOffset < altoFoto - with(densidad) { 72.dp.roundToPx() } } }
    // En dos columnas la hora y la batería quedan sobre el menú y la compra, no sobre la foto.
    // En tableta de pie la foto empieza abajo de la barra: la hora cae sobre el menú blanco y la batería sobre la foto.
    val bajoBarra = ancho.grande && !doble
    IconosSistema(sobreFoto && !ancho.grande)

    BoxWithConstraints(Modifier.fillMaxSize().background(p.fondo)) {
        val alto = maxHeight
        val fotoAlto = if (foto == null && (evento != null || error != null)) 200.dp else if (ancho.grande) minOf(alto * 0.42f, 460.dp) else minOf(maxWidth * 0.92f, alto * 0.42f)
        // Nada puede quedar bajo la barra: la lista termina donde ella empieza.
        Column(Modifier.fillMaxSize().then(if (bajoBarra) Modifier.statusBarsPadding() else Modifier)) {
            Row(Modifier.weight(1f)) {
                LazyColumn(Modifier.weight(1f).fillMaxHeight(), state = lista, contentPadding = PaddingValues(bottom = Medidas.xl)) {
                    item(key = "foto") {
                        Box {
                            Box(Modifier.fillMaxWidth().height(fotoAlto).background(p.profundo).onSizeChanged { altoFoto = it.height }) {
                                // La foto de la tarjeta ya está en memoria: se ve al instante mientras llega la grande.
                                ImagenCliente(foto, titulo, Modifier.matchParentSize(), previa = tarjeta?.cartel) { RespaldoEvento(titulo, Modifier.matchParentSize()) }
                                Box(Modifier.fillMaxWidth().height(110.dp).background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.4f), Color.Transparent))))
                            }
                            Column(
                                Modifier.padding(top = fotoAlto - SolapeHoja).fillMaxWidth()
                                    .clip(RoundedCornerShape(topStart = SolapeHoja, topEnd = SolapeHoja)).background(p.fondo)
                                    .padding(horizontal = Medidas.margen).padding(top = Medidas.xl),
                            ) {
                                when {
                                    evento != null -> Cabecera(
                                        evento.titulo, evento.inicia, evento.termina, evento.extra.sede?.nombre, evento.extra.sede?.ciudad,
                                        agendar = { evento.inicia?.let { Acciones.agendar(ctx, evento.titulo, it, enlace) } },
                                        llegar = { evento.extra.sede?.let { Acciones.abrirMapa(ctx, it.consultaMapa) } },
                                        reloj = evento.reloj,
                                    )
                                    resumen != null -> Cabecera(resumen.titulo, resumen.inicia, resumen.termina, resumen.sede, resumen.ciudad, reloj = resumen.reloj)
                                    error == null -> EsqueletoCabecera()
                                }
                            }
                        }
                    }
                    if (error != null) item(key = "error") {
                        Column(Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.l)) {
                            ErrorEvento(error, modelo::recargar)
                            if (error.noEncontrado) BotonTonal("Ver otros eventos", onClick = cerrar, modifier = Modifier.fillMaxWidth().padding(top = Medidas.l))
                        }
                    }
                    if (flujo != null && evento != null) {
                        estadoEvento(evento)
                        if (!doble) item(key = "boletos") { Boletos(flujo, Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.xl)) }
                        if (todo) cuerpoEvento(
                            modelo, evento, config.pagina?.takeIf { modelo.activoEsPrincipal && !it.versionNueva },
                            abrirMapa = { evento.extra.sede?.let { Acciones.abrirMapa(ctx, it.consultaMapa) } ?: abrirSede(ctx, modelo.catalogo) }, irAInfo,
                        )
                        if (todo && modelo.marketplace) item(key = "tu-dia") {
                            GrupoModulos(Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.xl)) {
                                Divisor()
                                FilaModulo(Modulo.Calendario, "Tu día en el evento", "Horarios, reglas y cómo llegar", onClick = irAInfo)
                                FilaModulo(Modulo.Asistente, "Pregúntale al asistente", "Responde con lo que publicó el organizador", divisor = true, onClick = abrirAsistente)
                            }
                        }
                    } else if (error == null) {
                        item(key = "esqueleto") { Column(Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.xl)) { EsqueletoBoletos() } }
                    }
                }
                // En horizontal la compra va en su propia columna, siempre a la vista.
                if (doble && flujo != null) {
                    Box(Modifier.width(1.dp).fillMaxHeight().background(p.linea))
                    Column(Modifier.width(AnchoCompra).fillMaxHeight().statusBarsPadding()) {
                        Boletos(flujo, Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = Medidas.margen, vertical = Medidas.xl))
                        BarraEleccion(flujo, elegir = if (flujo.mapa != null) ({ flujo.abrirLugares(null) }) else null)
                    }
                }
            }
            if (!doble && flujo != null) {
                BarraEleccion(flujo, elegir = { if (flujo.mapa != null) flujo.abrirLugares(null) else alcance.launch { lista.animateScrollToItem(0, altoFoto) } })
            }
        }
        // Ya sin foto debajo, los botones y la hora van sobre el fondo de la pantalla.
        BotonesEvento(modelo, evento, titulo, enlace, sobreFoto, cerrar, Modifier.background(if (sobreFoto) Color.Transparent else p.fondo).padding(end = if (doble && flujo != null) AnchoCompra else 0.dp))
    }
}

/** Atrás, guardar y compartir, siempre a la mano sobre la foto. */
@Composable
private fun BotonesEvento(modelo: AppModelo, e: Evento?, titulo: String?, enlace: String, sobreFoto: Boolean, cerrar: () -> Unit, modifier: Modifier) {
    val ctx = LocalContext.current
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    val guardado = AppModelo.llaveFavorito(modelo.eventoHost, modelo.eventoSlug) in favoritos
    Row(modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(Medidas.s)) {
        BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", cerrar, vidrio = sobreFoto)
        Spacer(Modifier.weight(1f))
        BotonRedondo(
            if (guardado) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder, if (guardado) "Quitar de Guardados" else "Guardar evento",
            {
                val estado = e?.venta?.estado?.uppercase()
                val apertura = if (e != null && !e.venta.puedeComprar && (estado == "ANNOUNCED" || estado == "PRESALE")) e.ventaInicia ?: e.venta.siguienteCambio else null
                modelo.alternarFavorito(modelo.eventoHost, modelo.eventoSlug, titulo, apertura)
            },
            vidrio = sobreFoto,
        )
        BotonRedondo(Icons.Outlined.Share, "Compartir evento", { Acciones.compartir(ctx, listOfNotNull(titulo, enlace).joinToString("\n")) }, vidrio = sobreFoto)
    }
}

/** El nombre y, en renglones de ícono, cuándo es y dónde. */
@Composable
private fun Cabecera(
    titulo: String, inicia: java.time.Instant?, termina: java.time.Instant?, sede: String?, ciudad: String?, agendar: (() -> Unit)? = null, llegar: (() -> Unit)? = null,
    reloj: FechasEn = Fechas,
) {
    val p = LocalPaleta.current
    TopeLetra(1.5f) {
        Text(
            titulo, style = MaterialTheme.typography.displaySmall.copy(fontSize = 30.sp, lineHeight = 34.sp), color = p.texto,
            modifier = Modifier.semantics { heading() },
        )
    }
    Spacer(Modifier.height(Medidas.s))
    if (inicia != null) {
        val varios = termina != null && reloj.diaDe(termina, esFin = true) != reloj.diaDe(inicia)
        Dato(Icons.Outlined.CalendarMonth, if (varios) reloj.rango(inicia, termina) else reloj.larga(inicia), if (agendar != null) "Agendar" else null, agendar, "Agregar al calendario")
    }
    val lugar = listOfNotNull(sede, ciudad).filter { it.isNotBlank() }.distinct().joinToString(", ")
    if (lugar.isNotEmpty()) Dato(Icons.Outlined.Place, lugar, "Cómo llegar", llegar)
}

@Composable
private fun Dato(icono: ImageVector, texto: String, accion: String?, tocar: (() -> Unit)?, queHace: String? = accion) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth().then(if (tocar != null) Modifier.clickable(role = Role.Button, onClickLabel = queHace, onClick = tocar) else Modifier).heightIn(min = 48.dp).padding(vertical = Medidas.xs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icono, null, tint = p.apagado, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Medidas.m))
        // Con letra grande la acción baja a su propio renglón.
        val grande = accion != null && LocalDensity.current.fontScale >= 1.4f
        Column(Modifier.weight(1f)) {
            Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.texto)
            if (tocar != null && grande) Text(accion.orEmpty(), style = MaterialTheme.typography.titleSmall, color = p.enlace)
        }
        if (tocar != null && accion != null && !grande) {
            Spacer(Modifier.width(Medidas.m))
            Text(accion, style = MaterialTheme.typography.titleSmall, color = p.enlace)
        }
    }
}

@Composable
private fun Boletos(flujo: FlujoCompra, modifier: Modifier) {
    Column(modifier) {
        TituloSeccion("Boletos")
        Spacer(Modifier.height(Medidas.xs))
        // «Agendar» ya está arriba, junto a la fecha.
        AvisosDeVenta(flujo.modelo, flujo.listo, calendario = flujo.listo.evento.inicia == null)
        FilasBoletos(flujo)
    }
}

/** Cancelado o con otra fecha: lo primero que se dice. */
private fun LazyListScope.estadoEvento(e: Evento) {
    val (icono, titulo, texto) = when (e.extra.estado.uppercase()) {
        "CANCELLED" -> Triple(Icons.Outlined.EventBusy, "Este evento fue cancelado", "Si compraste, te escribiremos al correo de tu compra.")
        "RESCHEDULED", "POSTPONED" -> Triple(Icons.Outlined.CalendarMonth, "Cambió de fecha", "Tus boletos siguen siendo válidos.")
        else -> return
    }
    item(key = "estado") { Franja(icono, titulo, Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.l), texto = texto) }
}

private fun LazyListScope.cuerpoEvento(modelo: AppModelo, e: Evento, pagina: PaginaTienda?, abrirMapa: () -> Unit, irAInfo: () -> Unit) {
    val info = pagina?.info
    val pestanas = buildList {
        add(PestanaEvento.Resumen)
        if (info?.elEvento == true) add(PestanaEvento.ElEvento)
        if (info?.comoLlegar == true) add(PestanaEvento.ComoLlegar)
        if (info != null && info.faq.isNotEmpty()) add(PestanaEvento.Preguntas)
    }
    item(key = "contenido") {
        var activa by rememberSaveable { mutableStateOf(PestanaEvento.Resumen) }
        Column {
            if (pestanas.size > 1) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.s),
                    modifier = Modifier.padding(top = Medidas.xl),
                ) { items(pestanas, key = { it.name }) { t -> ChipCategoria(t.titulo, t == activa) { activa = t } } }
            }
            when (activa) {
                PestanaEvento.Resumen -> Resumen(e)
                PestanaEvento.ElEvento -> info?.let { ElEvento(it) }
                PestanaEvento.ComoLlegar -> info?.let { ComoLlegar(e, it) }
                PestanaEvento.Preguntas -> info?.let { Acordeon(it.faq, Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl)) }
            }
        }
    }
    if (pagina != null) {
        val x = e.extra
        seccionesPagina(
            pagina.secciones,
            // Las ofertas ya van arriba; el cierre no: la barra fija tiene el primario.
            ContextoSecciones(
                sede = x.sede?.nombre ?: modelo.catalogo.sede, sedeDetalle = x.sede?.direccion ?: modelo.catalogo.direccion,
                abrirMapa = abrirMapa, irAInfo = irAInfo, comprar = null, ofertas = e.ofertas, enInicio = true, cierre = false,
            ),
        )
    }
}

internal fun ventaDe(e: Evento): VentaResumen = VentaResumen(
    estado = e.venta.estado, puedeComprar = e.venta.puedeComprar, mensaje = e.extra.mensajeVenta,
    siguienteCambio = e.venta.siguienteCambio, cuentaRegresiva = e.extra.cuentaRegresiva, requiereCodigo = e.extra.requiereCodigo,
    abre = e.apertura,
)

@Composable
private fun Resumen(e: Evento) {
    val p = LocalPaleta.current
    val x = e.extra
    var verMas by rememberSaveable { mutableStateOf(false) }
    var terminos by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.padding(horizontal = Medidas.margen)) {
        val descripcion = e.descripcion?.trim()?.takeIf { it.isNotEmpty() }
        if (descripcion != null) {
            Text(
                descripcion, style = MaterialTheme.typography.bodyLarge, color = p.texto,
                maxLines = if (verMas) Int.MAX_VALUE else 5, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = Medidas.xl),
            )
            if (!verMas && descripcion.length > 240) {
                Text(
                    "Ver más", style = MaterialTheme.typography.labelLarge, color = p.enlace,
                    modifier = Modifier.heightIn(min = 48.dp).clickable(role = Role.Button) { verMas = true }.padding(vertical = Medidas.m),
                )
            }
        }

        if (x.puertas != null || x.organizacion != null) {
            Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Detalles", seccion = true) {
                x.puertas?.let { Fila("Puertas", icono = Icons.Outlined.DoorFront, dato = e.reloj.hora(it)) }
                x.organizacion?.let { org ->
                    Fila(
                        org, icono = if (x.verificado) Icons.Outlined.Verified else Icons.Outlined.Info,
                        subtitulo = if (x.verificado) "Organizador verificado" else "Organizador", divisor = x.puertas != null,
                    )
                }
            }
        }

        val politicas = x.reembolsable != null || x.transferible != null || !x.legal.isNullOrBlank()
        if (politicas) {
            Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Políticas", seccion = true) {
                var primera = true
                x.reembolsable?.let {
                    Fila(
                        "Reembolsos", icono = Icons.AutoMirrored.Outlined.Undo, dato = if (it) "Sí" else "No",
                        subtitulo = if (it) "Todo menos el cargo por servicio" else null,
                    )
                    primera = false
                }
                x.transferible?.let {
                    Fila("Transferible", icono = Icons.Outlined.SwapHoriz, dato = if (it) "Sí" else "No", divisor = !primera)
                    primera = false
                }
                if (!x.legal.isNullOrBlank()) {
                    Fila("Términos del evento", icono = Icons.Outlined.Description, chevron = true, divisor = !primera, onClick = { terminos = true })
                }
            }
        }
    }
    if (terminos) {
        HojaSimple(onCerrar = { terminos = false }) {
            TituloHoja("Términos del evento")
            Spacer(Modifier.height(Medidas.m))
            TextoHoja(x.legal.orEmpty())
            Spacer(Modifier.height(Medidas.l))
            BotonTonal("Entendido", onClick = { terminos = false }, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun ElEvento(info: mx.experiencebt.boletos.data.cliente.InfoPagina) {
    val p = LocalPaleta.current
    Column(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl), verticalArrangement = Arrangement.spacedBy(Medidas.m)) {
        info.acerca.forEach { Text(it, style = MaterialTheme.typography.bodyLarge, color = p.texto) }
        if (info.publico.isNotBlank()) Fila("Para quién", subtitulo = info.publico)
        if (info.programa.isNotEmpty()) {
            Grupo(encabezado = "Programa") {
                info.programa.forEachIndexed { i, m ->
                    Fila(m.titulo, subtitulo = m.detalle.takeIf { it.isNotBlank() }, dato = m.hora.takeIf { it.isNotBlank() }, divisor = i > 0)
                }
            }
        }
        if (info.anfitrion.isNotBlank()) Text(info.anfitrion, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
    }
}

@Composable
private fun ComoLlegar(e: Evento, info: mx.experiencebt.boletos.data.cliente.InfoPagina) {
    val ctx = LocalContext.current
    Column(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl), verticalArrangement = Arrangement.spacedBy(Medidas.xl)) {
        e.extra.sede?.let { s ->
            Grupo(encabezado = "Sede") {
                Fila(s.nombre, icono = Icons.Outlined.Place, subtitulo = "Abrir en Mapas", chevron = true, onClick = { Acciones.abrirMapa(ctx, s.consultaMapa) })
            }
        }
        if (info.transporte.isNotEmpty()) {
            Grupo(encabezado = "Transporte") {
                info.transporte.forEachIndexed { i, (t, d) -> Fila(t, subtitulo = d.takeIf { it.isNotBlank() }, divisor = i > 0) }
            }
        }
        if (info.servicios.isNotEmpty()) {
            Grupo(encabezado = "Servicios") {
                info.servicios.forEachIndexed { i, (t, d) -> Fila(t, subtitulo = d.takeIf { it.isNotBlank() }, divisor = i > 0) }
            }
        }
        if (info.reglas.isNotEmpty()) {
            Grupo(encabezado = "Reglas") {
                info.reglas.forEachIndexed { i, r -> Fila(r, divisor = i > 0) }
            }
        }
    }
}

@Composable
private fun EsqueletoCabecera() {
    val p = LocalPaleta.current
    Column(verticalArrangement = Arrangement.spacedBy(Medidas.m)) {
        Box(Modifier.fillMaxWidth(0.7f).height(28.dp).clip(CircleShape).background(p.superficie2))
        Box(Modifier.fillMaxWidth(0.55f).height(16.dp).clip(CircleShape).background(p.superficie2))
        Box(Modifier.fillMaxWidth(0.45f).height(16.dp).clip(CircleShape).background(p.superficie2))
    }
}
