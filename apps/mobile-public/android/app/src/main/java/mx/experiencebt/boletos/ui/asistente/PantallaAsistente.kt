package mx.experiencebt.boletos.ui.asistente

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.Send
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.data.AsistenteIa
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.superficie
import mx.experiencebt.boletos.ui.home.abrirSede
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * «Pregúntale a {evento}» (ola 3): charla corta con la IA del cliente, con botones que hacen la cosa (ver el boleto,
 * comprar, cómo llegar, recuperar, soporte). Si la IA no está o llegó al tope, contesta la FAQ del teléfono.
 */
@Composable
fun PantallaAsistente(
    modelo: AppModelo,
    cerrar: () -> Unit,
    abrirBoleto: (String) -> Unit,
    comprar: () -> Unit,
    recuperar: () -> Unit,
) {
    IconosSistema()
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val c = modelo.catalogo
    val charla by modelo.charla.collectAsStateWithLifecycle()
    val pensando by modelo.pensando.collectAsStateWithLifecycle()
    val ordenes by modelo.cartera.ordenes.collectAsStateWithLifecycle()
    var texto by rememberSaveable { mutableStateOf("") }
    val lista = rememberLazyListState()
    val enviar: (String) -> Unit = { t ->
        if (t.trim().length >= 2 && !pensando) {
            modelo.preguntar(t)
            texto = ""
        }
    }
    LaunchedEffect(charla.size, pensando) {
        val total = charla.size + (if (pensando) 1 else 0) + 1
        lista.animateScrollToItem(total - 1)
    }
    val hacer: (AsistenteIa.Boton) -> Unit = { b ->
        when (b.accion) {
            AsistenteIa.Accion.AbrirBoleto -> (b.publicId ?: ordenes.firstOrNull { it.host == modelo.eventoHost }?.publicId)?.let(abrirBoleto)
            AsistenteIa.Accion.Comprar -> comprar()
            AsistenteIa.Accion.ComoLlegar -> abrirSede(ctx, c)
            AsistenteIa.Accion.Recuperar -> recuperar()
            AsistenteIa.Accion.Contacto -> Unit
        }
    }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Volver" }) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, null, tint = p.texto)
                }
                Spacer(Modifier.weight(1f))
                if (charla.isNotEmpty()) {
                    IconButton(onClick = { modelo.reiniciarCharla() }, enabled = !pensando, modifier = Modifier.semantics { contentDescription = "Empezar de nuevo" }) {
                        Icon(Icons.Outlined.Refresh, null, tint = p.texto)
                    }
                }
            }
            LazyColumn(
                Modifier.weight(1f).fillMaxWidth().align(Alignment.CenterHorizontally).widthIn(max = 640.dp),
                state = lista,
                verticalArrangement = Arrangement.spacedBy(Medidas.m),
            ) {
                item("titulo") {
                    Column(Modifier.padding(horizontal = Medidas.margen)) {
                        TituloGrande(
                            "Pregúntale a ${c.titulo}",
                            subtitulo = "Horarios, accesos, cómo llegar o dónde está tu boleto. Responde con lo que publicó ${c.cliente}.",
                        )
                        if (charla.isEmpty()) {
                            Etiqueta("Prueba con", Modifier.padding(start = Medidas.l, bottom = Medidas.s))
                            Column(Modifier.fillMaxWidth().superficie()) {
                                AsistenteIa.sugerencias(modelo.faqAsistente, ordenes.isNotEmpty()).forEach { s ->
                                    Text(
                                        s, style = MaterialTheme.typography.bodyLarge, color = p.texto,
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable { enviar(s) }
                                            .padding(horizontal = Medidas.l, vertical = Medidas.m),
                                    )
                                }
                            }
                        }
                    }
                }
                itemsIndexed(charla) { _, turno -> Burbuja(turno, hacer, c, ordenes.firstOrNull()?.publicId) }
                if (pensando) {
                    item("pensando") {
                        Row(
                            Modifier.padding(horizontal = Medidas.margen).semantics { liveRegion = LiveRegionMode.Polite; contentDescription = "Buscando la respuesta" },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            CircularProgressIndicator(Modifier.size(18.dp), color = p.apagado, strokeWidth = 2.dp)
                            Text("Buscando…", style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(start = Medidas.s))
                        }
                    }
                }
                item("pie") {
                    Text(
                        "Las respuestas las arma una IA con los datos del evento. Para cambios o reembolsos, el equipo del evento decide.",
                        style = MaterialTheme.typography.bodySmall, color = p.apagado,
                        modifier = Modifier.padding(horizontal = Medidas.margen, vertical = Medidas.l),
                    )
                }
            }
            Row(
                Modifier.fillMaxWidth().align(Alignment.CenterHorizontally).widthIn(max = 640.dp)
                    .padding(horizontal = Medidas.margen, vertical = Medidas.s),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it.take(AsistenteIa.MAX_PREGUNTA) },
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Escribe tu pregunta") },
                    maxLines = 4,
                    shape = RoundedCornerShape(24.dp),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { enviar(texto) }),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, cursorColor = p.foco,
                        focusedTextColor = p.texto, unfocusedTextColor = p.texto,
                    ),
                )
                IconButton(
                    onClick = { enviar(texto) },
                    enabled = texto.trim().length >= 2 && !pensando,
                    modifier = Modifier.padding(start = Medidas.xs).semantics { contentDescription = "Enviar pregunta" },
                ) {
                    Icon(Icons.AutoMirrored.Outlined.Send, null, tint = if (texto.trim().length >= 2 && !pensando) p.acentoTexto else p.apagado)
                }
            }
        }
    }
}

@Composable
private fun Burbuja(
    turno: AsistenteIa.Turno,
    hacer: (AsistenteIa.Boton) -> Unit,
    c: mx.experiencebt.boletos.data.cliente.EventoCatalogo,
    folio: String?,
) {
    val p = LocalPaleta.current
    if (turno.deUsuario) {
        Row(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen), horizontalArrangement = Arrangement.End) {
            Text(
                turno.texto, style = MaterialTheme.typography.bodyLarge, color = p.texto,
                modifier = Modifier.widthIn(max = 300.dp).background(p.superficie2, RoundedCornerShape(18.dp)).padding(horizontal = Medidas.l, vertical = Medidas.m),
            )
        }
        return
    }
    Column(Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).semantics { liveRegion = LiveRegionMode.Polite }) {
        Text(
            turno.texto, style = MaterialTheme.typography.bodyLarge, color = p.texto,
            modifier = Modifier.fillMaxWidth().superficie().padding(Medidas.l),
        )
        if (turno.local) {
            Text(
                "Respuesta de las preguntas frecuentes del evento.",
                style = MaterialTheme.typography.bodySmall, color = p.apagado, modifier = Modifier.padding(start = Medidas.l, top = Medidas.xs),
            )
        }
        turno.botones.filter { it.accion != AsistenteIa.Accion.Contacto }.forEach { b ->
            BotonTonal(b.accion.texto, onClick = { hacer(b) }, icono = icono(b.accion), modifier = Modifier.fillMaxWidth().padding(top = Medidas.s))
        }
        if (turno.botones.any { it.accion == AsistenteIa.Accion.Contacto }) {
            Grupo(Modifier.padding(top = Medidas.s)) { FilasContacto(c, folio = folio) }
        }
    }
}

private fun icono(a: AsistenteIa.Accion) = when (a) {
    AsistenteIa.Accion.AbrirBoleto -> Icons.Outlined.ConfirmationNumber
    AsistenteIa.Accion.Comprar -> Icons.Outlined.ShoppingBag
    AsistenteIa.Accion.ComoLlegar -> Icons.Outlined.Directions
    AsistenteIa.Accion.Recuperar -> Icons.Outlined.MarkEmailRead
    AsistenteIa.Accion.Contacto -> null
}
