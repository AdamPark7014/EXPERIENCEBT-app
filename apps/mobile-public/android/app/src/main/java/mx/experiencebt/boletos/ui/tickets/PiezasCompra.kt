package mx.experiencebt.boletos.ui.tickets

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import mx.experiencebt.boletos.ui.components.IconoFila
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import mx.experiencebt.boletos.data.Asistente
import mx.experiencebt.boletos.data.CamposCompra
import mx.experiencebt.boletos.data.Codigo
import mx.experiencebt.boletos.data.EstadoFila
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Carga
import mx.experiencebt.boletos.ui.components.BotonCalendario
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Tarjeta
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** La fecha de apertura se dice en la hora de Puebla, sin importar la zona del teléfono: «15 de enero, 10:00». */
private val ZonaEvento: ZoneId = ZoneId.of("America/Mexico_City")
private val FormatoApertura: DateTimeFormatter = DateTimeFormatter.ofPattern("d 'de' MMMM, HH:mm", Locale.forLanguageTag("es-MX"))

/**
 * Lo que va arriba de las ofertas: la franja con la fecha en que abre la venta (y, si [calendario], «Agregar al
 * calendario»: la pantalla del evento ya tiene su «Agendar» arriba) y, en una preventa, el primer paso: el código. Solo con la carga lista:
 * antes no se sabe si la venta está abierta.
 */
@Composable
internal fun AvisosDeVenta(modelo: AppModelo, listo: Carga.Listo, calendario: Boolean = true) {
    val e = listo.evento
    if (!listo.ventaAbierta) {
        val apertura = e.apertura?.let { "La venta abre el " + it.atZone(ZonaEvento).format(FormatoApertura) }
        val titulo = apertura ?: e.extra.mensajeVenta ?: "La venta aún no abre".takeIf { modelo.puedeAvisar }
        if (titulo != null) Franja(Icons.Outlined.Schedule, titulo, texto = e.extra.mensajeVenta?.takeIf { it != titulo })
        // Su ícono queda en la misma columna que el reloj de la franja.
        if (calendario && modelo.puedeAvisar) BotonCalendario(modelo, Modifier.offset(x = Medidas.l - 12.dp))
        Spacer(Modifier.height(Medidas.s))
    }
    if (listo.ventaAbierta && e.pideCodigo) {
        PasoCodigo(modelo)
        Spacer(Modifier.height(Medidas.s))
    }
}

/**
 * Primer paso de una preventa con código (§2.4): «Esta preventa necesita un código». El código se manda como
 * `saleCode` al apartar; si la API lo rechaza, el campo lo dice.
 */
@Composable
private fun PasoCodigo(modelo: AppModelo) {
    val p = LocalPaleta.current
    var texto by rememberSaveable { mutableStateOf(modelo.codigoVenta.orEmpty()) }
    var intento by rememberSaveable { mutableStateOf(false) }
    val listo = modelo.codigoVenta
    val invalido = intento && !Codigo.valido(texto)
    Tarjeta(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconoFila(Icons.Outlined.Key)
            Spacer(Modifier.width(Medidas.m))
            Text(
                "Esta preventa necesita un código", style = MaterialTheme.typography.titleMedium, color = p.texto,
                modifier = Modifier.semantics { heading() },
            )
        }
        Spacer(Modifier.height(Medidas.s))
        Text(
            "Escríbelo tal como te llegó. Lo revisamos al apartar tus boletos.",
            style = MaterialTheme.typography.bodyMedium, color = p.apagado,
        )
        Spacer(Modifier.height(Medidas.m))
        OutlinedTextField(
            value = texto,
            onValueChange = {
                texto = it.take(Codigo.MAX)
                if (listo != null || modelo.codigoRechazado) modelo.usarCodigoVenta(null)
            },
            label = { Text("Código de preventa") }, singleLine = true,
            isError = invalido || modelo.codigoRechazado,
            supportingText = when {
                modelo.codigoRechazado -> ({ Text(Codigo.PREVENTA_INVALIDO) })
                invalido -> ({ Text("Revisa el código: de 3 a 64 letras o números.") })
                listo != null -> ({ Text("Código listo. Ya puedes elegir tus boletos.") })
                else -> null
            },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
            colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(Medidas.s))
        BotonTonal(
            if (listo != null) "Código listo" else "Usar código",
            icono = if (listo != null) Icons.Outlined.Check else null,
            onClick = {
                intento = true
                if (Codigo.valido(texto)) modelo.usarCodigoVenta(texto)
            },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/** Mientras llega el apartado (o si no se pudo pedir): la hoja no enseña el formulario sin boletos apartados. */
@Composable
internal fun EsperaApartado(pidiendo: Boolean, reintentar: () -> Unit) {
    val p = LocalPaleta.current
    Column(
        Modifier.fillMaxWidth().padding(vertical = Medidas.xl),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (pidiendo) {
            CircularProgressIndicator(Modifier.size(32.dp), color = p.texto, strokeWidth = 3.dp)
            Spacer(Modifier.height(Medidas.l))
            Text(
                "Apartando tus boletos…", style = MaterialTheme.typography.bodyLarge, color = p.texto,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        } else {
            Text("Aún no apartamos tus boletos.", style = MaterialTheme.typography.bodyLarge, color = p.texto)
            Spacer(Modifier.height(Medidas.l))
            BotonTonal("Apartar mis boletos", onClick = reintentar, modifier = Modifier.fillMaxWidth())
        }
    }
}

/** Un bloque de «Datos de los asistentes»: nombre, identificación y las preguntas del evento (límites de la API). */
@Composable
internal fun BloqueAsistente(titulo: String, datos: CamposCompra, valor: Asistente, intento: Boolean, cambiar: (Asistente) -> Unit) {
    Etiqueta(titulo, Modifier.padding(top = Medidas.l, bottom = Medidas.s).semantics { heading() }, color = LocalPaleta.current.texto)
    GrupoCampos {
        val palabras = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next)
        if (datos.nombreTitular) {
            val ok = valor.nombre.trim().length >= 3
            CampoGrupo(
                valor.nombre, { cambiar(valor.copy(nombre = it.take(CamposCompra.MAX_NOMBRE))) }, "Nombre completo",
                if (intento && !ok) "Escribe el nombre de quien entra" else null, palabras,
            )
        }
        if (datos.identificacion) {
            if (datos.nombreTitular) Divisor()
            CampoGrupo(
                valor.identificacion, { cambiar(valor.copy(identificacion = it.take(CamposCompra.MAX_ID))) }, "Identificación",
                if (intento && valor.identificacion.isBlank()) "Escribe su identificación" else null,
                KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Next),
            )
        }
        datos.preguntas.forEachIndexed { i, q ->
            val respuesta = valor.respuestas.getOrNull(i).orEmpty()
            if (i > 0 || datos.nombreTitular || datos.identificacion) Divisor()
            CampoGrupo(
                respuesta,
                { nuevo ->
                    val r = List(datos.preguntas.size) { j -> valor.respuestas.getOrNull(j).orEmpty() }.toMutableList()
                    r[i] = nuevo.take(CamposCompra.MAX_RESPUESTA)
                    cambiar(valor.copy(respuestas = r))
                },
                if (q.requerida) q.etiqueta else "${q.etiqueta} (opcional)", if (intento && q.requerida && respuesta.isBlank()) "Responde esta pregunta" else null,
                KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
            )
        }
    }
}

@Composable
internal fun coloresCampo() = LocalPaleta.current.let { p ->
    OutlinedTextFieldDefaults.colors(
        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
        unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
    )
}

/** «Tu turno vence en 9:41»: la cuenta regresiva del pase de la fila, en mono. */
@Composable
internal fun TurnoRestante(expira: Instant) {
    val p = LocalPaleta.current
    var ahora by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(expira) {
        while (ahora.isBefore(expira)) {
            delay(1_000)
            ahora = Instant.now()
        }
    }
    val quedan = Duration.between(ahora, expira).seconds
    if (quedan <= 0) return
    Spacer(Modifier.height(Medidas.s))
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clearAndSetSemantics { contentDescription = "Tu turno de la fila sigue vigente" }) {
        Icon(Icons.Outlined.Timer, null, tint = p.texto, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(Medidas.s))
        Text("Tu turno vence en ", style = MaterialTheme.typography.bodyMedium, color = p.texto)
        Text(EstadoFila.reloj(quedan), style = Dato.chico, color = p.texto)
    }
}
