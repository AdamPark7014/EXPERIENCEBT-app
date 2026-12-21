package mx.experiencebt.boletos.ui.cuenta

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
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.MarkEmailRead
import androidx.compose.material.icons.outlined.PhonelinkRing
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material.icons.outlined.Verified
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import mx.experiencebt.boletos.R
import mx.experiencebt.boletos.ui.util.Acciones
import mx.experiencebt.boletos.data.Sesion
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.EstadoCuenta
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.wallet.coloresCampo

private enum class Modo { Entrar, Crear, Olvide }

/**
 * Cuenta del comprador (ola 3 §3.1): con sesión, las compras de este teléfono quedan en la cuenta y las de otros
 * teléfonos llegan solas a «Mis boletos». La cuenta es opcional: comprar sigue sin registrarse.
 */
@Composable
fun PantallaCuenta(modelo: AppModelo, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val sesion by modelo.cuenta.collectAsStateWithLifecycle()
    DisposableEffect(Unit) { onDispose { modelo.reiniciarCuenta() } }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState())) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Volver" }) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, null, tint = p.texto)
                }
            }
            Column(
                Modifier.align(Alignment.CenterHorizontally).widthIn(max = 640.dp).fillMaxWidth()
                    .padding(horizontal = Medidas.margen).padding(bottom = Medidas.xxl),
            ) {
                val s = sesion
                if (s == null) SinSesion(modelo) else ConSesion(modelo, s, cerrar)
            }
        }
    }
}

@Composable
private fun SinSesion(modelo: AppModelo) {
    val p = LocalPaleta.current
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var modo by rememberSaveable { mutableStateOf(Modo.Entrar) }
    var correo by rememberSaveable { mutableStateOf("") }
    var contrasena by rememberSaveable { mutableStateOf("") }
    var nombre by rememberSaveable { mutableStateOf("") }
    var apellido by rememberSaveable { mutableStateOf("") }
    var intento by rememberSaveable { mutableStateOf(false) }
    val correoOk = Patterns.EMAIL_ADDRESS.matcher(correo.trim()).matches()
    val claveOk = contrasena.length in 8..128
    val nombreOk = nombre.isNotBlank()
    val enviando = estado is EstadoCuenta.Enviando
    val cambiar: (Modo) -> Unit = { modo = it; intento = false; modelo.reiniciarCuenta() }

    val enviar: () -> Unit = {
        intento = true
        when (modo) {
            Modo.Entrar -> if (correoOk && claveOk) modelo.entrar(correo, contrasena)
            Modo.Crear -> if (correoOk && claveOk && nombreOk) modelo.registrarCuenta(nombre, apellido, correo, contrasena)
            Modo.Olvide -> if (correoOk) modelo.olvideContrasena(correo)
        }
    }

    TituloGrande(
        when (modo) {
            Modo.Entrar -> "Tu cuenta"
            Modo.Crear -> "Crear cuenta"
            Modo.Olvide -> "Elegir contraseña"
        },
        subtitulo = when (modo) {
            Modo.Olvide -> "Te mandamos un enlace para elegir una contraseña nueva. Al abrirlo, tu correo queda confirmado y aparecen todas las compras hechas con él."
            else -> "Tus boletos en cualquier teléfono. Si cambias o pierdes el tuyo, entras con tu correo y ahí están."
        },
    )

    val accesos by modelo.accesos.collectAsStateWithLifecycle()
    val contexto = LocalContext.current
    LaunchedEffect(Unit) { modelo.cargarAccesos() }
    if ("google" in accesos && modo != Modo.Olvide) {
        BotonGoogle(habilitado = !enviando) { Acciones.abrirWeb(contexto, modelo.prepararAcceso("google")) }
        SeparadorCorreo()
    }

    if (modo == Modo.Crear) {
        Campo(nombre, { nombre = it }, "Nombre", error = intento && !nombreOk, ayuda = "Escribe tu nombre", capitalizar = true)
        Spacer(Modifier.height(Medidas.s))
        Campo(apellido, { apellido = it }, "Apellido (opcional)", capitalizar = true)
        Spacer(Modifier.height(Medidas.s))
    }
    Campo(
        correo, { correo = it; if (!enviando) modelo.reiniciarCuenta() }, "Correo",
        error = intento && !correoOk, ayuda = "Revisa tu correo", tipo = KeyboardType.Email,
        accion = if (modo == Modo.Olvide) ImeAction.Send else ImeAction.Next, alEnviar = enviar,
    )
    if (modo != Modo.Olvide) {
        Spacer(Modifier.height(Medidas.s))
        CampoClave(
            contrasena, { contrasena = it; if (!enviando) modelo.reiniciarCuenta() },
            if (modo == Modo.Crear) "Contraseña (mínimo 8)" else "Contraseña",
            error = intento && !claveOk, alEnviar = enviar,
        )
    }
    Spacer(Modifier.height(Medidas.m))
    BotonPrimario(
        when (modo) {
            Modo.Entrar -> "Entrar"
            Modo.Crear -> "Crear cuenta"
            Modo.Olvide -> "Enviar enlace"
        },
        onClick = enviar, cargando = enviando, modifier = Modifier.fillMaxWidth(),
    )

    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        when (val e = estado) {
            EstadoCuenta.CorreoEnviado -> {
                Spacer(Modifier.height(Medidas.l))
                Franja(Icons.Outlined.MarkEmailRead, "Revisa tu correo", texto = "Si hay una cuenta con ese correo, te llegó el enlace. Búscalo también en Spam y Promociones.")
            }
            is EstadoCuenta.Error -> {
                Spacer(Modifier.height(Medidas.l))
                Franja(Icons.Outlined.ErrorOutline, "No se pudo", texto = e.mensaje)
            }
            else -> Unit
        }
    }

    Spacer(Modifier.height(Medidas.l))
    when (modo) {
        Modo.Entrar -> {
            BotonTexto("Crear cuenta", onClick = { cambiar(Modo.Crear) }, color = p.acentoTexto)
            BotonTexto("Olvidé mi contraseña", onClick = { cambiar(Modo.Olvide) }, color = p.apagado)
        }
        else -> BotonTexto("Ya tengo cuenta", onClick = { cambiar(Modo.Entrar) }, color = p.acentoTexto)
    }

    Grupo(Modifier.padding(top = Medidas.xl), pie = "Comprar no necesita cuenta. Tus boletos guardados abren sin señal con o sin sesión.") {
        Fila("Tus compras te siguen", icono = Icons.Outlined.PhonelinkRing, subtitulo = "Las de este teléfono se guardan en tu cuenta al entrar")
    }
}

/** Botón de Google con su sello a color, como piden sus reglas de marca. */
@Composable
private fun BotonGoogle(habilitado: Boolean, onClick: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clip(CircleShape).background(p.superficie)
            .border(1.dp, p.linea, CircleShape)
            .clickable(enabled = habilitado, role = Role.Button, onClick = onClick)
            .padding(horizontal = Medidas.l, vertical = Medidas.m),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(painterResource(R.drawable.ic_google), null, Modifier.size(20.dp), tint = Color.Unspecified)
        Spacer(Modifier.width(Medidas.m))
        Text("Continuar con Google", style = MaterialTheme.typography.titleMedium, color = p.texto)
    }
}

@Composable
private fun SeparadorCorreo() {
    val p = LocalPaleta.current
    Row(Modifier.fillMaxWidth().padding(vertical = Medidas.l), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f).height(1.dp).background(p.linea))
        Text("o con tu correo", style = MaterialTheme.typography.bodyMedium, color = p.apagado, modifier = Modifier.padding(horizontal = Medidas.m))
        Box(Modifier.weight(1f).height(1.dp).background(p.linea))
    }
}

@Composable
private fun ConSesion(modelo: AppModelo, s: Sesion, cerrar: () -> Unit) {
    val p = LocalPaleta.current
    val sincronizando by modelo.sincronizando.collectAsStateWithLifecycle()
    val estado by modelo.estadoCuenta.collectAsStateWithLifecycle()
    var borrar by rememberSaveable { mutableStateOf(false) }

    TituloGrande(s.nombre.ifBlank { "Tu cuenta" }, subtitulo = s.correo)

    Grupo(pie = "Lo que compres con la app queda en tu cuenta. Entra con este correo en otro teléfono y tus boletos aparecen ahí.") {
        Fila(
            if (sincronizando) "Actualizando…" else "Traer mis compras", icono = Icons.Outlined.Sync,
            subtitulo = "De otros teléfonos y de la web", chevron = !sincronizando,
            onClick = if (sincronizando) null else ({ modelo.sincronizarCuenta() }),
        )
    }

    if (!s.verificada) {
        Grupo(
            Modifier.padding(top = Medidas.l), encabezado = "¿Compraste antes sin cuenta?",
            pie = "Te mandamos un enlace a ${s.correo}. Al abrirlo eliges contraseña, tu correo queda confirmado y aparecen las compras hechas con él.",
        ) {
            Fila(
                if (estado is EstadoCuenta.CorreoEnviado) "Enlace enviado. Revisa tu correo" else "Confirmar mi correo",
                icono = if (estado is EstadoCuenta.CorreoEnviado) Icons.Outlined.MarkEmailRead else Icons.Outlined.Verified,
                chevron = estado !is EstadoCuenta.CorreoEnviado,
                onClick = { modelo.olvideContrasena(s.correo) },
            )
        }
    }

    mx.experiencebt.boletos.ui.wallet.BoletosRecibidos(modelo)

    Grupo(Modifier.padding(top = Medidas.l)) {
        Fila("Cerrar sesión", icono = Icons.AutoMirrored.Outlined.Logout, subtitulo = "Tus boletos se quedan en este teléfono", onClick = {
            modelo.salirCuenta()
            modelo.avisar("Sesión cerrada")
        })
        Fila("Eliminar mi cuenta", icono = Icons.Outlined.DeleteOutline, divisor = true, onClick = { borrar = true })
    }

    if (borrar) {
        var clave by rememberSaveable { mutableStateOf("") }
        val enviando = estado is EstadoCuenta.Enviando
        AlertDialog(
            onDismissRequest = { if (!enviando) { borrar = false; modelo.reiniciarCuenta() } },
            title = { Text("¿Eliminar tu cuenta?") },
            text = {
                Column {
                    Text(
                        "Se borran tu cuenta y tus datos. Tus compras siguen siendo válidas y los boletos de este teléfono siguen abriendo.",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                    Spacer(Modifier.height(Medidas.m))
                    if (s.conClave) CampoClave(clave, { clave = it }, "Tu contraseña", error = false, alEnviar = {})
                    (estado as? EstadoCuenta.Error)?.let {
                        Spacer(Modifier.height(Medidas.s))
                        Text(it.mensaje, color = p.error, style = MaterialTheme.typography.bodySmall)
                    }
                }
            },
            confirmButton = {
                TextButton(enabled = (!s.conClave || clave.length >= 8) && !enviando, onClick = { modelo.borrarCuenta(clave.takeIf { s.conClave }) { borrar = false; cerrar() } }) {
                    Text(if (enviando) "Eliminando…" else "Eliminar", color = p.error)
                }
            },
            dismissButton = {
                TextButton(enabled = !enviando, onClick = { borrar = false; modelo.reiniciarCuenta() }) { Text("Cancelar", color = p.texto) }
            },
            containerColor = p.superficie,
        )
    }
}

@Composable
internal fun Campo(
    valor: String,
    cambiar: (String) -> Unit,
    etiqueta: String,
    error: Boolean = false,
    ayuda: String? = null,
    tipo: KeyboardType = KeyboardType.Text,
    accion: ImeAction = ImeAction.Next,
    capitalizar: Boolean = false,
    alEnviar: () -> Unit = {},
) {
    OutlinedTextField(
        value = valor, onValueChange = cambiar, label = { Text(etiqueta) }, singleLine = true,
        isError = error, supportingText = if (error && ayuda != null) ({ Text(ayuda) }) else null,
        keyboardOptions = KeyboardOptions(
            keyboardType = tipo, imeAction = accion,
            capitalization = if (capitalizar) KeyboardCapitalization.Words else KeyboardCapitalization.None,
            autoCorrectEnabled = false,
        ),
        keyboardActions = KeyboardActions(onSend = { alEnviar() }),
        colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun CampoClave(valor: String, cambiar: (String) -> Unit, etiqueta: String, error: Boolean, alEnviar: () -> Unit) {
    val p = LocalPaleta.current
    var ver by rememberSaveable { mutableStateOf(false) }
    OutlinedTextField(
        value = valor, onValueChange = cambiar, label = { Text(etiqueta) }, singleLine = true,
        isError = error, supportingText = if (error) ({ Text("Al menos 8 caracteres") }) else null,
        visualTransformation = if (ver) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Send, autoCorrectEnabled = false),
        keyboardActions = KeyboardActions(onSend = { alEnviar() }),
        trailingIcon = {
            IconButton(onClick = { ver = !ver }, modifier = Modifier.semantics { contentDescription = if (ver) "Ocultar contraseña" else "Mostrar contraseña" }) {
                Icon(if (ver) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, null, tint = p.apagado)
            }
        },
        colors = coloresCampo(), shape = RoundedCornerShape(Medidas.radioFila), modifier = Modifier.fillMaxWidth(),
    )
}
