package mx.experiencebt.boletos.ui.tickets

import mx.experiencebt.boletos.ui.evento.ventaDe
import android.util.Patterns
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Remove
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.Butaca
import mx.experiencebt.boletos.data.LectorButacas
import mx.experiencebt.boletos.data.Oferta
import mx.experiencebt.boletos.data.TipoZona
import mx.experiencebt.boletos.data.ZonaVenta
import mx.experiencebt.boletos.data.cliente.Cartelera
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.EstadoEspera
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.ControlAviso
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.TextoHoja
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * Los boletos del evento, planos y con una línea entre ellos: nombre, precio con cargos y cuántos se quieren. Lo
 * agotado va al final con «Avísame»; una zona numerada abre sus lugares.
 */
@Composable
internal fun FilasBoletos(flujo: FlujoCompra, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    var espera by rememberSaveable { mutableStateOf(false) }
    if (espera) HojaEspera(flujo.modelo) { espera = false }
    val ordenadas = remember(flujo.ofertas) { flujo.ofertas.sortedBy { if (it.disponible && it.restantes != 0) 0 else 1 } }
    val mapaPendiente by flujo.modelo.mapaPendiente.collectAsStateWithLifecycle()
    Column(modifier.fillMaxWidth()) {
        ordenadas.forEachIndexed { i, o ->
            if (i > 0) Divisor()
            val zona = flujo.zona(o.id)
            val numerada = zona != null && zona.tipo != TipoZona.DE_PIE
            FilaBoleto(
                o, flujo.conCargos[o.id], zona?.color, flujo.carrito[o.id] ?: 0, flujo.maximo(o),
                lugares = flujo.butacas[o.id].orEmpty().takeIf { numerada && it.size == flujo.carrito[o.id] }.orEmpty(),
                abrir = if (numerada) ({ flujo.abrirLugares(o.id) }) else null,
                // Sin el mapa aún no se sabe si la zona es numerada: el selector espera.
                conSelector = !mapaPendiente && flujo.abierta, avisame = { espera = true },
            ) { flujo.cambiar(o.id, it) }
        }
        if (flujo.enCarrito >= flujo.tope) {
            Text(
                "Máximo ${boletosTexto(flujo.tope)} por compra.", style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                modifier = Modifier.padding(top = Medidas.s),
            )
        }
    }
}

@Composable
private fun FilaBoleto(
    o: Oferta, conCargos: Double?, color: Long?, n: Int, maximo: Int, lugares: List<Butaca>, abrir: (() -> Unit)?, conSelector: Boolean,
    avisame: () -> Unit, cambiar: (Int) -> Unit,
) {
    val p = LocalPaleta.current
    val agotada = !o.disponible || o.restantes == 0
    val precio = if (agotada) "Agotado" else buildString {
        append(textoPrecio(o.precio, conCargos))
        if (o.restantes in 1..ZonaVenta.POCOS) append(" · quedan ${o.restantes}")
    }
    Row(
        Modifier.fillMaxWidth()
            .then(if (abrir != null && !agotada) Modifier.clickable(role = Role.Button, onClickLabel = "Elegir lugares", onClick = abrir) else Modifier)
            .heightIn(min = 72.dp).padding(vertical = Medidas.m),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (color != null) {
            Box(Modifier.size(12.dp).clip(CircleShape).background(if (agotada) p.apagado.copy(alpha = 0.4f) else Color(color)))
            Spacer(Modifier.width(Medidas.m))
        }
        Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
            Text(o.nombre, style = MaterialTheme.typography.titleMedium, color = if (agotada) p.apagado else p.texto)
            Text(precio, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            if (lugares.isNotEmpty()) {
                Text(LectorButacas.frase(lugares).replaceFirstChar(Char::uppercase), style = MaterialTheme.typography.bodyMedium, color = p.texto)
            }
        }
        Spacer(Modifier.width(Medidas.s))
        when {
            agotada -> BotonTexto("Avísame", avisame, Modifier.offset(x = 12.dp).semantics { contentDescription = "Avísame si se liberan boletos de ${o.nombre}" }, color = p.enlace)
            abrir != null -> Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = p.apagado)
            conSelector -> Selector(n, maximo, o.nombre, cambiar)
        }
    }
}

/** «– 2 +»: con cero solo se ve el «+». El «+» va lleno; el «–», gris. */
@Composable
internal fun Selector(n: Int, maximo: Int, de: String, cambiar: (Int) -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    TopeLetra(1.3f) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (n > 0) {
                Paso(Icons.Outlined.Remove, "Quitar un boleto de $de", activo = true, fuerte = false) {
                    Hapticos.seleccion(vista)
                    cambiar(n - 1)
                }
                Text(
                    "$n", style = Dato.normal, color = p.texto, textAlign = TextAlign.Center,
                    modifier = Modifier.widthIn(min = 32.dp).semantics {
                        contentDescription = "${boletosTexto(n)} de $de"
                        liveRegion = LiveRegionMode.Polite
                    },
                )
            }
            Paso(Icons.Outlined.Add, "Agregar un boleto de $de", activo = n < maximo, fuerte = true) {
                Hapticos.seleccion(vista)
                cambiar(n + 1)
            }
        }
    }
}

/** Botón redondo de 40 con objetivo de 48. */
@Composable
private fun Paso(icono: ImageVector, etiqueta: String, activo: Boolean, fuerte: Boolean, accion: () -> Unit) {
    val p = LocalPaleta.current
    val fondo = if (fuerte && activo) p.texto else p.superficie2
    val tinta = if (!activo) p.apagado.copy(alpha = 0.5f) else if (fuerte) p.fondo else p.texto
    Box(
        Modifier.size(48.dp).clip(CircleShape).clickable(enabled = activo, role = Role.Button, onClick = accion)
            .semantics { contentDescription = etiqueta },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(fondo), contentAlignment = Alignment.Center) {
            Icon(icono, null, tint = tinta, modifier = Modifier.size(20.dp))
        }
    }
}

/**
 * La barra de abajo mientras se eligen los boletos, según la venta: el total y «Continuar»; sin nada elegido, desde
 * cuánto; y si no se puede comprar, avisar de la apertura, la lista de espera o por qué.
 */
@Composable
internal fun BarraEleccion(flujo: FlujoCompra, elegir: (() -> Unit)?, modifier: Modifier = Modifier) {
    val p = LocalPaleta.current
    val modelo = flujo.modelo
    val e = flujo.listo.evento
    val estado = e.venta.estado.uppercase()
    if (estado == "PAST" || estado == "CANCELLED") return
    val agotado = flujo.ofertas.isNotEmpty() && flujo.ofertas.none { it.disponible && it.restantes != 0 }
    var espera by rememberSaveable { mutableStateOf(false) }
    if (espera) HojaEspera(modelo) { espera = false }
    val ancho = Modifier.widthIn(min = 150.dp)
    when {
        agotado -> BarraCompra("Boletos agotados", null, modifier) { BotonPrimario("Avísame", onClick = { espera = true }, modifier = ancho) }
        flujo.abierta && flujo.enCarrito > 0 -> BarraCompra(flujo.etiquetaBarra(), flujo.cifraBarra(), modifier, flujo.calculando) {
            BotonPrimario("Continuar", onClick = modelo::pedirPagar, habilitado = flujo.puedeSeguir, modifier = ancho)
        }
        flujo.abierta -> {
            val desde = flujo.desde
            BarraCompra(
                if (desde?.second == true) "Desde, con cargos" else "Desde, más cargos".takeIf { desde != null }, desde?.let { pesos(it.first) }, modifier,
            ) {
                BotonPrimario(
                    if (elegir == null) "Continuar" else if (flujo.mapa != null) "Elegir lugares" else "Elegir boletos",
                    onClick = elegir ?: {}, habilitado = elegir != null, modifier = ancho,
                )
            }
        }
        modelo.puedeAvisar -> {
            val desde = flujo.desde
            BarraCompra(
                if (desde?.second == true) "Desde, con cargos" else "Desde, más cargos".takeIf { desde != null }, desde?.let { pesos(it.first) }, modifier,
            ) { ControlAviso(modelo, primario = true, compacto = true, modifier = ancho) }
        }
        else -> BarraCompra(null, null, modifier) {
            Text(
                e.extra.mensajeVenta ?: if (e.venta.puedeComprar) "La venta en línea no está disponible." else Cartelera.pastilla(ventaDe(e), null, e.reloj)?.texto ?: "Venta no disponible",
                style = MaterialTheme.typography.bodyLarge, color = p.apagado, maxLines = 2,
            )
        }
    }
}

/** «Avisarme si se liberan» (§2.5): correo y `POST /waitlist/join`. */
@Composable
internal fun HojaEspera(modelo: AppModelo, cerrar: () -> Unit) {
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
