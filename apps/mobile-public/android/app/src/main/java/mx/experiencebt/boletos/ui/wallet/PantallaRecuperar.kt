package mx.experiencebt.boletos.ui.wallet

import android.content.ClipboardManager
import android.content.Context
import android.util.Patterns
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ContentPaste
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Recuperacion
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTonal
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Franja
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.runtime.remember
import androidx.compose.ui.semantics.Role
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.TituloSeccion
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones

/**
 * «Recuperar mis boletos» (ronda 8 §4.6): con el correo de la compra, la API reenvía el enlace «Ver mis boletos» de
 * cada compra (`POST /orders/recover`, responde igual haya o no compras). Si el servidor aún no tiene la función, o
 * si el comprador ya encontró el correo, puede pegar el enlace aquí mismo.
 */
@Composable
fun PantallaRecuperar(modelo: AppModelo, cerrar: () -> Unit) {
    IconosSistema()
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val estado by modelo.recuperacion.collectAsStateWithLifecycle()
    var correo by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    DisposableEffect(Unit) {
        onDispose {
            modelo.reiniciarRecuperacion()
            modelo.hostRecuperar = null
        }
    }
    val enviar: () -> Unit = {
        intento = true
        if (correoOk) modelo.recuperar(correo)
    }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Column(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()),
        ) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Volver" }) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, null, tint = p.texto)
                }
            }
            Column(
                Modifier.align(Alignment.CenterHorizontally).widthIn(max = 640.dp).fillMaxWidth()
                    .padding(horizontal = Medidas.margen).padding(bottom = Medidas.xxl),
            ) {
                TituloGrande(
                    "Recuperar mis boletos",
                    subtitulo = "Te mandamos de nuevo el enlace «Ver mis boletos» de cada compra. Ábrelo en este equipo y tus boletos aparecerán aquí.",
                )
                // `/orders/recover` es por host: con compras de varios clientes se pregunta de cuál (ronda 9 §1.8).
                val clientes = remember { modelo.clientesConCompras() }
                if (clientes.size > 1) {
                    val elegido = modelo.hostRecuperar ?: modelo.hostCliente
                    Grupo(Modifier.padding(bottom = Medidas.l), encabezado = "¿De qué evento?") {
                        clientes.forEachIndexed { i, (host, nombre) ->
                            Row(
                                Modifier.fillMaxWidth().heightIn(min = 56.dp)
                                    .selectable(selected = host == elegido, role = Role.RadioButton) {
                                        modelo.hostRecuperar = host
                                        modelo.reiniciarRecuperacion()
                                    }
                                    .padding(horizontal = Medidas.l, vertical = Medidas.m),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(nombre, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
                                RadioButton(
                                    selected = host == elegido, onClick = null,
                                    colors = RadioButtonDefaults.colors(selectedColor = p.texto, unselectedColor = p.apagado),
                                )
                            }
                            if (i < clientes.lastIndex) Divisor()
                        }
                    }
                }
                OutlinedTextField(
                    value = correo, onValueChange = { correo = it; if (estado !is Recuperacion.Enviando) modelo.reiniciarRecuperacion() },
                    label = { Text("Correo con el que compraste") }, singleLine = true,
                    isError = intento && !correoOk, supportingText = if (intento && !correoOk) ({ Text("Revisa tu correo") }) else null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { enviar() }),
                    colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(Medidas.m))
                BotonPrimario(
                    "Enviar enlaces", onClick = enviar, cargando = estado is Recuperacion.Enviando, modifier = Modifier.fillMaxWidth(),
                )

                Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                    when (val e = estado) {
                        Recuperacion.Enviada -> {
                            Spacer(Modifier.height(Medidas.l))
                            Franja(
                                Icons.Outlined.MarkEmailRead, "Revisa tu correo",
                                texto = "Si hay compras con ese correo, te enviamos los enlaces. Ábrelos en este equipo y tus boletos aparecerán aquí.",
                            )
                            Spacer(Modifier.height(Medidas.s))
                            BotonTonal("Abrir mi correo", onClick = {
                                if (!Acciones.abrirCorreo(ctx)) modelo.avisar("No encontramos una app de correo en este equipo")
                            }, icono = Icons.Outlined.Inbox, modifier = Modifier.fillMaxWidth())
                        }
                        Recuperacion.Limite -> {
                            Spacer(Modifier.height(Medidas.l))
                            Franja(Icons.Outlined.Schedule, "Ya enviamos los enlaces", texto = "Espera unos minutos para pedirlos otra vez. Revisa también Spam y Promociones.")
                        }
                        Recuperacion.NoDisponible -> {
                            Spacer(Modifier.height(Medidas.l))
                            Franja(
                                Icons.Outlined.ErrorOutline, "Por ahora no podemos enviarlos desde la app",
                                texto = "Busca el correo «Ver mis boletos» y pega su enlace aquí abajo.",
                            )
                        }
                        is Recuperacion.Error -> {
                            Spacer(Modifier.height(Medidas.l))
                            Franja(Icons.Outlined.ErrorOutline, "No pudimos enviar los enlaces", texto = e.mensaje)
                        }
                        else -> Unit
                    }
                }

                TituloSeccion("¿Ya tienes el correo?", Modifier.padding(top = Medidas.xxl, bottom = Medidas.s))
                Text(
                    "Pega el enlace «Ver mis boletos». Si lo abres en este equipo, el boleto se agrega solo.",
                    style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                )
                Spacer(Modifier.height(Medidas.m))
                CampoEnlace(modelo, alAgregar = cerrar)

                Grupo(
                    Modifier.padding(top = Medidas.xxl), encabezado = "¿No encuentras el correo?",
                    pie = "Búscalo como «Ver mis boletos» de ExperienceBT, también en Spam y Promociones. Llegó al correo que escribiste al comprar.",
                ) {
                    FilasContacto(modelo.catalogoApp, folio = null)
                }
            }
        }
    }
}

/**
 * Pegar el enlace del correo: el portapapeles se lee solo al tocar «Pegar» (nunca al abrir la pantalla). Lo usan la
 * hoja «Agregar» de la cartera y «Recuperar mis boletos».
 */
@Composable
internal fun CampoEnlace(modelo: AppModelo, alAgregar: () -> Unit, primario: Boolean = false) {
    val ctx = LocalContext.current
    var texto by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value = texto, onValueChange = { texto = it; error = false }, label = { Text("Enlace del correo") },
        isError = error, supportingText = if (error) ({ Text("Ese enlace no es de un boleto de ExperienceBT") }) else null,
        colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(), maxLines = 3,
        trailingIcon = {
            IconButton(onClick = {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                texto = cm.primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString().orEmpty()
                error = false
            }, modifier = Modifier.semantics { contentDescription = "Pegar del portapapeles" }) {
                Icon(Icons.Outlined.ContentPaste, null, tint = LocalPaleta.current.texto)
            }
        },
    )
    Spacer(Modifier.height(Medidas.s))
    val agregar: () -> Unit = {
        if (texto.isNotBlank() && modelo.agregarDesdeEnlace(texto)) {
            alAgregar()
            modelo.avisar("Boleto agregado")
        } else {
            error = true
        }
    }
    if (primario) {
        BotonPrimario("Agregar boleto", onClick = agregar, habilitado = texto.isNotBlank(), modifier = Modifier.fillMaxWidth())
    } else {
        BotonTonal("Agregar boleto", onClick = agregar, icono = Icons.Outlined.Add, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
internal fun coloresCampo() = LocalPaleta.current.let { p ->
    OutlinedTextFieldDefaults.colors(
        focusedBorderColor = p.foco, unfocusedBorderColor = p.linea, focusedLabelColor = p.foco,
        unfocusedLabelColor = p.apagado, focusedTextColor = p.texto, unfocusedTextColor = p.texto, cursorColor = p.foco,
    )
}
