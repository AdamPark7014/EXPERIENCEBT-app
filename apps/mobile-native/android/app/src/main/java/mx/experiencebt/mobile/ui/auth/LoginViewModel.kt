package mx.experiencebt.mobile.ui.auth

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import mx.experiencebt.mobile.core.net.codigoYMensaje
import mx.experiencebt.mobile.core.net.httpCode
import mx.experiencebt.mobile.core.net.toUserMessage
import mx.experiencebt.mobile.core.session.AuthRepository

data class LoginUiState(
    val email: String = "",
    val password: String = "",
    val recentEmails: List<String> = emptyList(),
    val isLoading: Boolean = false,
    val error: String? = null,
    /** La cuenta tiene verificación en dos pasos: falta su código. */
    val pideCodigo: Boolean = false,
    val codigo: String = "",
)

class LoginViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = AuthRepository.get(app)
    private val _state = MutableStateFlow(LoginUiState(recentEmails = repo.recentEmails(), email = repo.recentEmails().firstOrNull().orEmpty()))
    val state: StateFlow<LoginUiState> = _state

    fun onEmail(v: String) = _state.update { it.copy(email = v, error = null, pideCodigo = false, codigo = "") }
    fun onPassword(v: String) = _state.update { it.copy(password = v, error = null, pideCodigo = false, codigo = "") }
    fun onCodigo(v: String) = _state.update { it.copy(codigo = v.take(20), error = null) }
    fun pickRecent(email: String) = _state.update { it.copy(email = email, password = "", error = null, pideCodigo = false, codigo = "") }

    fun submit(onLoggedIn: () -> Unit) {
        val s = _state.value
        if (s.isLoading) return
        if (s.email.isBlank() || !s.email.contains('@')) return _state.update { it.copy(error = "Escribe un correo válido.") }
        if (s.password.length < 8) return _state.update { it.copy(error = "La contraseña tiene al menos 8 caracteres.") }
        if (s.pideCodigo && s.codigo.isBlank()) return _state.update { it.copy(error = "Escribe el código de tu app de verificación.") }
        _state.update { it.copy(isLoading = true, error = null) }
        viewModelScope.launch {
            try {
                repo.login(s.email, s.password, s.codigo.trim().takeIf { s.pideCodigo })
                _state.update { it.copy(isLoading = false, password = "", pideCodigo = false, codigo = "") }
                onLoggedIn()
            } catch (e: Exception) {
                val (motivo, texto) = if (e.httpCode() == 401) e.codigoYMensaje() else null to null
                if (motivo == "TWO_FACTOR_REQUIRED" || motivo == "TWO_FACTOR_INVALID") {
                    val error = if (motivo == "TWO_FACTOR_INVALID") texto ?: "Ese código no es válido." else null
                    _state.update { it.copy(isLoading = false, pideCodigo = true, codigo = "", error = error) }
                    return@launch
                }
                val msg = when (e.httpCode()) {
                    401 -> texto?.takeIf { motivo == "TWO_FACTOR_BROKEN" } ?: "Correo o contraseña incorrectos."
                    429 -> "Demasiados intentos. Espera un momento e inténtalo de nuevo."
                    else -> e.toUserMessage("No se pudo iniciar sesión.")
                }
                _state.update { it.copy(isLoading = false, error = msg) }
            }
        }
    }
}
