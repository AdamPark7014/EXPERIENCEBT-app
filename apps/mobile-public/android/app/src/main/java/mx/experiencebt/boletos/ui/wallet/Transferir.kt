package mx.experiencebt.boletos.ui.wallet

import android.util.Patterns
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Mail
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.data.Transferencias
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.cuenta.Campo
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/**
 * Pasar un boleto a otra persona. Hasta que lo acepta, el boleto sigue siendo de quien lo envía y se puede cancelar; al
 * aceptarlo cambia el QR y el de este teléfono deja de entrar.
 */
@Composable
fun HojaTransferir(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, abrirCuenta: () -> Unit) {
    val p = LocalPaleta.current
    val alcance = rememberCoroutineScope()
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    LaunchedEffect(sesion?.correo) { modelo.cargarBuzon() }

    val pases = o.pases?.pases.orEmpty()
    val pendientes = buzon.enviadas.filter { t -> t.pendiente(System.currentTimeMillis()) && pases.any { it.ticketId == t.ticketId } }
    val libres = pases.withIndex().filter { (_, b) -> !b.usado && pendientes.none { it.ticketId == b.ticketId } }
    var elegido by rememberSaveable { mutableStateOf<String?>(null) }
    val boleto = libres.firstOrNull { it.value.ticketId == elegido } ?: libres.firstOrNull()
    var correo by rememberSaveable { mutableStateOf("") }
    var mensaje by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    val propio = correo.trim().equals(sesion?.correo, ignoreCase = true)

    HojaSimple(onCerrar = cerrar) {
        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState())) {
            Text("Transferir un boleto", style = MaterialTheme.typography.headlineSmall, color = p.texto, modifier = Modifier.semantics { heading() })
            Spacer(Modifier.height(Medidas.xs))
            Text(
                if (sesion == null) "Entra a tu cuenta para enviarlo. Así sabemos que el boleto es tuyo y nadie más puede pasarlo."
                else "Le llega un correo para aceptarlo. Cuando lo acepte, el QR de este teléfono deja de entrar.",
                style = MaterialTheme.typography.bodyMedium, color = p.apagado,
            )
            if (sesion == null) {
                Spacer(Modifier.height(Medidas.xl))
                BotonPrimario("Entrar a mi cuenta", onClick = { cerrar(); abrirCuenta() }, modifier = Modifier.fillMaxWidth())
                return@Column
            }

            if (pendientes.isNotEmpty()) {
                Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Esperando respuesta") {
                    pendientes.forEachIndexed { i, t ->
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Fila(t.correo, Modifier.weight(1f), icono = Icons.Outlined.Mail, subtitulo = t.lugar ?: "Entrada general", divisor = i > 0)
                            BotonTexto("Cancelar", color = p.error, onClick = {
                                if (!trabajando) alcance.launch {
                                    trabajando = true
                                    error = modelo.cancelarTransferencia(t.id)
                                    trabajando = false
                                }
                            })
                        }
                    }
                }
            }

            if (boleto == null) {
                if (pendientes.isEmpty()) {
                    Text("Todos los boletos de esta compra ya se usaron.", style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(top = Medidas.xl))
                }
            } else {
                if (libres.size > 1) {
                    Column(Modifier.padding(top = Medidas.l).selectableGroup()) {
                        libres.forEach { (i, b) ->
                            Row(
                                Modifier.fillMaxWidth().heightIn(min = 48.dp)
                                    .selectable(selected = b.ticketId == boleto.value.ticketId, role = Role.RadioButton) { elegido = b.ticketId },
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                RadioButton(b.ticketId == boleto.value.ticketId, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = p.texto, unselectedColor = p.apagado))
                                Text(
                                    "Boleto ${i + 1} · ${b.lugar ?: "Entrada general"}", style = MaterialTheme.typography.titleMedium, color = p.texto,
                                    modifier = Modifier.padding(start = Medidas.m),
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(Medidas.l))
                Campo(
                    correo, { correo = it; error = null }, "Correo de la otra persona", error = intento && (!correoOk || propio),
                    ayuda = if (propio) "Ese es tu correo" else "Revisa el correo", tipo = KeyboardType.Email,
                )
                Spacer(Modifier.height(Medidas.s))
                Campo(mensaje, { mensaje = it.take(280) }, "Mensaje (opcional)", accion = ImeAction.Done)
                Spacer(Modifier.height(Medidas.l))
                BotonPrimario(
                    "Enviar boleto", cargando = trabajando, modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        intento = true
                        if (correoOk && !propio && !trabajando) alcance.launch {
                            trabajando = true
                            error = modelo.transferir(boleto.value.ticketId, correo, mensaje)
                            trabajando = false
                            if (error == null) {
                                modelo.avisar("Boleto enviado a ${correo.trim()}")
                                cerrar()
                            }
                        }
                    },
                )
            }
            error?.let {
                Text(
                    it, style = MaterialTheme.typography.bodyMedium, color = p.error,
                    modifier = Modifier.padding(top = Medidas.m).semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
        }
    }
}

/** En «Tu cuenta»: los boletos que otra persona envió a este correo y el campo para escribir el código del correo. */
@Composable
internal fun BoletosRecibidos(modelo: AppModelo) {
    val p = LocalPaleta.current
    val alcance = rememberCoroutineScope()
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { modelo.cargarBuzon() }
    var texto by rememberSaveable { mutableStateOf("") }
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val aceptar: (String?) -> Unit = { codigo ->
        if (codigo == null) {
            error = "El código empieza con TRF-. Cópialo del correo que te llegó."
        } else if (!trabajando) {
            alcance.launch {
                trabajando = true
                error = modelo.aceptarTransferencia(codigo)
                trabajando = false
                if (error == null) {
                    texto = ""
                    modelo.avisar("Boleto agregado a Mis boletos")
                }
            }
        }
    }
    val porAceptar = buzon.recibidas.filter { it.pendiente(System.currentTimeMillis()) && it.codigo != null }

    if (porAceptar.isNotEmpty()) {
        Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Te enviaron") {
            porAceptar.forEachIndexed { i, t ->
                Fila(t.evento, icono = Icons.Outlined.ConfirmationNumber, subtitulo = (t.lugar ?: "Entrada general") + " · Toca para aceptarlo", chevron = true, divisor = i > 0, onClick = { aceptar(t.codigo) })
            }
        }
    }
    Column(Modifier.padding(top = Medidas.xl)) {
        Text("¿Te enviaron un boleto?", style = MaterialTheme.typography.titleMedium, color = p.texto)
        Text("Escribe el código del correo o pega su enlace.", style = MaterialTheme.typography.bodyMedium, color = p.apagado)
        Spacer(Modifier.height(Medidas.s))
        Campo(texto, { texto = it; error = null }, "Código del boleto", accion = ImeAction.Send, alEnviar = { aceptar(Transferencias.codigo(texto)) })
        error?.let {
            Text(it, style = MaterialTheme.typography.bodyMedium, color = p.error, modifier = Modifier.padding(top = Medidas.s).semantics { liveRegion = LiveRegionMode.Polite })
        }
        if (texto.isNotBlank()) {
            Spacer(Modifier.height(Medidas.m))
            BotonPrimario("Recibir boleto", onClick = { aceptar(Transferencias.codigo(texto)) }, cargando = trabajando, modifier = Modifier.fillMaxWidth())
        }
    }
}
