package mx.experiencebt.mobile.core.session

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.EquipoAcceso
import mx.experiencebt.mobile.EquipoPuente
import mx.experiencebt.mobile.core.api.AuthApi
import mx.experiencebt.mobile.core.api.SessionApi
import mx.experiencebt.mobile.core.model.AuthResponse
import mx.experiencebt.mobile.core.model.BootstrapResponse
import mx.experiencebt.mobile.core.model.LoginRequest
import mx.experiencebt.mobile.core.model.RefreshRequest
import mx.experiencebt.mobile.core.net.ApiClient

/**
 * Login, renovacion, bootstrap y logout. Unico dueno de `SessionStore`.
 *
 * Es un singleton por proceso (`AuthRepository.get(context)`): el interceptor
 * HTTP necesita el mismo objeto que usan las pantallas para que el token
 * renovado lo vean todos.
 */
class AuthRepository private constructor(context: Context) {

    private val store = SessionStore(context)
    private val authApi: AuthApi = ApiClient.publicService()
    private val sessionApi: SessionApi by lazy { ApiClient.service<SessionApi>() }
    private val refreshMutex = Mutex()
    private val fondo = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _bootstrap = MutableStateFlow(store.loadBootstrap())
    /** Ultimo bootstrap conocido (de disco o de red). Las pantallas lo observan. */
    val bootstrap: StateFlow<BootstrapResponse?> = _bootstrap.asStateFlow()

    init {
        ApiClient.tokenProvider = { store.token() }
        ApiClient.refreshHandler = { refresh() }
    }

    fun session(): Session? = store.load()
    fun isLoggedIn(): Boolean = store.load() != null
    fun recentEmails(): List<String> = store.recentEmails()

    suspend fun login(email: String, password: String, code: String? = null): BootstrapResponse = withContext(Dispatchers.IO) {
        val trimmed = email.trim().lowercase()
        val response = authApi.login(LoginRequest(trimmed, password, code))
        persist(response)
        store.rememberEmail(trimmed)
        loadBootstrap()
    }

    /** Pide el bootstrap fresco y lo guarda. Lanza si falla; la pantalla decide. */
    suspend fun loadBootstrap(): BootstrapResponse = withContext(Dispatchers.IO) {
        // Lo que ya se sabia de cada evento sigue a la vista mientras llega la cartelera.
        val previos = _bootstrap.value?.events.orEmpty().associateBy { it.id }
        val fresco = sessionApi.bootstrap()
        val boot = fresco.copy(events = fresco.events.map { it.completar(previos[it.id]) })
        guardar(boot)
        // Sin `sale` o sin marca, la lista viene de una API anterior.
        if (fresco.events.any { it.sale == null || it.organization.brand == null }) fondo.launch { completarEventos() }
        boot
    }

    /** Foto y venta de los eventos que la lista del equipo trajo sin ellas. Si falla no se nota: queda lo de antes. */
    private suspend fun completarEventos() {
        val publicos = runCatching { authApi.cartelera() }.getOrNull()?.associateBy { it.id } ?: return
        val actual = _bootstrap.value ?: return
        val completo = actual.copy(events = actual.events.map { it.actualizar(publicos[it.id]) })
        // Si mientras tanto se cerro la sesion, no se vuelve a guardar nada de ella.
        if (completo != actual && _bootstrap.compareAndSet(actual, completo)) store.saveBootstrap(completo)
    }

    private fun guardar(boot: BootstrapResponse) {
        store.saveBootstrap(boot)
        _bootstrap.value = boot
    }

    /** Refresco silencioso al volver a primer plano: nunca lanza. */
    suspend fun refreshBootstrapQuietly() {
        runCatching { loadBootstrap() }
    }

    /**
     * Renueva el access token con el refresh. Serializado: dos renovaciones
     * simultaneas con el mismo refresh token disparan la deteccion de reuso del
     * servidor, que revoca todas las sesiones del usuario.
     */
    suspend fun refresh(): String? = refreshMutex.withLock {
        val current = store.load() ?: return null
        // Si otro hilo ya renovo mientras esperabamos, no gastamos el refresh.
        if (!current.expiresWithin(30_000)) return current.accessToken
        // Dentro de la app de boletos el refresh es de ella: aqui solo se pide prestado.
        EquipoPuente.renovar?.let { pedir ->
            val acceso = runCatching { pedir() }.getOrNull() ?: return null
            prestar(acceso, current.email, current.role)
            return acceso.token
        }
        val refreshToken = current.refreshToken ?: return null
        val response = runCatching {
            withContext(Dispatchers.IO) { authApi.refresh(RefreshRequest(refreshToken)) }
        }.getOrNull() ?: return null
        persist(response)
        response.accessToken
    }

    /** Renueva por adelantado si quedan menos de 3 minutos. */
    suspend fun maybeRefresh() {
        val s = store.load() ?: return
        if (s.expiresWithin(3 * 60_000)) refresh()
    }

    suspend fun logout() {
        val hadSession = store.load() != null
        if (hadSession) runCatching { withContext(Dispatchers.IO) { sessionApi.logout() } }
        store.clear()
        Memoria.olvidar()
        _bootstrap.value = null
    }

    /** Entra con el permiso de la app de boletos, sin refresh propio. */
    fun prestar(acceso: EquipoAcceso, correo: String, rol: String) {
        val previa = store.load()
        store.save(
            Session(
                accessToken = acceso.token,
                refreshToken = null,
                expiresAtEpochMs = acceso.venceEn,
                userId = previa?.userId ?: correo,
                email = correo,
                role = rol,
                organizationId = previa?.organizationId,
            ),
        )
    }

    /** Limpieza local cuando la API ya dijo que la sesion no vale. */
    fun dropSession() {
        store.clear()
        Memoria.olvidar()
        _bootstrap.value = null
    }

    private fun persist(response: AuthResponse) {
        val ttlSeconds = response.expiresIn ?: DEFAULT_TTL_SECONDS
        store.save(
            Session(
                accessToken = response.accessToken,
                refreshToken = response.refreshToken ?: store.load()?.refreshToken,
                expiresAtEpochMs = System.currentTimeMillis() + ttlSeconds * 1000L,
                userId = response.user.id,
                email = response.user.email,
                role = response.user.role,
                organizationId = response.user.organizationId,
            ),
        )
    }

    companion object {
        /** Debe seguir a `ACCESS_TOKEN_TTL_SECONDS` de la API; se usa solo si el body no lo trae. */
        private const val DEFAULT_TTL_SECONDS = 15 * 60

        @Volatile private var instance: AuthRepository? = null

        fun get(context: Context): AuthRepository =
            instance ?: synchronized(this) {
                instance ?: AuthRepository(context.applicationContext).also { instance = it }
            }
    }
}
