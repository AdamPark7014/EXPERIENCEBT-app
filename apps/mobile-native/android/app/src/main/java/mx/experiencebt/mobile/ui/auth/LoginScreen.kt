package mx.experiencebt.mobile.ui.auth

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import mx.experiencebt.mobile.R
import mx.experiencebt.mobile.ui.components.EbtBarraDeEstadoClara
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.LocalAncho
import mx.experiencebt.mobile.ui.components.EbtMark
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone

private val VeloAcceso = Brush.verticalGradient(0f to Color.Black.copy(alpha = 0.25f), 0.35f to Color.Black.copy(alpha = 0.55f), 1f to Color.Black.copy(alpha = 0.9f))

/**
 * El unico login de la plataforma. Quien entra aqui puede ser el operador de
 * ExperienceBT, un organizador, un cajero o la persona de la puerta: la app
 * decide despues a donde va cada uno.
 */
@Composable
fun LoginScreen(onLoggedIn: () -> Unit, vm: LoginViewModel = viewModel()) {
    val s by vm.state.collectAsState()
    // En telefono el formulario es una hoja pegada abajo; en tableta, una tarjeta al centro.
    val grande = LocalAncho.current.grande
    val hoja = if (grande) RoundedCornerShape(26.dp) else RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)
    EbtBarraDeEstadoClara()
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        Image(painterResource(R.drawable.acceso_fondo), contentDescription = null, contentScale = ContentScale.Crop, alignment = Alignment.TopCenter, modifier = Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(VeloAcceso))
        Column(
            Modifier.fillMaxSize().statusBarsPadding().imePadding().verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = if (grande) Arrangement.Center else Arrangement.Bottom,
        ) {
            Column(Modifier.widthIn(max = 460.dp).fillMaxWidth().padding(horizontal = 20.dp).padding(top = 32.dp, bottom = 22.dp)) {
                EbtMark(size = 52.dp)
                Text("Tus eventos,\nen tu mano", style = MaterialTheme.typography.displaySmall.copy(fontWeight = FontWeight.Bold), color = Color.White, modifier = Modifier.padding(top = 16.dp))
                Text("Ventas, taquilla y puerta con un solo acceso.", style = MaterialTheme.typography.bodyMedium, color = Color.White, modifier = Modifier.padding(top = 6.dp))
            }
            Column(
                (if (grande) Modifier.widthIn(max = 460.dp) else Modifier).fillMaxWidth().clip(hoja).background(EbtColors.Ink)
                    .then(if (grande) Modifier else Modifier.navigationBarsPadding()).padding(horizontal = 20.dp, vertical = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {

                // En una tablet compartida se turnan varias personas: un toque
                // rellena el correo y solo queda escribir la contrasena.
                if (s.recentEmails.size > 1) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        s.recentEmails.take(3).forEach { email ->
                            EbtChip(
                                email.substringBefore('@'),
                                tone = if (email == s.email) EbtTone.Brand else EbtTone.Neutral,
                                modifier = Modifier.clickable(enabled = !s.isLoading) { vm.pickRecent(email) },
                            )
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                }

                EbtTextField(
                    value = s.email, onValueChange = vm::onEmail, label = "Correo",
                    keyboardType = KeyboardType.Email, imeAction = ImeAction.Next, enabled = !s.isLoading,
                )
                Spacer(Modifier.height(EbtDimens.Gap))
                EbtTextField(
                    value = s.password, onValueChange = vm::onPassword, label = "Contraseña",
                    password = true, keyboardType = KeyboardType.Password, imeAction = if (s.pideCodigo) ImeAction.Next else ImeAction.Done,
                    enabled = !s.isLoading, error = s.error.takeIf { !s.pideCodigo },
                    onImeAction = if (s.pideCodigo) null else ({ vm.submit(onLoggedIn) }),
                )
                if (s.pideCodigo) {
                    val foco = remember { FocusRequester() }
                    LaunchedEffect(Unit) { foco.requestFocus() }
                    Spacer(Modifier.height(EbtDimens.Gap))
                    EbtTextField(
                        value = s.codigo, onValueChange = vm::onCodigo, label = "Código de verificación",
                        modifier = Modifier.fillMaxWidth().focusRequester(foco), esCodigo = true, imeAction = ImeAction.Done,
                        enabled = !s.isLoading, error = s.error, hint = "El de tu app de autenticación o uno de respaldo",
                        onImeAction = { vm.submit(onLoggedIn) },
                    )
                }
                Spacer(Modifier.height(20.dp))
                EbtPrimaryButton("Entrar", onClick = { vm.submit(onLoggedIn) }, modifier = Modifier.fillMaxWidth(), loading = s.isLoading)
            }
        }
    }
}
