package mx.experiencebt.boletos.ui.plataforma

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.data.cliente.EventoResumen
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Demo
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.RadioMaqueta
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.CampoBuscar
import mx.experiencebt.boletos.ui.home.ChipCategoria
import mx.experiencebt.boletos.ui.home.EsqueletoEvento
import mx.experiencebt.boletos.ui.home.MenuEvento
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.components.LocalAncho
import androidx.compose.foundation.layout.widthIn

/** Toda la cartelera: por nombre, lugar o ciudad, y con filtros de categoría y de lo guardado. */
@Composable
internal fun PantallaBuscar(modelo: AppModelo, filtro: String?, filtrar: (String?) -> Unit, verEvento: (EventoResumen) -> Unit) {
    val p = LocalPaleta.current
    val estado by modelo.cartelera.collectAsStateWithLifecycle()
    val favoritos by modelo.favoritos.collectAsStateWithLifecycle()
    var busca by rememberSaveable { mutableStateOf(Demo.busca) }
    var menu by remember { mutableStateOf<EventoResumen?>(null) }
    val texto = busca.trim()
    // null mientras busca.
    var hallados by remember { mutableStateOf<List<EventoResumen>?>(null) }
    var fallo by remember { mutableStateOf(false) }
    LaunchedEffect(texto) {
        hallados = null
        fallo = false
        if (texto.isEmpty()) return@LaunchedEffect
        kotlinx.coroutines.delay(300)
        try {
            hallados = modelo.buscarEventos(texto)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            fallo = true
        }
    }
    LaunchedEffect(Unit) { if (estado.eventos.isEmpty() && !estado.cargando) modelo.cargarCartelera() }

    fun guardado(e: EventoResumen) = AppModelo.llaveFavorito(e.host, e.slug) in favoritos
    val hayGuardados = estado.eventos.any { guardado(it) }
    val categorias = remember(estado.eventos) { Cartelera.facetasDe(estado.eventos).categorias.map { it.first } }
    val base = if (texto.isEmpty()) estado.eventos else hallados
    val lista = base?.filter {
        when (filtro) {
            null -> true
            GUARDADOS -> guardado(it)
            else -> it.categoria.equals(filtro, ignoreCase = true)
        }
    }

    val grande = LocalAncho.current.grande
    val letraNormal = LocalDensity.current.fontScale < 1.3f
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = Medidas.xl)) {
        item("titulo") {
            Column(Modifier.statusBarsPadding().padding(horizontal = Medidas.margen)) {
                TituloGrande("Buscar")
                Box(Modifier.widthIn(max = 640.dp)) { CampoBuscar(busca, { busca = it }) }
            }
        }
        if (categorias.size >= 2 || hayGuardados || filtro != null) item("filtros") {
            LazyRow(
                Modifier.padding(vertical = Medidas.m), contentPadding = PaddingValues(horizontal = Medidas.margen), horizontalArrangement = Arrangement.spacedBy(Medidas.s),
            ) {
                item { ChipCategoria("Todo", filtro == null) { filtrar(null) } }
                if (hayGuardados || filtro == GUARDADOS) item { ChipCategoria("Guardados", filtro == GUARDADOS) { filtrar(GUARDADOS) } }
                items(categorias, key = { it }) { k -> ChipCategoria(Cartelera.categoria(k) ?: k, filtro.equals(k, ignoreCase = true)) { filtrar(k) } }
            }
        } else item("aire") { Hueco(Medidas.l) }

        when {
            fallo || (texto.isEmpty() && estado.sinRed && estado.eventos.isEmpty()) -> item("fallo") {
                Franja(Icons.Outlined.WifiOff, "No pudimos buscar", Modifier.padding(horizontal = Medidas.margen), texto = "Revisa tu conexión y escribe de nuevo.")
            }
            lista == null || (lista.isEmpty() && estado.cargando) -> items(3) { EsqueletoEvento() }
            lista.isEmpty() -> item("nada") {
                val (titulo, ayuda) = when {
                    texto.isNotEmpty() -> "Nada con «$texto»" to if (filtro == null) "Prueba con el nombre del evento, el lugar o la ciudad." else "Quita el filtro para buscar en toda la cartelera."
                    filtro == GUARDADOS -> "No has guardado eventos" to "Toca el corazón de un evento y lo encuentras aquí. Si aún no abre su venta, te avisamos."
                    filtro != null -> "Sin eventos en esta categoría" to "Toca «Todo» para ver la cartelera completa."
                    else -> "Aún no hay eventos a la venta" to "Los que se publiquen aparecerán aquí."
                }
                Column(Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.m)) {
                    Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto)
                    Text(ayuda, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = Medidas.xs))
                }
            }
            else -> {
                // Sin texto se hojea con fotos; con texto, una lista que se compara de corrido.
                if (grande || texto.isEmpty() && lista.size > 1 && letraNormal) item("rejilla") {
                    RejillaEventos(lista, ::guardado, menu = { menu = it }, abrir = verEvento)
                } else item("lista") {
                    Column(Modifier.padding(horizontal = Medidas.margen).fillMaxWidth().superficie(RadioMaqueta)) {
                        lista.forEachIndexed { i, e ->
                            if (i > 0) Divisor(sangria = 98.dp)
                            FilaCartelera(e, guardado(e), menu = { menu = e }) { verEvento(e) }
                        }
                    }
                }
                // La página siguiente se pide al llegar al final.
                if (texto.isEmpty() && estado.cursor != null) item("mas-" + estado.cursor) {
                    LaunchedEffect(estado.cursor) { modelo.masCartelera() }
                    Box(Modifier.fillMaxWidth().padding(Medidas.l), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(Modifier.size(24.dp), color = p.texto, strokeWidth = 2.dp)
                    }
                }
            }
        }
    }
    menu?.let { e -> MenuEvento(modelo, e, guardado(e)) { menu = null } }
}
