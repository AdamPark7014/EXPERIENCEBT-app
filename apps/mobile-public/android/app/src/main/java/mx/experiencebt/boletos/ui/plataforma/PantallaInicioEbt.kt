package mx.experiencebt.boletos.ui.plataforma

import mx.experiencebt.boletos.ui.home.Cartel
import mx.experiencebt.boletos.ui.home.FilaCartelera
import mx.experiencebt.boletos.ui.home.Carril
import mx.experiencebt.boletos.ui.home.EncabezadoCarril
import androidx.compose.foundation.layout.widthIn
import mx.experiencebt.boletos.ui.home.FranjaBoleto
import mx.experiencebt.boletos.ui.home.BotonCuenta
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material.icons.outlined.EventBusy
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.ExperimentalMaterial3Api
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.home.EsqueletoEvento
import mx.experiencebt.boletos.ui.home.MenuEvento
import mx.experiencebt.boletos.ui.home.hace
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.components.LocalAncho

/** Cuántos eventos lista Inicio antes de mandar a Buscar. */
private const val EN_INICIO = 6

/**
 * Inicio de ExperienceBT: lo próximo a lo que se puede ir, de cualquier organizador. Primero lo propio (el trabajo de hoy
 * o el boleto que sigue), luego el cartel grande, las categorías que de verdad tienen eventos y la lista.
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
    // Si todo es en la misma ciudad, se dice.
    val titulo = remember(eventos) { eventos.map { it.ciudad }.distinct().singleOrNull()?.takeIf { it.isNotBlank() }?.let { "Eventos en $it" } ?: "Eventos" }
    val ahora = System.currentTimeMillis()
    val siguiente = ordenes.filter { it.pagada && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }

    LaunchedEffect(Unit) { if (eventos.isEmpty() && !estado.cargando) modelo.cargarCartelera() }

    PullToRefreshBox(isRefreshing = estado.cargando && eventos.isNotEmpty(), onRefresh = { modelo.cargarCartelera() }, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = Medidas.xl)) {
            item("titulo") {
                Row(
                    Modifier.statusBarsPadding().fillMaxWidth().padding(start = Medidas.margen, end = Medidas.l, top = Medidas.m, bottom = Medidas.l),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TopeLetra(1.4f) {
                        Text(titulo, style = MaterialTheme.typography.displaySmall, color = p.texto, modifier = Modifier.weight(1f).semantics { heading() })
                    }
                    // En tableta la cuenta ya está en el menú lateral.
                    if (!ancho.grande) BotonCuenta(sesion?.let { it.nombre.ifBlank { it.correo } }, irACuenta)
                }
            }
            if (estado.sinRed) item("sin-red") {
                Franja(
                    Icons.Outlined.WifiOff, "Sin conexión", Modifier.padding(start = Medidas.margen, end = Medidas.margen, bottom = Medidas.l),
                    texto = (if (estado.actualizadaEn > 0) "Cartelera de ${hace(ahora - estado.actualizadaEn)}. " else "") + "Tus boletos siguen disponibles.",
                )
            }
            val trabajo = sesion?.puesto?.takeIf { it.trabaja }
            if (trabajo != null) item("trabajo") {
                GrupoModulos(Modifier.padding(horizontal = Medidas.margen).padding(bottom = Medidas.s)) {
                    FilaModulo(Modulo.Equipo, "Volver a mi trabajo", trabajo.nombre) { modelo.verComoPublico(false) }
                }
            }
            if (siguiente != null) item("boleto") {
                FranjaBoleto(modelo, siguiente, Modifier.padding(horizontal = Medidas.margen).padding(bottom = Medidas.l).widthIn(max = 560.dp)) { verBoleto(siguiente.publicId) }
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
                item("semana-titulo") { EncabezadoCarril("Esta semana") { buscar(null) } }
                item("semana") { Carril(estado.semana, verEvento) }
            }

            when {
                eventos.isNotEmpty() -> {
                    item("proximos-titulo") { EncabezadoCarril("Próximos eventos", if (eventos.size > EN_INICIO) ({ buscar(null) }) else null) }
                    if (ancho.grande) item("proximos-rejilla") {
                        RejillaEventos(
                            eventos.take(EN_INICIO), guardado = { AppModelo.llaveFavorito(it.host, it.slug) in favoritos }, menu = { menu = it }, abrir = verEvento,
                        )
                    } else {
                        val lista = eventos.take(EN_INICIO)
                        items(lista, key = { "evento-" + it.host + it.id }) { e ->
                            FilaCartelera(
                                e, AppModelo.llaveFavorito(e.host, e.slug) in favoritos, e != lista.first(), { menu = e }, Modifier.padding(horizontal = Medidas.margen),
                            ) { verEvento(e) }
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
        ) { i -> Cartel(lista[i]) { abrir(lista[i]) } }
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
