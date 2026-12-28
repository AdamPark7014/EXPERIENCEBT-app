package mx.experiencebt.boletos.ui.plataforma

import mx.experiencebt.boletos.ui.home.Cartel
import mx.experiencebt.boletos.ui.home.FilaCartelera
import mx.experiencebt.boletos.ui.home.Carril
import mx.experiencebt.boletos.ui.home.EncabezadoCarril
import mx.experiencebt.boletos.ui.home.AccesoRapido
import mx.experiencebt.boletos.ui.home.MosaicoAccesos
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.components.VeloBarra
import mx.experiencebt.boletos.ui.cuenta.HojaCodigo
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.ui.wallet.AvisoRecibido
import mx.experiencebt.boletos.ui.wallet.HojaTransferir
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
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

/** Alto de la foto que ya subió para que la hora vuelva al color del tema. */
private const val SUBIDA_FOTO_DP = 110

/**
 * Inicio de ExperienceBT, según quién entra. A quien ya tiene cuenta o boletos lo recibe lo suyo: el boleto que sigue, lo
 * que guardó y sus accesos. A quien apenas mira, la cartelera. Lo próximo va primero, de cualquier organizador.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PantallaInicioEbt(
    modelo: AppModelo, verEvento: (EventoResumen) -> Unit, verBoleto: (String) -> Unit, buscar: (String?) -> Unit, irACuenta: () -> Unit,
    irABoletos: () -> Unit, irAGuardados: () -> Unit, verCompra: (String) -> Unit, recuperar: () -> Unit, entrar: () -> Unit,
    /** Hay otra pantalla encima: la hora toma su color. */
    tapada: Boolean,
    /** La foto está detrás de la hora. */
    conFoto: (Boolean) -> Unit,
) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val estado by modelo.cartelera.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    val ancho = LocalAncho.current
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    var menu by remember { mutableStateOf<EventoResumen?>(null) }

    val eventos = estado.eventos
    // Lo que ya empezó va primero y después lo más próximo, sea de quien sea.
    val destacados = remember(eventos) {
        eventos.filter { it.imagen != null && it.estado.uppercase() != "CANCELLED" }.sortedBy { it.inicia?.toEpochMilli() ?: Long.MAX_VALUE }.take(5)
    }
    val categorias = remember(eventos) { Cartelera.facetasDe(eventos).categorias.map { it.first }.filter { it != "OTHER" } }
    // Si todo es en la misma ciudad, se dice.
    val titulo = remember(eventos) { eventos.map { it.ciudad }.distinct().singleOrNull()?.takeIf { it.isNotBlank() }?.let { "Eventos en $it" } ?: "Eventos" }
    val ahora = System.currentTimeMillis()
    val siguiente = ordenes.filter { it.pagada && !it.pasada(ahora) }.minByOrNull { it.iniciaEn?.toEpochMilli() ?: Long.MAX_VALUE }

    val suyos = remember(eventos, favoritos) { eventos.filter { AppModelo.llaveFavorito(it.host, it.slug) in favoritos }.sortedBy { it.inicia?.toEpochMilli() ?: Long.MAX_VALUE } }
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val recibidas = remember(buzon) { buzon.recibidas.filter { it.pendiente(System.currentTimeMillis()) && it.codigo != null } }
    val conocido = sesion != null || ordenes.isNotEmpty()
    var hoja by rememberSaveable { mutableStateOf<String?>(null) }

    val lista = rememberLazyListState()
    val subida = with(LocalDensity.current) { SUBIDA_FOTO_DP.dp.toPx() }
    val enFoto by remember(ancho) { derivedStateOf { !ancho.grande && lista.firstVisibleItemIndex == 0 && lista.firstVisibleItemScrollOffset < subida } }
    IconosSistema(sobreFoto = enFoto && !tapada)
    LaunchedEffect(enFoto) { conFoto(enFoto) }
    DisposableEffect(Unit) { onDispose { conFoto(false) } }

    LaunchedEffect(sesion?.correo) { if (sesion != null) modelo.cargarBuzon() }
    LaunchedEffect(Unit) { if (eventos.isEmpty() && !estado.cargando) modelo.cargarCartelera() }

    PullToRefreshBox(isRefreshing = estado.cargando && eventos.isNotEmpty(), onRefresh = { modelo.cargarCartelera() }, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), state = lista, contentPadding = PaddingValues(bottom = Medidas.xl + VeloBarra)) {
            if (!ancho.grande) item("portada") {
                val propio = sesion?.nombre?.trim()?.substringBefore(' ')?.takeIf { it.isNotBlank() }
                PortadaInicio(if (propio != null) "Hola, $propio" else titulo, sesion?.let { it.nombre.ifBlank { it.correo } }, irACuenta) { buscar(null) }
            } else item("titulo") {
                // En tableta la cuenta y el buscador ya están en el menú lateral.
                Row(
                    Modifier.statusBarsPadding().fillMaxWidth().padding(start = Medidas.margen, end = Medidas.l, top = Medidas.m, bottom = Medidas.l),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TopeLetra(1.4f) {
                        Text(titulo, style = MaterialTheme.typography.displaySmall, color = p.texto, modifier = Modifier.weight(1f).semantics { heading() })
                    }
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
            items(recibidas, key = { "recibida-" + it.id }) { t -> AvisoRecibido(modelo, t, Modifier.padding(horizontal = Medidas.margen).padding(bottom = Medidas.m)) }
            if (conocido) {
                item("lo-tuyo") {
                    val pase = @Composable { m: Modifier ->
                        siguiente?.let { o ->
                            PaseProximo(o, eventos.firstOrNull { it.host == o.host && it.slug == o.eventoSlug }, m) { verBoleto(o.publicId) }
                        }
                    }
                    val cuadros = @Composable { m: Modifier -> CuadrosComprador(suyos, irAGuardados, conCodigo = { hoja = "codigo" }, modifier = m) }
                    val lados = Modifier.padding(horizontal = Medidas.margen)
                    if (ancho.grande && siguiente != null) Row(lados.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Medidas.m)) {
                        pase(Modifier.weight(1f)); cuadros(Modifier.weight(1f))
                    } else Column(lados, verticalArrangement = Arrangement.spacedBy(Medidas.m)) {
                        pase(Modifier); cuadros(Modifier)
                    }
                }
                item("todo-tuyo") {
                    val porAceptar = recibidas.size + ordenes.count { it.pagada && !it.vista }
                    TituloSeccion("Todo lo tuyo", Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.s))
                    MosaicoAccesos(
                        buildList {
                            add(AccesoRapido("Boletos", Modulo.Boletos, globo = porAceptar, accion = irABoletos))
                            // Lo del día solo sale si hay a dónde ir.
                            siguiente?.let { o ->
                                if (o.qrListo) add(AccesoRapido("Enviar boleto", Modulo.Enviar) { hoja = "enviar" })
                                modelo.comoLlegar(o)?.let { q -> add(AccesoRapido("Cómo llegar", Modulo.Llegar) { Acciones.abrirMapa(ctx, q) }) }
                                eventos.firstOrNull { it.host == o.host && it.slug == o.eventoSlug }?.let { e -> add(AccesoRapido("El evento", Modulo.Info) { verEvento(e) }) }
                                if (!o.recibida) add(AccesoRapido("Tu compra", Modulo.Recibo) { verCompra(o.publicId) })
                            }
                            add(AccesoRapido("Avisos", Modulo.Avisos) { hoja = "avisos" })
                            add(AccesoRapido("Recuperar", Modulo.Recuperar, accion = recuperar))
                            add(AccesoRapido("Ayuda", Modulo.Preguntas) { hoja = "ayuda" })
                        },
                        Modifier.padding(horizontal = Medidas.m),
                    )
                }
                if (destacados.isNotEmpty()) item("cartelera") { EncabezadoCarril("En cartelera") { buscar(null) } }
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

            // Quien aún no entra también encuentra sus boletos y a quién preguntar, después de la cartelera.
            if (!conocido) item("ayuda") {
                TituloSeccion("¿Ya tienes boleto?", Modifier.padding(start = Medidas.margen, end = Medidas.margen, top = Medidas.xl, bottom = Medidas.s))
                MosaicoAccesos(
                    listOf(
                        AccesoRapido("Entrar", Modulo.Cuenta, accion = entrar), AccesoRapido("Recuperar", Modulo.Recuperar, accion = recuperar),
                        AccesoRapido("Tengo un código", Modulo.Regalo) { hoja = "codigo" }, AccesoRapido("Ayuda", Modulo.Preguntas) { hoja = "ayuda" },
                    ),
                    Modifier.padding(horizontal = Medidas.m),
                )
            }

            when {
                eventos.isNotEmpty() -> {
                    item("proximos-titulo") { EncabezadoCarril("Próximos eventos", if (eventos.size > EN_INICIO) ({ buscar(null) }) else null) }
                    if (ancho.grande) item("proximos-rejilla") {
                        RejillaEventos(
                            eventos.take(EN_INICIO), guardado = { AppModelo.llaveFavorito(it.host, it.slug) in favoritos }, menu = { menu = it }, abrir = verEvento,
                        )
                    } else {
                        val primeros = eventos.take(EN_INICIO)
                        items(primeros, key = { "evento-" + it.host + it.id }) { e ->
                            FilaCartelera(
                                e, AppModelo.llaveFavorito(e.host, e.slug) in favoritos, e != primeros.first(), { menu = e }, Modifier.padding(horizontal = Medidas.margen),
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
    when (hoja) {
        "codigo" -> HojaCodigo(modelo) { hoja = null }
        "enviar" -> siguiente?.let { o -> HojaTransferir(modelo, o, cerrar = { hoja = null }, abrirCuenta = { hoja = null; entrar() }) }
        "avisos" -> HojaSimple({ hoja = null }) {
            TituloHoja("Avisos")
            GrupoModulos(Modifier.padding(top = Medidas.m)) { FilaAvisos(modelo) }
        }
        "ayuda" -> HojaSimple({ hoja = null }) {
            TituloHoja("¿En qué te ayudamos?")
            GrupoModulos(Modifier.padding(top = Medidas.m)) { FilasContacto(modelo.catalogoApp, folio = siguiente?.publicId) }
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
