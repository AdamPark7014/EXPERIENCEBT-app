package mx.experiencebt.mobile.ui.auth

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
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import mx.experiencebt.mobile.ui.components.EbtChip
import mx.experiencebt.mobile.ui.components.EbtMark
import mx.experiencebt.mobile.ui.components.EbtPrimaryButton
import mx.experiencebt.mobile.ui.components.EbtScreen
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone

/**
 * El unico login de la plataforma. Quien entra aqui puede ser el operador de
 * ExperienceBT, un organizador, un cajero o la persona de la puerta: la app
 * decide despues a donde va cada uno.
 */
@Composable
fun LoginScreen(onLoggedIn: () -> Unit, vm: LoginViewModel = viewModel()) {
    val s by vm.state.collectAsState()
    EbtScreen {
        Column(
            Modifier.fillMaxSize().systemBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(EbtDimens.Gutter),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Column(Modifier.widthIn(max = 420.dp).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                EbtMark(size = 56.dp)
                Spacer(Modifier.height(20.dp))
                Text("ExperienceBT", style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper)
                Text("Operación de eventos", style = MaterialTheme.typography.bodyMedium, color = EbtColors.Muted)
                Spacer(Modifier.height(32.dp))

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
                    password = true, keyboardType = KeyboardType.Password, imeAction = ImeAction.Done,
                    enabled = !s.isLoading, error = s.error,
                    onImeAction = { vm.submit(onLoggedIn) },
                )
                Spacer(Modifier.height(20.dp))
                EbtPrimaryButton("Entrar", onClick = { vm.submit(onLoggedIn) }, modifier = Modifier.fillMaxWidth(), loading = s.isLoading)
                Spacer(Modifier.height(24.dp))
                Text(
                    "Un solo acceso para plataforma, organizadores, taquilla y control de acceso.",
                    style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                )
            }
        }
    }
}
