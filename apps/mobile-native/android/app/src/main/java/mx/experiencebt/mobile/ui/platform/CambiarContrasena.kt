package mx.experiencebt.mobile.ui.platform

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.api.SessionApi
import mx.experiencebt.mobile.core.net.ApiClient
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens

/** El boton y su hoja. Espejo de `CambiarContrasena.swift`. */
@Composable
internal fun CambiarContrasena(modifier: Modifier = Modifier) {
    var abierta by remember { mutableStateOf(false) }
    var hecho by remember { mutableStateOf(false) }
    Column(modifier) {
        EbtSecondaryButton("Cambiar contraseña", { abierta = true; hecho = false }, Modifier.fillMaxWidth())
        if (hecho) Text("Contraseña cambiada. Se cerraron tus otras sesiones.", style = MaterialTheme.typography.bodySmall, color = EbtColors.Success)
    }
    if (abierta) HojaContrasena(onCerrar = { abierta = false }) { abierta = false; hecho = true }
}

@Composable
private fun HojaContrasena(onCerrar: () -> Unit, onHecho: () -> Unit) {
    val alcance = rememberCoroutineScope()
    // A proposito sin `rememberSaveable`: una contrasena no se guarda en el estado de la pantalla.
    var actual by remember { mutableStateOf("") }
    var nueva by remember { mutableStateOf("") }
    var otra by remember { mutableStateOf("") }
    var trabajando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    EbtHoja(
        titulo = "Cambiar contraseña", accion = "Cambiar contraseña", cargando = trabajando, onCerrar = onCerrar,
        activa = actual.isNotEmpty() && nueva.length >= 8 && nueva == otra,
        onAccion = {
            trabajando = true
            error = null
            alcance.launch {
                val r = attempt { withContext(Dispatchers.IO) { ApiClient.service<SessionApi>().cambiarContrasena(mapOf("current" to actual, "password" to nueva)).close() } }
                trabajando = false
                if (r.isSuccess) onHecho() else error = r.exceptionOrNull()?.toUserMessage()
            }
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(EbtDimens.Gap)) {
            Text("Aquí sigues dentro; en los demás equipos se cierra tu sesión.", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted)
            EbtTextField(actual, { actual = it.take(128) }, "Contraseña actual", password = true, enabled = !trabajando, keyboardType = KeyboardType.Password)
            EbtTextField(
                nueva, { nueva = it.take(128) }, "Contraseña nueva", password = true, enabled = !trabajando, keyboardType = KeyboardType.Password,
                hint = "Al menos 8 caracteres.",
            )
            EbtTextField(
                otra, { otra = it.take(128) }, "Repite la nueva", password = true, enabled = !trabajando, keyboardType = KeyboardType.Password, imeAction = ImeAction.Done,
                error = if (otra.isNotEmpty() && otra.length >= nueva.length && otra != nueva) "No es igual a la nueva" else null,
            )
            error?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = EbtColors.Danger) }
        }
    }
}
