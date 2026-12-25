package mx.experiencebt.boletos.ui.plataforma

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.PersonOutline
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.layout.layout
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.ConfigCliente
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.ImagenCliente
import mx.experiencebt.boletos.ui.components.MarcaEbt
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.RadioMaqueta
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.EsqueletoEvento
import mx.experiencebt.boletos.ui.home.MenuEvento
import mx.experiencebt.boletos.ui.home.PastillaEvento
import mx.experiencebt.boletos.ui.home.TarjetaSemana
import mx.experiencebt.boletos.ui.home.descripcionEvento
import mx.experiencebt.boletos.ui.home.hace
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.DegradadoCta
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.wallet.ConClienteApp
import mx.experiencebt.boletos.ui.wallet.FilaCompacta
import mx.experiencebt.boletos.ui.components.Ancho
import mx.experiencebt.boletos.ui.components.LocalAncho

/** Cuántos eventos lista Inicio antes de mandar a Buscar. */
private const val EN_INICIO = 6

/**
 * Inicio de ExperienceBT: lo próximo a lo que se puede ir, de cualquier organizador. Primero lo propio (el boleto que
 * sigue o el trabajo de hoy), luego el cartel grande, las categorías que de verdad tienen eventos y la lista.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PantallaInicioEbt(
    modelo: AppModelo, verEvento: (EventoResumen) -> Unit, verBoleto: (String) -> Unit, buscar: (String?) -> Unit, irACuenta: () -> Unit,
) {
    val p = LocalPaleta.current
    val config by modelo.config.collectAsStateWithLifecycle()
    val estado by modelo.cartelera.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    val ancho = LocalAncho.current
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    var menu by remember { mutableStateOf<EventoResumen?>(null) }

    val eventos = estado.eventos
    val destacados = remember(eventos) { eventos.filter { it.imagen != null && it.estado.uppercase() != "CANCELLED" }.take(5) }
    val categorias = remember(eventos) { Cartelera.facetasDe(eventos).categorias.map { it.first }.filter { it != "OTHER" } }
    val ahora = System.currentTimeMillis()
    val siguiente = ordenes.filter { it.pagada && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }

    LaunchedEffect(Unit) { if (eventos.isEmpty() && !estado.cargando) modelo.cargarCartelera() }

    PullToRefreshBox(isRefreshing = estado.cargando && eventos.isNotEmpty(), onRefresh = { modelo.cargarCartelera() }, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = Medidas.xl)) {
            // En tableta la marca y la cuenta ya están en el menú lateral.
            if (!ancho.grande) item("marca") {
                Row(
                    Modifier.statusBarsPadding().fillMaxWidth().padding(start = Medidas.margen, end = Medidas.l, top = Medidas.s),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    MarcaEbt(lado = 32.dp)
                    Spacer(Modifier.width(10.dp))
                    TopeLetra(1.3f) {
                        Text(ConfigCliente.NOMBRE_PLATAFORMA, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.weight(1f))
                    }
                    BotonCuenta(sesion?.let { it.nombre.ifBlank { it.correo } }, irACuenta)
                }
            }
            item("titulo") {
                TopeLetra(1.4f) {
                    Text(
                        "¿Qué quieres vivir?", style = MaterialTheme.typography.displaySmall, color = p.texto,
                        modifier = Modifier.then(if (ancho.grande) Modifier.statusBarsPadding().padding(top = Medidas.m) else Modifier)
                            .padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.m, bottom = Medidas.l).semantics { heading() },
                    )
                }
            }
            if (estado.sinRed) item("sin-red") {
                Franja(
                    Icons.Outlined.WifiOff, "Sin conexión", Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                    texto = (if (estado.actualizadaEn > 0) "Cartelera de ${hace(ahora - estado.actualizadaEn)}. " else "") + "Tus boletos siguen disponibles.",
                )
            }
            val trabajo = sesion?.puesto?.takeIf { it.trabaja }
            if (ancho.grande && (trabajo != null || siguiente != null)) item("propio") {
                // Lo propio va en un renglón: el trabajo y el boleto que sigue, uno junto al otro.
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).padding(bottom = Medidas.l),
                    horizontalArrangement = Arrangement.spacedBy(Medidas.l), verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (trabajo != null) GrupoModulos(Modifier.weight(1f)) { FilaModulo(Modulo.Equipo, "Volver a mi trabajo", trabajo.nombre) { modelo.verComoPublico(false) } }
                    if (siguiente != null) Box(Modifier.weight(1f)) {
                        ConClienteApp(modelo) { FilaCompacta(siguiente, abrir = { verBoleto(siguiente.publicId) }) }
                    }
                    if (trabajo == null || siguiente == null) Spacer(Modifier.weight(if (ancho.doble) 1f else 0.35f))
                }
            }
            if (!ancho.grande) trabajo?.let { puesto ->
                item("trabajo") {
                    GrupoModulos(Modifier.padding(horizontal = Medidas.margen).padding(bottom = Medidas.l)) {
                        FilaModulo(Modulo.Equipo, "Volver a mi trabajo", puesto.nombre) { modelo.verComoPublico(false) }
                    }
                }
            }
            if (!ancho.grande && siguiente != null) item("boleto") {
                Box(Modifier.padding(horizontal = Medidas.margen).padding(bottom = Medidas.l)) {
                    ConClienteApp(modelo) { FilaCompacta(siguiente, abrir = { verBoleto(siguiente.publicId) }) }
                }
            }
            if (destacados.isNotEmpty()) item("destacados") { Destacados(destacados, verEvento) }

            if (categorias.size >= 2) item("categorias") {
                LazyRow(
                    Modifier.padding(top = Medidas.xl), contentPadding = PaddingValues(horizontal = Medidas.m), horizontalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    items(categorias, key = { it }) { k -> Categoria(k) { buscar(k) } }
                }
            }
            if (estado.semana.isNotEmpty()) {
                item("semana-titulo") { Encabezado("Esta semana") }
                item("semana") {
                    LazyRow(contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
                        items(estado.semana, key = { it.host + it.id }) { e -> TarjetaSemana(e) { verEvento(e) } }
                    }
                }
            }

            when {
                eventos.isNotEmpty() -> {
                    item("proximos-titulo") { Encabezado("Próximos eventos", if (eventos.size > EN_INICIO) ({ buscar(null) }) else null) }
                    if (ancho.grande) item("proximos-rejilla") {
                        RejillaEventos(
                            eventos.take(EN_INICIO), guardado = { AppModelo.llaveFavorito(it.host, it.slug) in favoritos }, menu = { menu = it }, abrir = verEvento,
                        )
                    } else item("proximos") {
                        Column(Modifier.padding(horizontal = Medidas.margen).fillMaxWidth().superficie(RadioMaqueta)) {
                            eventos.take(EN_INICIO).forEachIndexed { i, e ->
                                if (i > 0) Divisor(sangria = 98.dp)
                                FilaCartelera(e, AppModelo.llaveFavorito(e.host, e.slug) in favoritos, menu = { menu = e }) { verEvento(e) }
                            }
                        }
                    }
                }
                estado.cargando -> items(3) { EsqueletoEvento() }
                !estado.sinRed -> item("vacio") {
                    Franja(
                        Icons.Outlined.EventBusy, "Aún no hay eventos a la venta", Modifier.padding(horizontal = Medidas.margen),
                        texto = "Los que se publiquen aparecerán aquí. Desliza hacia abajo para revisar.",
                    )
                }
            }
        }
    }
    menu?.let { e -> MenuEvento(modelo, e, AppModelo.llaveFavorito(e.host, e.slug) in favoritos) { menu = null } }
}

@Composable
private fun BotonCuenta(nombre: String?, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Box(
        Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = abrir)
            .semantics { contentDescription = if (nombre == null) "Entrar a tu cuenta" else "Tu cuenta" },
        contentAlignment = Alignment.Center,
    ) {
        if (nombre != null) {
            AvatarCromo(nombre, 40.dp)
        } else {
            Box(Modifier.size(40.dp).superficie(20.dp), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.PersonOutline, null, Modifier.size(22.dp), tint = p.texto)
            }
        }
    }
}

@Composable
private fun Encabezado(texto: String, verTodos: (() -> Unit)? = null) {
    Row(
        Modifier.fillMaxWidth().padding(start = Medidas.margen, end = Medidas.s, top = Medidas.xl, bottom = Medidas.s).heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TituloSeccion(texto, Modifier.weight(1f))
        if (verTodos != null) BotonTexto("Ver todos", onClick = verTodos)
    }
}

/** Los carteles grandes: uno por página, con la orilla del siguiente a la vista. */
@Composable
private fun Destacados(lista: List<EventoResumen>, abrir: (EventoResumen) -> Unit) {
    val p = LocalPaleta.current
    val ancho = LocalAncho.current
    val paginas = rememberPagerState { lista.size }
    // En tableta el contenido lleva 12 dp de aire a cada lado: el carrusel lo cruza para que el siguiente cartel llegue a la orilla.
    val aire = if (ancho.grande) 12.dp else 0.dp
    val hastaLaOrilla = Modifier.layout { medible, limites ->
        val extra = aire.roundToPx()
        val pieza = medible.measure(limites.copy(minWidth = limites.maxWidth + extra * 2, maxWidth = limites.maxWidth + extra * 2))
        layout(limites.maxWidth, pieza.height) { pieza.place(-extra, 0) }
    }
    Column {
        HorizontalPager(
            paginas, hastaLaOrilla,
            contentPadding = PaddingValues(start = Medidas.margen + aire, end = if (lista.size > 1) (if (ancho.grande) 84.dp else 36.dp) else Medidas.margen + aire),
            pageSpacing = Medidas.m,
        ) { i -> Destacado(lista[i]) { abrir(lista[i]) } }
        if (lista.size > 1) {
            Row(Modifier.fillMaxWidth().padding(top = Medidas.m).clearAndSetSemantics { }, horizontalArrangement = Arrangement.Center) {
                lista.indices.forEach { i ->
                    val si = i == paginas.currentPage
                    Box(Modifier.padding(horizontal = 3.dp).width(if (si) 20.dp else 6.dp).heightIn(min = 6.dp).clip(CircleShape).background(if (si) p.texto else p.apagado.copy(alpha = 0.4f)))
                }
            }
        }
    }
}

@Composable
private fun Destacado(e: EventoResumen, abrir: () -> Unit) {
    val forma = RoundedCornerShape(28.dp)
    val ancho = LocalAncho.current
    Box(
        Modifier.fillMaxWidth().aspectRatio(when (ancho) { Ancho.Telefono -> 0.92f; Ancho.Tableta -> 1.75f; Ancho.Escritorio -> 2.3f }).clip(forma).background(TintaCromo)
            .clickable(role = Role.Button, onClick = abrir).clearAndSetSemantics { contentDescription = descripcionEvento(e) },
    ) {
        // A lo ancho va la foto; el cartel vertical saldría cortado.
        ImagenCliente(if (ancho.grande) e.imagen ?: e.cartel else e.cartel ?: e.imagen, null, Modifier.matchParentSize(), respaldo = {})
        Box(
            Modifier.matchParentSize().background(
                Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.1f), 0.45f to Color.Transparent, 0.72f to Color.Black.copy(alpha = 0.72f), 1f to Color.Black.copy(alpha = 0.92f)),
            ),
        )
        Cartelera.pastilla(e.venta, e.restantes)?.let { Box(Modifier.padding(Medidas.l)) { PastillaEvento(it, sobreFoto = true) } }
        TopeLetra(1.3f) {
            Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(18.dp), verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    Text(e.titulo, style = MaterialTheme.typography.headlineMedium, color = Color.White, maxLines = 3, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOf(Fechas.rango(e.inicia, e.termina), e.ciudad.orEmpty()).filter { it.isNotBlank() }.joinToString("\n"),
                        style = MaterialTheme.typography.bodyMedium, color = Color(0xFFDDE1E6), modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Spacer(Modifier.width(Medidas.m))
                // El cartel entero abre el evento; la píldora dice para qué.
                Text(
                    if (e.venta.puedeComprar) "Boletos" else "Ver evento", style = MaterialTheme.typography.labelLarge, color = Color.White, maxLines = 1,
                    modifier = Modifier.clip(CircleShape).background(DegradadoCta).padding(horizontal = 18.dp, vertical = 13.dp),
                )
            }
        }
    }
}

@Composable
private fun Categoria(clave: String, abrir: () -> Unit) {
    val p = LocalPaleta.current
    Column(
        Modifier.width(88.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)).clickable(role = Role.Button, onClick = abrir).padding(vertical = Medidas.s),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icono3D(moduloDe(clave), lado = 60.dp)
        TopeLetra(1.15f) {
            Text(
                Cartelera.categoria(clave) ?: clave, style = MaterialTheme.typography.titleSmall, color = p.texto, maxLines = 1, softWrap = false,
                modifier = Modifier.padding(top = Medidas.xs),
            )
        }
    }
}

/** Un evento de la cartelera general: foto, nombre, cuándo y en qué ciudad, y desde cuánto. */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
internal fun FilaCartelera(e: EventoResumen, guardado: Boolean, menu: () -> Unit, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val pastilla = Cartelera.pastilla(e.venta, e.restantes)
    val varios = e.inicia != null && e.termina != null && Fechas.diaDe(e.termina, esFin = true) != Fechas.diaDe(e.inicia)
    val cuando = if (varios) Fechas.rango(e.inicia, e.termina) else e.inicia?.let { Fechas.diaCorto(it) }
    Row(
        Modifier.fillMaxWidth()
            .combinedClickable(role = Role.Button, onClick = abrir, onLongClick = menu, onLongClickLabel = "Más opciones")
            .clearAndSetSemantics { contentDescription = descripcionEvento(e) + if (guardado) ", guardado" else "" }
            .padding(Medidas.m),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ImagenCliente(e.cartel ?: e.imagen, null, Modifier.size(74.dp).clip(RoundedCornerShape(16.dp)))
        Spacer(Modifier.width(Medidas.m))
        Column(Modifier.weight(1f)) {
            Text(e.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(cuando, e.ciudad ?: e.sede).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = p.apagado, maxLines = 2)
            val precio = e.precioMin?.takeIf { it > 0 }?.let { "desde " + pesos(it) }
            // «A la venta» es lo normal: solo se dice lo que cambia algo (últimos, preventa, muy pronto, agotado).
            val estado = pastilla?.texto?.takeIf { it != "A la venta" }
            if (precio != null || estado != null) {
                Text(listOfNotNull(estado, precio).joinToString(", ").replaceFirstChar(Char::uppercase), style = Dato.chico, color = p.texto, modifier = Modifier.padding(top = 2.dp))
            }
        }
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
    }
}
