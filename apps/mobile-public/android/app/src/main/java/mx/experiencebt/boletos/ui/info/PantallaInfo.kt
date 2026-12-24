package mx.experiencebt.boletos.ui.info

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import mx.experiencebt.boletos.ui.components.BotonRedondo
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.BuildConfig
import mx.experiencebt.boletos.data.TuDia
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.data.cliente.Momento
import mx.experiencebt.boletos.data.cliente.Seccion
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.FilaModulo
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.GrupoModulos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.RadioMaqueta
import mx.experiencebt.boletos.ui.components.SelloEbt
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.abrirSede
import mx.experiencebt.boletos.ui.theme.Apariencia
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones
import java.time.Instant

/** Lo que se abre en una hoja desde «Tu día». */
private enum class Hoja { Llegar, Estacionar, Comer, Acceso, Reglas, Servicios, Preguntas }

/**
 * «Tu día» (pestaña Info): dónde es, cómo se llega, a qué hora pasa cada cosa y qué se puede llevar. Todo sale de la
 * ficha y de la base; lo que el cliente no ha capturado no aparece.
 */
@Composable
fun PantallaInfo(modelo: AppModelo, abrirAsistente: () -> Unit = {}, abrirCuenta: () -> Unit = {}, cerrar: (() -> Unit)? = null) {
    val p = LocalPaleta.current
    val c = modelo.catalogo
    val ctx = LocalContext.current
    val apariencia by modelo.apariencia.collectAsStateWithLifecycle()
    val ficha by modelo.configEvento.collectAsStateWithLifecycle()
    // La ficha es del evento principal del cliente: con otro abierto solo vale lo que dice ese evento.
    val config = if (cerrar == null || modelo.activoEsPrincipal) ficha else ficha.copy(pagina = null, hechos = null)
    val carga by modelo.carga.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    var hoja by rememberSaveable { mutableStateOf<Hoja?>(null) }

    val info = config.pagina?.info
    val llegar = config.pagina?.primera<Seccion.Llegar>()
    val evento = (carga as? Carga.Listo)?.evento?.takeIf { cerrar != null || modelo.activoEsPrincipal }
    val inicia = evento?.inicia ?: config.hechos?.inicia
    val termina = if (evento != null) evento.termina else config.hechos?.termina
    val ahora = remember { Instant.now() }
    val cuenta = TuDia.cuenta(inicia, termina, ahora)
    // El lugar solo si hay un boleto pagado de este evento en el teléfono.
    val lugar = ordenes.firstOrNull { it.pagada && it.host == c.host && (it.eventoSlug ?: c.slug) == c.slug }
        ?.pases?.pases?.firstOrNull()?.lugar
    val momentos = TuDia.momentos(info?.programa.orEmpty(), evento?.extra?.puertas, inicia, termina, c.sede, lugar)
    val temas = TuDia.temas(info?.transporte.orEmpty(), info?.servicios.orEmpty())
    val rutas = TuDia.sinTema(info?.transporte.orEmpty())
        .ifEmpty { llegar?.transporte?.takeIf { it.isNotBlank() }?.let { listOf("En transporte público" to it) }.orEmpty() }
    val servicios = TuDia.sinTema(info?.servicios.orEmpty())
    val reglas = info?.reglas.orEmpty()
    val dia = if (inicia != null && !TuDia.variosDias(inicia, termina)) Fechas.diaCorto(inicia) else c.fechas
    val abrirMapa: () -> Unit = { abrirSede(ctx, c) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = Medidas.l),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (cerrar != null) BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver al evento", onClick = cerrar, modifier = Modifier.padding(top = Medidas.s))
        Column(Modifier.padding(top = if (cerrar == null) Medidas.l else 0.dp)) {
            TopeLetra(1.3f) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Tu día", style = MaterialTheme.typography.displaySmall, color = p.texto, modifier = Modifier.weight(1f).semantics { heading() })
                    if (cuenta != null) Text(cuenta, style = MaterialTheme.typography.titleSmall, color = p.acentoTexto)
                }
            }
            Text(listOf(c.titulo, dia).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodyLarge, color = p.apagado)
        }

        if (c.sede.isNotBlank()) TarjetaSede(c.sede, c.direccion, c.mapsQuery, abrirMapa)

        if (temas.isNotEmpty()) {
            Atajos(
                buildList {
                    add(Atajo("Llegar", Modulo.Llegar) { if (rutas.isEmpty() && llegar?.aviso.isNullOrBlank()) abrirMapa() else hoja = Hoja.Llegar })
                    if (TuDia.Tema.Estacionar in temas) add(Atajo("Estacionar", Modulo.Estaciona) { hoja = Hoja.Estacionar })
                    if (TuDia.Tema.Comer in temas) add(Atajo("Comer", Modulo.Comida) { hoja = Hoja.Comer })
                    if (TuDia.Tema.Acceso in temas) add(Atajo("Acceso", Modulo.Accesible) { hoja = Hoja.Acceso })
                },
            )
        }

        if (momentos.isNotEmpty()) {
            LineaDelDia(momentos, TuDia.actual(momentos, inicia, ahora))
        } else if (c.fechas.isNotBlank()) {
            GrupoModulos {
                FilaModulo(Modulo.Calendario, c.fechas, "Fechas")
                if (c.horario.isNotBlank()) FilaModulo(Modulo.Reloj, c.horario, "Horario", divisor = true)
            }
        }

        val hayRutas = temas.isEmpty() && (rutas.isNotEmpty() || !llegar?.aviso.isNullOrBlank())
        GrupoModulos {
            if (hayRutas) FilaModulo(Modulo.Camion, "Rutas para llegar") { hoja = Hoja.Llegar }
            if (reglas.isNotEmpty()) FilaModulo(Modulo.Escudo, "Qué puedes llevar", divisor = hayRutas) { hoja = Hoja.Reglas }
            if (servicios.isNotEmpty()) FilaModulo(Modulo.Info, "Servicios de la sede", divisor = hayRutas || reglas.isNotEmpty()) { hoja = Hoja.Servicios }
            FilaModulo(
                Modulo.Asistente, "Pregúntale al asistente", divisor = hayRutas || reglas.isNotEmpty() || servicios.isNotEmpty(),
                onClick = abrirAsistente,
            )
            if (c.preguntas.isNotEmpty()) FilaModulo(Modulo.Preguntas, "Preguntas frecuentes", divisor = true) { hoja = Hoja.Preguntas }
            FilaModulo(Modulo.Compartir, "Comparte el evento", divisor = true, chevron = false) {
                Acciones.compartir(ctx, "${c.titulo} · ${c.fechas}. Boletos oficiales: ${c.web}/events/${c.slug}")
            }
        }

        // Abierta desde un evento: la cuenta, la apariencia y la ayuda viven en su pestaña.
        if (cerrar == null) GrupoModulos {
            FilaModulo(
                Modulo.Cuenta, sesion?.nombre?.ifBlank { null } ?: if (sesion != null) "Tu cuenta" else "Entra o crea tu cuenta",
                sesion?.correo ?: "Tus boletos en cualquier teléfono", onClick = abrirCuenta,
            )
        }

        if (cerrar == null) Column {
            Etiqueta("Apariencia", Modifier.padding(start = Medidas.l, top = Medidas.s, bottom = Medidas.s))
            Segmentado(apariencia) { modelo.cambiarApariencia(it) }
        }

        if (cerrar == null) Column {
            Etiqueta("Ayuda", Modifier.padding(start = Medidas.l, top = Medidas.s, bottom = Medidas.s))
            GrupoModulos {
                // WhatsApp y correo de soporte salen solos cuando `data/Contacto.kt` tenga los datos oficiales.
                FilasContacto(c, folio = ordenes.firstOrNull()?.publicId)
                Fila("Términos y condiciones", icono = Icons.Outlined.Description, divisor = true, chevron = true, onClick = { Acciones.abrirWeb(ctx, c.web + "/terminos") })
                Fila("Aviso de privacidad", icono = Icons.Outlined.PrivacyTip, divisor = true, chevron = true, onClick = { Acciones.abrirWeb(ctx, c.web + "/privacidad") })
            }
        }

        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            if (cerrar == null) SelloEbt()
            // «Acerca de esta app» (ronda 9 §1.7): de quién son los boletos y quién los opera.
            Text("${c.cliente} · Boletos con ExperienceBT", style = MaterialTheme.typography.bodySmall, color = p.apagado, textAlign = TextAlign.Center)
            if (cerrar != null) Spacer(Modifier.height(Medidas.xl)) else Text("Versión ${BuildConfig.VERSION_NAME}", style = Dato.etiqueta, color = p.apagado, modifier = Modifier.padding(top = Medidas.xs, bottom = Medidas.xl))
        }
    }

    hoja?.let { h ->
        val cerrar = { hoja = null }
        when (h) {
            Hoja.Llegar -> HojaDatos("Cómo llegar", rutas + listOfNotNull(llegar?.aviso?.takeIf { it.isNotBlank() }?.let { "Antes de salir" to it }), cerrar) {
                BotonPrimario("Abrir en Mapas", onClick = { cerrar(); abrirMapa() }, modifier = Modifier.fillMaxWidth().padding(top = Medidas.l))
            }
            Hoja.Estacionar -> HojaDatos("Estacionar", temas[TuDia.Tema.Estacionar].orEmpty(), cerrar)
            Hoja.Comer -> HojaDatos("Comer", temas[TuDia.Tema.Comer].orEmpty(), cerrar)
            Hoja.Acceso -> HojaDatos("Acceso", temas[TuDia.Tema.Acceso].orEmpty(), cerrar)
            Hoja.Servicios -> HojaDatos("Servicios de la sede", servicios, cerrar)
            Hoja.Reglas -> HojaDatos("Qué puedes llevar", reglas.map { it to "" }, cerrar)
            Hoja.Preguntas -> HojaPreguntas(c.preguntas, cerrar)
        }
    }
}

/** El mapa y, debajo, la sede con el primario «Cómo llegar». */
@Composable
private fun TarjetaSede(sede: String, direccion: String, consulta: String, abrir: () -> Unit) {
    val p = LocalPaleta.current
    val grande = LocalDensity.current.fontScale >= 1.4f
    Column(Modifier.fillMaxWidth().superficie(RadioMaqueta)) {
        MapaSede(consulta, sede, abrir, Modifier.fillMaxWidth().height(168.dp))
        Row(Modifier.padding(horizontal = 14.dp, vertical = Medidas.m), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(sede, style = MaterialTheme.typography.titleMedium, color = p.texto)
                if (direccion.isNotBlank()) Text(direccion, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            }
            if (!grande) {
                Spacer(Modifier.width(Medidas.m))
                BotonPrimario("Cómo llegar", onClick = abrir)
            }
        }
        if (grande) BotonPrimario("Cómo llegar", onClick = abrir, modifier = Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, bottom = 14.dp))
    }
}

private class Atajo(val titulo: String, val modulo: Modulo, val accion: () -> Unit)

/** De dos a cuatro íconos grandes: lo que se busca el día del evento, a un toque. */
@Composable
private fun Atajos(lista: List<Atajo>) {
    val p = LocalPaleta.current
    TopeLetra(1.15f) {
        Row(Modifier.fillMaxWidth().superficie(RadioMaqueta).padding(horizontal = 6.dp, vertical = 8.dp)) {
            lista.forEach { a ->
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = a.accion).padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Icono3D(a.modulo, lado = 58.dp)
                    Spacer(Modifier.height(Medidas.xs))
                    Text(a.titulo, style = MaterialTheme.typography.titleSmall, color = p.texto, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

/** Los momentos en orden; el que corre (o el primero) va con el color del cliente. */
@Composable
private fun LineaDelDia(momentos: List<Momento>, actual: Int) {
    val p = LocalPaleta.current
    val escala = LocalDensity.current.fontScale
    Column(Modifier.fillMaxWidth().superficie(RadioMaqueta).padding(horizontal = Medidas.l, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(Medidas.l)) {
        momentos.forEachIndexed { i, m ->
            Row(Modifier.semantics(mergeDescendants = true) { }) {
                Text(m.hora, style = Dato.normal, color = p.texto, modifier = Modifier.widthIn(min = 52.dp * escala, max = 96.dp * escala))
                Box(
                    Modifier.padding(start = Medidas.m, end = 14.dp, top = 5.dp * escala).size(12.dp).clip(CircleShape)
                        .background(if (i == actual) p.acento else if (p.oscuro) Color(0xFF3A3F49) else Color(0xFFCDD2D9)),
                )
                Column(Modifier.weight(1f)) {
                    Text(m.titulo, style = MaterialTheme.typography.titleMedium, color = p.texto)
                    if (m.detalle.isNotBlank()) Text(m.detalle, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                }
            }
        }
    }
}

@Composable
private fun HojaDatos(titulo: String, datos: List<Pair<String, String>>, cerrar: () -> Unit, pie: @Composable ColumnScope.() -> Unit = {}) {
    val p = LocalPaleta.current
    HojaSimple(onCerrar = cerrar) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
            Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.padding(bottom = Medidas.s).semantics { heading() })
            datos.forEachIndexed { i, (t, d) ->
                if (i > 0) Divisor(sangria = 0.dp)
                Column(Modifier.fillMaxWidth().padding(vertical = 14.dp)) {
                    Text(t, style = MaterialTheme.typography.titleMedium, color = p.texto)
                    if (d.isNotBlank()) Text(d, style = MaterialTheme.typography.bodyLarge, color = p.apagado)
                }
            }
            pie()
        }
    }
}

@Composable
private fun HojaPreguntas(preguntas: List<Pair<String, String>>, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    var abierta by rememberSaveable { mutableIntStateOf(-1) }
    HojaSimple(onCerrar = cerrar) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState())) {
            Text(
                "Preguntas frecuentes", style = MaterialTheme.typography.headlineSmall, color = p.texto,
                modifier = Modifier.padding(bottom = Medidas.s).semantics { heading() },
            )
            preguntas.forEachIndexed { i, (q, a) ->
                if (i > 0) Divisor(sangria = 0.dp)
                val girada by animateFloatAsState(if (abierta == i) 180f else 0f, tween(200), label = "flecha")
                Column(
                    Modifier.fillMaxWidth().animateContentSize(tween(200))
                        .clickable(role = Role.Button, onClickLabel = if (abierta == i) "Cerrar" else "Abrir") { abierta = if (abierta == i) -1 else i }
                        .heightIn(min = 56.dp).padding(vertical = 14.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(q, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(Medidas.s))
                        Icon(Icons.Outlined.ExpandMore, null, tint = p.apagado, modifier = Modifier.rotate(girada))
                    }
                    if (abierta == i) Text(a, style = MaterialTheme.typography.bodyLarge, color = p.apagado, modifier = Modifier.padding(top = Medidas.s))
                }
            }
        }
    }
}

/** Segmentado Claro / Oscuro / Sistema: pista neutra y la opción activa en superficie (sin color de acento). */
@Composable
internal fun Segmentado(actual: Apariencia, elegir: (Apariencia) -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth().clip(CircleShape).background(p.superficie2).padding(Medidas.xs).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(Medidas.xs),
    ) {
        Apariencia.entries.forEach { a ->
            val activa = a == actual
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .then(if (activa) Modifier.shadow(1.dp, CircleShape) else Modifier)
                    .clip(CircleShape)
                    .background(if (activa) p.superficie else Color.Transparent)
                    .selectable(selected = activa, role = Role.RadioButton) { elegir(a) },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    when (a) {
                        Apariencia.Claro -> "Claro"
                        Apariencia.Oscuro -> "Oscuro"
                        Apariencia.Sistema -> "Sistema"
                    },
                    style = MaterialTheme.typography.labelLarge, color = if (activa) p.texto else p.apagado,
                    modifier = Modifier.padding(vertical = Medidas.s),
                )
            }
        }
    }
}
