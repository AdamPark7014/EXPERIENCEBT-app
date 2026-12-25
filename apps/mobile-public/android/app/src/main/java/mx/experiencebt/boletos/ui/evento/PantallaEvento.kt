package mx.experiencebt.boletos.ui.evento

import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Evento
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.VentaResumen
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.EstadoEspera
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.plataforma.VolverPlataforma
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.TextoHoja
import mx.experiencebt.boletos.ui.components.Tono
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.sinCortes
import mx.experiencebt.boletos.ui.home.PastillaEvento
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.components.LocalAncho
import mx.experiencebt.boletos.ui.components.superficie

/** Pestañas internas del detalle del evento principal (ronda 9 §1.5); las tres últimas solo si `info` trae algo. */
private enum class PestanaEvento(val titulo: String) { Resumen("Resumen"), ElEvento("El evento"), ComoLlegar("Cómo llegar"), Preguntas("Preguntas") }

/**
 * Detalle de un evento cualquiera del cliente (ronda 9 §1.4): cartel, fecha en mono, puertas, sede con «Cómo llegar»,
 * organizador, descripción, boletos, políticas y, si es el evento principal, las secciones de la ficha IA. Barra fija
 * con «Desde $X» y un solo primario según el estado de la venta.
 */
@Composable
fun PantallaEvento(modelo: AppModelo, cerrar: () -> Unit, comprar: () -> Unit, irAInfo: () -> Unit = {}, abrirAsistente: () -> Unit = {}) {
    val p = LocalPaleta.current
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val config by modelo.configEvento.collectAsStateWithLifecycle()
    val listo = carga as? Carga.Listo
    val ctx = LocalContext.current
    val enlace = "https://${modelo.eventoHost}/events/${modelo.eventoSlug}"
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    val guardado = mx.experiencebt.boletos.ui.AppModelo.llaveFavorito(modelo.eventoHost, modelo.eventoSlug) in favoritos

    val doble = LocalAncho.current.doble
    Box(Modifier.fillMaxSize().background(p.fondo)) {
        // En horizontal la compra va en su propia columna, siempre a la vista, como en la web.
        LazyColumn(
            Modifier.fillMaxSize().padding(end = if (doble && listo != null) AnchoCompra else 0.dp),
            contentPadding = PaddingValues(bottom = if (doble) Medidas.xxl else 112.dp),
        ) {
            item {
                Row(
                    Modifier.statusBarsPadding().fillMaxWidth()
                        .padding(start = if (modelo.marketplace) Medidas.margen else Medidas.s, end = Medidas.s, top = Medidas.xs, bottom = Medidas.s),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    // El evento lleva la marca de su cliente; la salida siempre dice en qué app se está.
                    if (modelo.marketplace) {
                        VolverPlataforma(cerrar)
                    } else {
                        IconButton(onClick = cerrar) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", tint = p.texto) }
                    }
                    Spacer(Modifier.weight(1f))
                    val e = listo?.evento
                    if (e?.inicia != null) {
                        IconButton(onClick = { Acciones.agendar(ctx, e.titulo, e.inicia, enlace) }) {
                            Icon(Icons.Outlined.CalendarMonth, "Agregar al calendario", tint = p.texto)
                        }
                    }
                    // Guardados (§2.6): local, por host y slug.
                    IconButton(onClick = {
                        val estado = e?.venta?.estado?.uppercase()
                        val apertura = if (e != null && !e.venta.puedeComprar && (estado == "ANNOUNCED" || estado == "PRESALE")) {
                            e.ventaInicia ?: e.venta.siguienteCambio
                        } else {
                            null
                        }
                        modelo.alternarFavorito(modelo.eventoHost, modelo.eventoSlug, e?.titulo, apertura)
                    }) {
                        Icon(
                            if (guardado) Icons.Outlined.Favorite else Icons.Outlined.FavoriteBorder,
                            if (guardado) "Quitar de Guardados" else "Guardar evento", tint = p.texto,
                        )
                    }
                    IconButton(onClick = { Acciones.compartir(ctx, listOfNotNull(e?.titulo, enlace).joinToString("\n")) }) {
                        Icon(Icons.Outlined.Share, "Compartir evento", tint = p.texto)
                    }
                }
            }
            when {
                listo != null -> {
                    val sede = listo.evento.extra.sede
                    val abrirMapa = {
                        if (sede != null) Acciones.abrirMapa(ctx, sede.consultaMapa) else mx.experiencebt.boletos.ui.home.abrirSede(ctx, modelo.catalogo)
                    }
                    contenidoEvento(
                        modelo, listo, config.pagina?.takeIf { modelo.activoEsPrincipal && !it.versionNueva }, comprar, abrirMapa, irAInfo,
                    )
                    if (modelo.marketplace) item(key = "tu-dia") {
                        GrupoModulos(Modifier.padding(horizontal = Medidas.margen).padding(top = Medidas.xl)) {
                            FilaModulo(Modulo.Calendario, "Tu día en el evento", "Horarios, reglas y cómo llegar", onClick = irAInfo)
                            FilaModulo(Modulo.Asistente, "Pregúntale al asistente", "Responde con lo que publicó el organizador", divisor = true, onClick = abrirAsistente)
                        }
                    }
                }
                carga is Carga.Error -> item {
                    val e = carga as Carga.Error
                    Column(Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.xl)) {
                        Franja(
                            if (e.noEncontrado) Icons.Outlined.EventBusy else Icons.Outlined.WifiOff,
                            when {
                                e.noEncontrado -> "Este evento ya no está disponible"
                                e.sinRed -> "Sin conexión"
                                else -> "No pudimos cargar el evento"
                            },
                            texto = if (e.noEncontrado) "Puede que ya haya pasado o que el organizador lo haya retirado." else e.mensaje,
                        )
                        Spacer(Modifier.height(Medidas.l))
                        if (e.noEncontrado) {
                            BotonTonal("Ver otros eventos", onClick = cerrar, modifier = Modifier.fillMaxWidth())
                        } else {
                            BotonTonal("Reintentar", onClick = modelo::recargar, modifier = Modifier.fillMaxWidth())
                        }
                    }
                }
                else -> item { EsqueletoDetalle() }
            }
        }

        if (listo != null) {
            if (doble) PanelCompra(modelo, listo, comprar, Modifier.align(Alignment.TopEnd)) else BarraCompra(modelo, listo, comprar, Modifier.align(Alignment.BottomCenter))
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.contenidoEvento(
    modelo: AppModelo,
    listo: Carga.Listo,
    pagina: mx.experiencebt.boletos.data.cliente.PaginaTienda?,
    comprar: () -> Unit,
    abrirMapa: () -> Unit,
    irAInfo: () -> Unit,
) {
    val e = listo.evento
    val x = e.extra
    item(key = "estado") {
        when (x.estado.uppercase()) {
            "CANCELLED" -> Franja(
                Icons.Outlined.EventBusy, "Este evento fue cancelado",
                Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                texto = "Si compraste, te escribiremos al correo de tu compra.",
            )
            "RESCHEDULED", "POSTPONED" -> Franja(
                Icons.Outlined.CalendarMonth, "Cambió de fecha",
                Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                texto = "Tus boletos siguen siendo válidos.",
            )
        }
    }
    item(key = "cartel") { Cartel(e) }
    item(key = "cabecera") { Cabecera(modelo, e, pagina) }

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
                    contentPadding = PaddingValues(horizontal = Medidas.margen),
                    horizontalArrangement = Arrangement.spacedBy(Medidas.s),
                    modifier = Modifier.padding(top = Medidas.l),
                ) {
                    items(pestanas) { t -> ChipPestana(t.titulo, t == activa) { activa = t } }
                }
            }
            when (activa) {
                PestanaEvento.Resumen -> Resumen(modelo, e)
                PestanaEvento.ElEvento -> info?.let { ElEvento(it) }
                PestanaEvento.ComoLlegar -> info?.let { ComoLlegar(modelo, e, it) }
                PestanaEvento.Preguntas -> info?.let { Acordeon(it.faq, Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl)) }
            }
        }
    }
    if (pagina != null) {
        val ctxSecciones = ContextoSecciones(
            sede = x.sede?.nombre ?: modelo.catalogo.sede,
            sedeDetalle = x.sede?.direccion ?: modelo.catalogo.direccion,
            abrirMapa = abrirMapa,
            irAInfo = irAInfo,
            comprar = comprar,
            ofertas = e.ofertas,
            // Las ofertas ya van arriba; el cierre no: la barra fija tiene el primario.
            enInicio = true,
            cierre = false,
        )
        seccionesPagina(pagina.secciones, ctxSecciones)
    }
}

/** Cartel 4:5 (`bannerImage` > `image`); sin imagen, la superficie `deep` con el título. */
@Composable
private fun Cartel(e: Evento) {
    val p = LocalPaleta.current
    val url = e.extra.banner ?: e.extra.imagen
    val ancho = LocalAncho.current
    Box(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen), contentAlignment = Alignment.Center) {
        val forma = RoundedCornerShape(Medidas.radioPase)
        Box(Modifier.fillMaxWidth().aspectRatio(if (ancho.grande) 1.9f else if (url != null) 1.4f else 1.6f).clip(forma).background(p.profundo)) {
            if (url != null) {
                ImagenCliente(url, e.titulo, Modifier.matchParentSize())
            } else {
                Text(
                    e.titulo, style = MaterialTheme.typography.headlineMedium, color = Color.White,
                    modifier = Modifier.align(Alignment.BottomStart).padding(Medidas.xl),
                )
            }
        }
    }
}

@Composable
private fun Cabecera(modelo: AppModelo, e: Evento, pagina: mx.experiencebt.boletos.data.cliente.PaginaTienda?) {
    val p = LocalPaleta.current
    val x = e.extra
    Column(Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl)) {
        val kicker = pagina?.heroe?.kicker?.takeIf { it.isNotBlank() } ?: Cartelera.categoria(x.categoria)
        if (kicker != null) Etiqueta(kicker)
        Text(
            e.titulo, style = MaterialTheme.typography.displaySmall.copy(fontSize = 30.sp, lineHeight = 34.sp), color = p.texto,
            modifier = Modifier.padding(top = Medidas.xs).semantics { heading() },
        )
        val fecha = e.inicia?.let { i ->
            val t = e.termina
            if (t != null && Fechas.diaDe(t, esFin = true) != Fechas.diaDe(i)) Fechas.rango(i, t) else Fechas.diaYHora(i)
        }
        // Baja por el «·» si no cabe: con todo pegado, la letra grande partía la hora («20:3 / 0»).
        if (fecha != null) Text(sinCortes(fecha).replace("\u00A0·\u00A0", " ·\u00A0"), style = Dato.normal, color = p.texto, modifier = Modifier.padding(top = Medidas.s))
        x.puertas?.let { Text("Puertas " + Fechas.hora(it), style = MaterialTheme.typography.bodyMedium, color = p.apagado) }
        val venta = ventaDe(e)
        val restantes = e.ofertas.sumOf { it.restantes.coerceAtLeast(0) }.takeIf { e.ofertas.isNotEmpty() }
        Cartelera.pastilla(venta, restantes)?.let {
            Spacer(Modifier.height(Medidas.m))
            PastillaEvento(it)
        }
    }
}

internal fun ventaDe(e: Evento): VentaResumen = VentaResumen(
    estado = e.venta.estado, puedeComprar = e.venta.puedeComprar, mensaje = e.extra.mensajeVenta,
    siguienteCambio = e.venta.siguienteCambio, cuentaRegresiva = e.extra.cuentaRegresiva, requiereCodigo = e.extra.requiereCodigo,
)

@Composable
private fun Resumen(modelo: AppModelo, e: Evento) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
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
                    "Ver más", style = MaterialTheme.typography.labelLarge, color = p.acentoTexto,
                    modifier = Modifier.heightIn(min = 48.dp).clickable(role = Role.Button) { verMas = true }.padding(vertical = Medidas.m),
                )
            }
        }

        val sede = x.sede
        Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Detalles", seccion = true) {
            var primera = true
            if (sede != null) {
                Fila(
                    sede.nombre, icono = Icons.Outlined.Place,
                    subtitulo = listOfNotNull(sede.direccion?.takeIf { it.isNotBlank() } ?: sede.ciudad, "Cómo llegar").joinToString(" · "),
                    chevron = true, onClick = { Acciones.abrirMapa(ctx, sede.consultaMapa) },
                )
                primera = false
            }
            x.puertas?.let {
                Fila("Puertas", icono = Icons.Outlined.DoorFront, dato = Fechas.hora(it), divisor = !primera)
                primera = false
            }
            x.organizacion?.let { org ->
                Fila(
                    org, icono = if (x.verificado) Icons.Outlined.Verified else Icons.Outlined.Info,
                    subtitulo = if (x.verificado) "Organizador verificado" else "Organizador", divisor = !primera,
                )
            }
        }

        if (e.ofertas.isNotEmpty()) {
            val ordenadas = e.ofertas.sortedBy { if (it.disponible && it.restantes != 0) 0 else 1 }
            Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Boletos", seccion = true) {
                ordenadas.forEachIndexed { i, o ->
                    val agotada = !o.disponible || o.restantes == 0
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(o.nombre, style = MaterialTheme.typography.titleMedium, color = if (agotada) p.apagado else p.texto, modifier = Modifier.weight(1f))
                        if (agotada) {
                            Pastilla("Agotado")
                        } else {
                            Text(pesos(o.precio), style = Dato.chico, color = p.texto)
                        }
                    }
                    if (i < ordenadas.lastIndex) Divisor()
                }
            }
        }

        val politicas = x.reembolsable != null || x.transferible != null || !x.legal.isNullOrBlank()
        if (politicas) {
            Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Políticas", seccion = true) {
                var primera = true
                x.reembolsable?.let {
                    Fila("Reembolsos", icono = Icons.AutoMirrored.Outlined.Undo, dato = if (it) "Sí" else "No")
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
        if (info.publico.isNotBlank()) Fila("Para quién", subtitulo = info.publico, modifier = Modifier.clip(RoundedCornerShape(Medidas.radioFila)).background(p.superficie2))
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
private fun ComoLlegar(modelo: AppModelo, e: Evento, info: mx.experiencebt.boletos.data.cliente.InfoPagina) {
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
private fun ChipPestana(texto: String, activa: Boolean, alTocar: () -> Unit) {
    val p = LocalPaleta.current
    Box(
        Modifier.heightIn(min = 48.dp).clip(CircleShape).clickable(role = Role.Tab, onClick = alTocar).semantics { selected = activa },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            texto, style = MaterialTheme.typography.labelLarge, color = if (activa) p.fondo else p.texto,
            modifier = Modifier.clip(CircleShape).background(if (activa) p.texto else p.superficie2).padding(horizontal = 16.dp, vertical = 10.dp),
        )
    }
}

/**
 * Barra fija: «Desde $450» en mono y el primario según `sale` (ronda 9 §1.4): se puede comprar → «Comprar boletos»;
 * anunciado o preventa del evento principal → «Avisarme»; cerrado, en pausa o agotado → el mensaje, sin primario.
 */
@Composable
private fun BarraCompra(modelo: AppModelo, listo: Carga.Listo, comprar: () -> Unit, modifier: Modifier) {
    val p = LocalPaleta.current
    val e = listo.evento
    val desde = e.precioMin ?: e.ofertas.filter { it.disponible }.minOfOrNull { it.precio }
    Column(modifier.fillMaxWidth().background(p.superficie)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(p.linea))
        Row(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = Medidas.margen, vertical = Medidas.m),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                if (desde != null) {
                    Etiqueta("Desde")
                    Text(pesos(desde), style = Dato.medio, color = p.texto, maxLines = 1)
                }
            }
            Spacer(Modifier.width(Medidas.m))
            AccionCompra(modelo, listo, comprar)
        }
    }
}

/** La única acción de compra según la venta; la comparten la barra de abajo y la columna de tableta. */
@Composable
private fun AccionCompra(modelo: AppModelo, listo: Carga.Listo, comprar: () -> Unit, completo: Boolean = false) {
    val p = LocalPaleta.current
    val e = listo.evento
    val agotado = e.ofertas.isNotEmpty() && e.ofertas.none { it.disponible && it.restantes != 0 }
    val estado = e.venta.estado.uppercase()
    var espera by rememberSaveable { mutableStateOf(false) }
    if (espera) HojaEspera(modelo) { espera = false }
    fun ancho(minimo: androidx.compose.ui.unit.Dp): Modifier = if (completo) Modifier.fillMaxWidth() else Modifier.widthIn(min = minimo)
    when {
        estado == "CANCELLED" || estado == "PAST" -> Unit
        // Agotado (§2.5): la lista de espera es la única acción; la pastilla dice por qué.
        agotado && completo -> BotonPrimario("Lista de espera", onClick = { espera = true }, modifier = Modifier.fillMaxWidth())
        agotado -> Row(verticalAlignment = Alignment.CenterVertically) {
            Pastilla("Agotado", tono = Tono.Neutro)
            Spacer(Modifier.width(Medidas.s))
            BotonPrimario("Lista de espera", onClick = { espera = true }, modifier = ancho(160.dp))
        }
        listo.ventaAbierta -> BotonPrimario("Comprar boletos", onClick = comprar, modifier = ancho(180.dp))
        e.extra.requiereCodigo -> Text("Venta con código", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        (estado == "ANNOUNCED" || estado == "PRESALE") && modelo.puedeAvisar ->
            ControlAviso(modelo, primario = true, compacto = !completo, modifier = ancho(160.dp))
        else -> Text(
            e.extra.mensajeVenta ?: Cartelera.pastilla(ventaDe(e), null)?.texto ?: "Venta no disponible",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = if (completo) 4 else 2,
            modifier = if (completo) Modifier else Modifier.widthIn(max = 200.dp),
        )
    }
}

private val AnchoCompra = 372.dp

/** Tableta en horizontal: la compra en una tarjeta a la derecha, fija mientras el evento se desplaza. */
@Composable
private fun PanelCompra(modelo: AppModelo, listo: Carga.Listo, comprar: () -> Unit, modifier: Modifier) {
    val p = LocalPaleta.current
    val e = listo.evento
    Column(
        modifier.width(AnchoCompra).statusBarsPadding().padding(start = Medidas.xs, end = Medidas.margen, top = 68.dp)
            .superficie(Medidas.radioPase).padding(Medidas.margen),
    ) {
        val desde = e.precioMin ?: e.ofertas.filter { it.disponible }.minOfOrNull { it.precio }
        if (desde != null) {
            Etiqueta("Desde")
            Text(pesos(desde), style = MaterialTheme.typography.displaySmall, color = p.texto, maxLines = 1)
            Text("Por boleto. El total con cargos lo ves antes de pagar.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            Spacer(Modifier.height(Medidas.l))
        }
        AccionCompra(modelo, listo, comprar, completo = true)
    }
}

/** «Avisarme si se liberan» (§2.5): correo y `POST /waitlist/join`. */
@Composable
private fun HojaEspera(modelo: AppModelo, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val estado by modelo.espera.collectAsStateWithLifecycle()
    var correo by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val correoOk = android.util.Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    HojaSimple(onCerrar = {
        if (estado is EstadoEspera.Lista) modelo.reiniciarEspera()
        cerrar()
    }) {
        if (estado is EstadoEspera.Lista) {
            IconoCirculo(Icons.Outlined.CheckCircle, lado = 64.dp, tinta = p.exito)
            Spacer(Modifier.height(Medidas.l))
            TituloHoja("Te anotamos en la lista de espera")
            Spacer(Modifier.height(Medidas.s))
            TextoHoja("Si se liberan boletos, te escribimos a tu correo. Apartarte en la lista no tiene costo.")
            Spacer(Modifier.height(Medidas.xl))
            BotonTonal("Entendido", onClick = {
                modelo.reiniciarEspera()
                cerrar()
            }, modifier = Modifier.fillMaxWidth())
            return@HojaSimple
        }
        TituloHoja("Avisarme si se liberan")
        Spacer(Modifier.height(Medidas.s))
        TextoHoja("Cuando alguien libere boletos de este evento, te escribimos. Solo eso.")
        Spacer(Modifier.height(Medidas.l))
        OutlinedTextField(
            value = correo, onValueChange = { correo = it.take(255) }, label = { Text("Correo electrónico") }, singleLine = true,
            isError = intento && !correoOk, supportingText = if (intento && !correoOk) ({ Text("Revisa tu correo") }) else null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Done),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
                unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
            ),
            shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
        )
        (estado as? EstadoEspera.Error)?.let {
            Text(it.mensaje, style = MaterialTheme.typography.bodyMedium, color = p.error, modifier = Modifier.padding(top = Medidas.xs))
        }
        Spacer(Modifier.height(Medidas.l))
        BotonPrimario(
            "Anotarme", cargando = estado is EstadoEspera.Enviando, modifier = Modifier.fillMaxWidth(),
            onClick = {
                intento = true
                if (correoOk) modelo.unirseEspera(correo)
            },
        )
    }
}

@Composable
private fun EsqueletoDetalle() {
    val p = LocalPaleta.current
    Column(Modifier.padding(horizontal = Medidas.margen), verticalArrangement = Arrangement.spacedBy(Medidas.m)) {
        Box(Modifier.fillMaxWidth().aspectRatio(0.8f).clip(RoundedCornerShape(Medidas.radioPase)).background(p.superficie2))
        Box(Modifier.fillMaxWidth(0.7f).height(24.dp).clip(CircleShape).background(p.superficie2))
        Box(Modifier.fillMaxWidth(0.4f).height(16.dp).clip(CircleShape).background(p.superficie2))
    }
}
