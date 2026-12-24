package mx.experiencebt.boletos.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Icon
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.data.cliente.PastillaVenta
import mx.experiencebt.boletos.data.cliente.TonoVenta
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones

/**
 * Inicio de un cliente con varios eventos (ronda 9 §1.3): marca del cliente, «Tu acceso», el destacado, chips de
 * categoría, «Esta semana» y «Próximos» con páginas de 40. Toda la pantalla es monocroma salvo el primario.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PantallaCartelera(modelo: AppModelo, abrirEvento: (EventoResumen) -> Unit, abrirBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
    val config by modelo.config.collectAsStateWithLifecycle()
    val estado by modelo.cartelera.collectAsStateWithLifecycle()
    val refrescando by modelo.refrescandoCliente.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    // «Guardados» (§2.6): filtro local de la cartelera cargada; el menú de toque largo guarda, comparte y agenda (§2.9).
    var soloGuardados by rememberSaveable { mutableStateOf(false) }
    var menu by remember { mutableStateOf<EventoResumen?>(null) }
    var busca by rememberSaveable { mutableStateOf(mx.experiencebt.boletos.ui.Demo.busca) }
    val texto = busca.trim()
    // null = buscando; el fallo se dice aparte.
    var hallados by remember { mutableStateOf<List<EventoResumen>?>(null) }
    var falloBusqueda by remember { mutableStateOf(false) }
    // Espera a que deje de escribir; al teclear otra letra la búsqueda anterior se cancela.
    LaunchedEffect(texto) {
        hallados = null
        falloBusqueda = false
        if (texto.isEmpty()) return@LaunchedEffect
        kotlinx.coroutines.delay(300)
        try {
            hallados = modelo.buscarEventos(texto)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            falloBusqueda = true
        }
    }
    fun guardado(e: EventoResumen) = AppModelo.llaveFavorito(e.host, e.slug) in favoritos
    val ahora = System.currentTimeMillis()
    val acceso = ordenes.filter { it.pagada && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }
    val hayGuardados = estado.eventos.any { guardado(it) }
    if (soloGuardados && !hayGuardados) soloGuardados = false
    val eventos = if (soloGuardados) estado.eventos.filter { guardado(it) } else estado.eventos
    val destacado = if (estado.categoria == null && !soloGuardados) eventos.firstOrNull { it.venta.puedeComprar && it.imagen != null } else null
    val resto = eventos.filter { it.id != destacado?.id }
    // «Para ti» (§3.5): orden local por lo guardado y lo comprado en este teléfono; sin IA ni red.
    val paraTi = remember(estado.eventos, favoritos, ordenes) {
        val comprados = ordenes.mapNotNull { o -> o.eventoSlug?.let { AppModelo.llaveFavorito(o.host, it) } }.toSet()
        Cartelera.paraTi(estado.eventos, favoritos, comprados).filter { it.id != destacado?.id }
    }
    val lista = rememberLazyListState()

    // Primera vez sin copia: se pide la cartelera.
    LaunchedEffect(Unit) {
        if (estado.eventos.isEmpty() && !estado.cargando) modelo.cargarCartelera()
    }
    // Siguiente página al acercarse al final de «Próximos».
    val cercaDelFinal by remember {
        derivedStateOf {
            val info = lista.layoutInfo
            val ultimo = info.visibleItemsInfo.lastOrNull()?.index ?: 0
            info.totalItemsCount > 0 && ultimo >= info.totalItemsCount - 3
        }
    }
    LaunchedEffect(cercaDelFinal, estado.cursor) {
        if (cercaDelFinal && estado.cursor != null) modelo.masCartelera()
    }

    PullToRefreshBox(
        isRefreshing = estado.cargando || refrescando,
        onRefresh = {
            modelo.cargarCartelera()
            modelo.refrescarCliente()
        },
        modifier = Modifier.fillMaxSize(),
    ) {
        LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = Medidas.s)) {
            item { EncabezadoCliente(config, Modifier.statusBarsPadding().padding(horizontal = Medidas.margen)) }

            item { CampoBuscar(busca, { busca = it }, Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l)) }

            if (texto.isNotEmpty()) {
                val lista = hallados
                when {
                    falloBusqueda -> item {
                        Franja(Icons.Outlined.WifiOff, "No pudimos buscar", Modifier.padding(horizontal = Medidas.margen), texto = "Revisa tu conexión y escribe de nuevo.")
                    }
                    lista == null -> items(2) { EsqueletoEvento() }
                    lista.isEmpty() -> item {
                        Column(Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.m)) {
                            Text("Nada con «$texto»", style = MaterialTheme.typography.titleMedium, color = p.texto)
                            Text("Prueba con el nombre del evento, el lugar o la ciudad.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                        }
                    }
                    else -> items(lista, key = { "busca-" + it.id }) { e -> FilaEvento(e, guardado(e), menu = { menu = e }) { abrirEvento(e) } }
                }
                return@LazyColumn
            }

            if (estado.sinRed) {
                item {
                    Franja(
                        Icons.Outlined.WifiOff,
                        "Sin conexión" + (if (estado.actualizadaEn > 0) " · Actualizado " + hace(ahora - estado.actualizadaEn) else ""),
                        Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                        texto = "Desliza hacia abajo para reintentar. Tus boletos siguen disponibles.",
                    )
                }
            }

            if (acceso != null) {
                item {
                    TuAcceso(acceso, foto = null, abrir = { abrirBoleto(acceso.publicId) })
                }
            }

            if (destacado != null) {
                item { Destacado(destacado) { abrirEvento(destacado) } }
            }

            val categorias = estado.facetas?.categorias.orEmpty().filter { (k, n) -> n > 0 && Cartelera.categoria(k) != null }
            if (categorias.size >= 2 || hayGuardados) {
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = Medidas.margen),
                        horizontalArrangement = Arrangement.spacedBy(Medidas.s),
                        modifier = Modifier.padding(top = Medidas.xl, bottom = Medidas.s),
                    ) {
                        item {
                            ChipCategoria("Todo", estado.categoria == null && !soloGuardados) {
                                soloGuardados = false
                                if (estado.categoria != null) modelo.cargarCartelera(null)
                            }
                        }
                        if (hayGuardados) item { ChipCategoria("Guardados", soloGuardados) { soloGuardados = !soloGuardados } }
                        if (categorias.size >= 2) {
                            items(categorias, key = { it.first }) { (k, _) ->
                                ChipCategoria(Cartelera.categoria(k) ?: k, estado.categoria.equals(k, ignoreCase = true) && !soloGuardados) {
                                    soloGuardados = false
                                    modelo.cargarCartelera(k)
                                }
                            }
                        }
                    }
                }
            }

            if (estado.categoria == null && !soloGuardados && estado.semana.isNotEmpty()) {
                item {
                    TituloSeccion(
                        "Esta semana",
                        Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.m),
                    )
                }
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = Medidas.margen),
                        horizontalArrangement = Arrangement.spacedBy(Medidas.m),
                    ) {
                        items(estado.semana, key = { "semana-" + it.id }) { e -> TarjetaSemana(e) { abrirEvento(e) } }
                    }
                }
            }

            if (estado.categoria == null && !soloGuardados && paraTi.size >= 2) {
                item {
                    TituloSeccion(
                        "Para ti",
                        Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.m),
                    )
                }
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = Medidas.margen),
                        horizontalArrangement = Arrangement.spacedBy(Medidas.m),
                    ) {
                        items(paraTi, key = { "parati-" + it.id }) { e -> TarjetaSemana(e) { abrirEvento(e) } }
                    }
                }
            }

            item {
                TituloSeccion(
                    when {
                        soloGuardados -> "Guardados"
                        estado.categoria == null -> "Próximos"
                        else -> Cartelera.categoria(estado.categoria) ?: "Próximos"
                    },
                    Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.m),
                )
            }

            when {
                eventos.isEmpty() && (estado.cargando || refrescando) -> items(3) { EsqueletoEvento() }
                eventos.isEmpty() -> item {
                    Franja(
                        Icons.Outlined.EventBusy,
                        if (estado.categoria == null) "${config.nombre} aún no tiene eventos a la venta" else "Sin eventos en esta categoría",
                        Modifier.padding(horizontal = Medidas.margen),
                        texto = if (estado.categoria == null) "Te avisamos cuando publique uno." else "Prueba con «Todo» para ver toda la cartelera.",
                    )
                }
                else -> items(resto, key = { it.id }) { e -> FilaEvento(e, guardado(e), menu = { menu = e }) { abrirEvento(e) } }
            }

            if (estado.cargandoMas) {
                item {
                    Box(Modifier.fillMaxWidth().padding(Medidas.l), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(Modifier.size(24.dp), color = p.texto, strokeWidth = 2.dp)
                    }
                }
            }
            item { SelloEbt() }
        }
    }

    menu?.let { e -> MenuEvento(modelo, e, guardado(e)) { menu = null } }
}

@Composable
internal fun CampoBuscar(texto: String, cambiar: (String) -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val teclado = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    androidx.compose.material3.OutlinedTextField(
        texto, cambiar, modifier.fillMaxWidth(),
        placeholder = { Text("Evento, lugar o ciudad", style = MaterialTheme.typography.bodyLarge, color = p.apagado) },
        textStyle = MaterialTheme.typography.bodyLarge,
        leadingIcon = { Icon(Icons.Outlined.Search, null, tint = p.apagado) },
        trailingIcon = if (texto.isEmpty()) null else {
            { androidx.compose.material3.IconButton(onClick = { cambiar("") }) { Icon(Icons.Outlined.Close, "Borrar búsqueda", tint = p.apagado) } }
        },
        singleLine = true, shape = RoundedCornerShape(Medidas.radioFila),
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Search),
        keyboardActions = androidx.compose.foundation.text.KeyboardActions(onSearch = { teclado?.hide() }),
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
            focusedContainerColor = p.superficie, unfocusedContainerColor = p.superficie, focusedTextColor = p.texto,
            unfocusedTextColor = p.texto, focusedBorderColor = p.texto, unfocusedBorderColor = p.linea, cursorColor = p.texto,
        ),
    )
}

/** Toque largo en un evento (§2.6 y §2.9): guardar, compartir y agregar al calendario. */
@Composable
internal fun MenuEvento(modelo: AppModelo, e: EventoResumen, guardado: Boolean, cerrar: () -> Unit) {
    val ctx = LocalContext.current
    val enlace = "https://${e.host}/events/${e.slug}"
    HojaSimple(onCerrar = cerrar) {
        TituloHoja(e.titulo)
        Spacer(Modifier.height(Medidas.l))
        Grupo {
            Fila(
                if (guardado) "Quitar de Guardados" else "Guardar",
                icono = if (guardado) Icons.Outlined.Favorite else Icons.Outlined.FavoriteBorder,
                onClick = {
                    val estado = e.venta.estado.uppercase()
                    val apertura = if (!e.venta.puedeComprar && (estado == "ANNOUNCED" || estado == "PRESALE")) e.venta.siguienteCambio else null
                    modelo.alternarFavorito(e.host, e.slug, e.titulo, apertura)
                    cerrar()
                },
            )
            Fila(
                "Compartir", icono = Icons.Outlined.Share, divisor = true,
                onClick = {
                    Acciones.compartir(ctx, e.titulo + "\n" + enlace)
                    cerrar()
                },
            )
            e.inicia?.let { cuando ->
                Fila(
                    "Agregar al calendario", icono = Icons.Outlined.CalendarMonth, divisor = true,
                    onClick = {
                        Acciones.agendar(ctx, e.titulo, cuando, enlace)
                        cerrar()
                    },
                )
            }
        }
    }
}

/** Logo del cliente (`logoUrl`), o su nombre en Inter Tight 800; la marca nunca tiñe el resto del encabezado. */
@Composable
internal fun EncabezadoCliente(c: ConfigCliente, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    Row(modifier.fillMaxWidth().heightIn(min = 64.dp).padding(vertical = Medidas.m), verticalAlignment = Alignment.CenterVertically) {
        val logo = c.logoUrl
        if (logo != null) {
            ImagenCliente(
                logo, c.nombre, Modifier.height(36.dp).widthIn(max = 180.dp), escala = ContentScale.Fit,
                respaldo = { NombreCliente(c.wordmark ?: c.nombre) },
            )
        } else {
            NombreCliente(c.wordmark ?: c.nombre)
        }
        Spacer(Modifier.weight(1f))
    }
}

@Composable
private fun NombreCliente(texto: String) {
    TopeLetra(1.3f) {
        Text(
            texto, style = MaterialTheme.typography.headlineSmall, color = LocalPaleta.current.texto, maxLines = 1,
            overflow = TextOverflow.Ellipsis, modifier = Modifier.semantics { heading() },
        )
    }
}

/** Lo que dice el lector de pantalla de una tarjeta: «{título}, {fecha}, {sede}, desde {precio}, {estado}». */
internal fun descripcionEvento(e: EventoResumen): String = listOfNotNull(
    e.titulo,
    e.inicia?.let { mx.experiencebt.boletos.data.cliente.Fechas.diaYHora(it) },
    e.sede,
    e.precioMin?.let { "desde " + pesos(it) },
    Cartelera.pastilla(e.venta, e.restantes)?.texto,
).joinToString(", ")

/** El destacado: foto grande y, debajo, título, fecha y lugar, precio y estado de venta. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Destacado(e: EventoResumen, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Column(
        Modifier
            .padding(horizontal = Medidas.margen)
            .fillMaxWidth()
            .superficie(Medidas.radioPase)
            .clickable(role = Role.Button, onClick = abrir)
            .clearAndSetSemantics { contentDescription = "Destacado: " + descripcionEvento(e) },
    ) {
        ImagenCliente(e.imagen, null, Modifier.fillMaxWidth().aspectRatio(16f / 9f))
        Column(Modifier.fillMaxWidth().padding(Medidas.l), verticalArrangement = Arrangement.spacedBy(Medidas.xs)) {
            Text(e.titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(e.renglon, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2, overflow = TextOverflow.Ellipsis)
            FlowRow(
                Modifier.fillMaxWidth().padding(top = Medidas.xs),
                horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(Medidas.xs),
            ) {
                e.precioMin?.let { Text("Desde " + pesos(it), style = Dato.normal, color = p.texto, maxLines = 1) }
                Cartelera.pastilla(e.venta, e.restantes)?.let { PastillaEvento(it) }
            }
        }
    }
}

/** Tarjeta chica de «Esta semana» (cartel 4:5 de 148 de ancho). */
@Composable
internal fun TarjetaSemana(e: EventoResumen, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Column(
        Modifier.width(148.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)).clickable(role = Role.Button, onClick = abrir)
            .clearAndSetSemantics { contentDescription = descripcionEvento(e) },
    ) {
        ImagenCliente(e.cartel ?: e.imagen, null, Modifier.fillMaxWidth().aspectRatio(0.8f).clip(RoundedCornerShape(Medidas.radioTarjeta)))
        Spacer(Modifier.height(Medidas.s))
        Text(e.titulo, style = MaterialTheme.typography.titleSmall, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
        e.inicia?.let { Text(mx.experiencebt.boletos.data.cliente.Fechas.diaCorto(it), style = Dato.etiqueta, color = p.apagado) }
    }
}

/** Fila de «Próximos»: cartel 4:5, título, renglón «sáb 24 abr · Sede», pastilla y precio en mono. */
@OptIn(ExperimentalFoundationApi::class, ExperimentalLayoutApi::class)
@Composable
internal fun FilaEvento(e: EventoResumen, guardado: Boolean, menu: () -> Unit, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier
            .padding(horizontal = Medidas.margen, vertical = Medidas.xs)
            .fillMaxWidth()
            .superficie()
            .combinedClickable(role = Role.Button, onClick = abrir, onLongClick = menu, onLongClickLabel = "Más opciones")
            .clearAndSetSemantics {
                contentDescription = descripcionEvento(e) + if (guardado) ", guardado" else ""
                customActions = listOf(CustomAccessibilityAction("Más opciones") { menu(); true })
            }
            .padding(Medidas.m),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ImagenCliente(e.cartel ?: e.imagen, null, Modifier.width(80.dp).aspectRatio(0.8f).clip(RoundedCornerShape(Medidas.radioFila)))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f)) {
            Cartelera.categoria(e.categoria)?.let { Etiqueta(it) }
            Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(e.renglon, style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(Medidas.xs))
            // Si pastilla y precio no caben juntos (letra grande, teléfono angosto), el precio baja entero, sin partirse.
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(Medidas.xs),
            ) {
                Cartelera.pastilla(e.venta, e.restantes)?.let { PastillaEvento(it) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (guardado) {
                        Icon(Icons.Outlined.Favorite, null, tint = p.texto, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(Medidas.s))
                    }
                    e.precioMin?.let { Text("Desde " + pesos(it), style = Dato.chico, color = p.texto, maxLines = 1) }
                }
            }
        }
    }
}

/** Pastilla de venta: verde solo para «A la venta»; preventa y últimos en el texto de acento; el resto neutro. */
@Composable
internal fun PastillaEvento(v: PastillaVenta, sobreFoto: Boolean = false) {
    val p = LocalPaleta.current
    val color = when {
        sobreFoto -> Color.White
        v.tono == TonoVenta.Exito -> p.exito
        v.tono == TonoVenta.Acento -> p.acentoTexto
        v.tono == TonoVenta.Error -> p.error
        else -> p.texto
    }
    val fondo = when {
        sobreFoto -> Color.Black.copy(alpha = 0.55f)
        v.tono == TonoVenta.Neutro -> p.superficie2
        else -> color.copy(alpha = if (p.oscuro) 0.16f else 0.10f)
    }
    Row(Modifier.clip(CircleShape).background(fondo).padding(horizontal = 10.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        if (v.tono == TonoVenta.Exito) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(if (sobreFoto) p.exito else color))
            Spacer(Modifier.width(6.dp))
        }
        Text(v.texto, style = MaterialTheme.typography.labelMedium, color = color, maxLines = 1)
    }
}

/** Chip de categoría: el activo en tinta (nunca en color de marca), objetivo de 48. */
@Composable
internal fun ChipCategoria(texto: String, activo: Boolean, alTocar: () -> Unit) {
    val p = LocalPaleta.current
    Box(
        Modifier
            .heightIn(min = 48.dp)
            .clip(CircleShape)
            .clickable(role = Role.Tab, onClick = alTocar)
            .semantics { selected = activo },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            texto, style = MaterialTheme.typography.labelLarge, color = if (activo) p.fondo else p.texto,
            modifier = Modifier.clip(CircleShape).background(if (activo) p.texto else p.superficie2).padding(horizontal = 16.dp, vertical = 10.dp),
        )
    }
}

@Composable
internal fun EsqueletoEvento() {
    val p = LocalPaleta.current
    Row(Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.xs).fillMaxWidth().superficie().padding(Medidas.m)) {
        Box(Modifier.width(80.dp).aspectRatio(0.8f).clip(RoundedCornerShape(Medidas.radioFila)).background(p.superficie2))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Medidas.s)) {
            Box(Modifier.fillMaxWidth(0.8f).height(16.dp).clip(CircleShape).background(p.superficie2))
            Box(Modifier.fillMaxWidth(0.5f).height(12.dp).clip(CircleShape).background(p.superficie2))
        }
    }
}

/** «hace 5 min», «hace 2 h», «hace 3 días». */
internal fun hace(ms: Long): String {
    val min = (ms / 60_000L).coerceAtLeast(0)
    return when {
        min < 1 -> "hace un momento"
        min < 60 -> "hace $min min"
        min < 60 * 24 -> "hace ${min / 60} h"
        else -> "hace ${min / (60 * 24)} días"
    }
}
