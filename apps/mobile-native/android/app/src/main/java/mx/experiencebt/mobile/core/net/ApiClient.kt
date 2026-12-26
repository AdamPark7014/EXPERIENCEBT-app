package mx.experiencebt.mobile.core.net

import android.os.Build
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import mx.experiencebt.mobile.BuildConfig
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.converter.scalars.ScalarsConverterFactory
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * Un solo cliente HTTP para toda la app.
 *
 * El token se inyecta por lambda y no por valor: se evalua en cada peticion,
 * asi que el token renovado surte efecto sin reconstruir nada. El 401 se
 * intercepta en un unico sitio y se traduce en un intento de renovacion; solo si
 * la renovacion tambien falla se avisa a la interfaz de que la sesion murio.
 */
object ApiClient {

    /** Cabecera que le dice a la API que somos un cliente nativo (ver `native-client.ts`). */
    const val CLIENT_PLATFORM_HEADER = "X-Client-Platform"
    const val CLIENT_PLATFORM = "android"

    val moshi: Moshi = Moshi.Builder()
        .add(KotlinJsonAdapterFactory())
        .build()

    private val userAgent: String by lazy {
        val version = BuildConfig.VERSION_NAME.ifBlank { "0" }
        val release = Build.VERSION.RELEASE ?: "?"
        "ExperienceBT/$version (Android $release; $deviceModel) OkHttp"
    }

    private val deviceModel: String by lazy {
        listOf(Build.MANUFACTURER, Build.MODEL)
            .filter { !it.isNullOrBlank() }
            .joinToString(" ")
            .ifBlank { "Android" }
    }

    /** Proveedores que instala `AuthRepository` al arrancar. */
    @Volatile var tokenProvider: () -> String? = { null }
    /** Intenta renovar y devuelve el token nuevo, o null si no se pudo. */
    @Volatile var refreshHandler: suspend () -> String? = { null }

    private fun baseClient(): OkHttpClient.Builder = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .addInterceptor { chain ->
            val builder = chain.request().newBuilder()
                .header("User-Agent", userAgent)
                .header(CLIENT_PLATFORM_HEADER, CLIENT_PLATFORM)
                .header("X-Device-Model", deviceModel)
                .header("X-Correlation-Id", UUID.randomUUID().toString())
            // La IA que lee el arte tarda mas que cualquier otra llamada.
            val ruta = chain.request().url.encodedPath
            val conEspera = when {
                ruta.endsWith("arte/interpretar") -> chain.withReadTimeout(90, TimeUnit.SECONDS)
                // En la fila nadie espera 25 s: si la red no responde, la lectura pasa a la cola con su misma clave.
                ruta.endsWith("access/scan") -> chain.withConnectTimeout(5, TimeUnit.SECONDS).withReadTimeout(8, TimeUnit.SECONDS)
                else -> chain
            }
            conEspera.proceed(builder.build())
        }

    private val logging = HttpLoggingInterceptor().apply {
        level = if (BuildConfig.DEBUG) HttpLoggingInterceptor.Level.BASIC else HttpLoggingInterceptor.Level.NONE
    }

    /** Sin token: login y refresh. */
    private val publicHttp: OkHttpClient by lazy { baseClient().addInterceptor(logging).build() }

    /** Con token y renovacion transparente. */
    private val authedHttp: OkHttpClient by lazy {
        baseClient()
            .addInterceptor(AuthInterceptor())
            .addInterceptor(logging)
            .build()
    }

    private fun retrofit(client: OkHttpClient): Retrofit = Retrofit.Builder()
        .baseUrl(BuildConfig.API_BASE_URL.trimEnd('/') + "/")
        .client(client)
        // El orden importa: Scalars primero para poder pedir `String`/`ResponseBody`
        // crudos cuando la respuesta no tiene forma fija.
        .addConverterFactory(ScalarsConverterFactory.create())
        .addConverterFactory(MoshiConverterFactory.create(moshi))
        .build()

    val public: Retrofit by lazy { retrofit(publicHttp) }
    val authed: Retrofit by lazy { retrofit(authedHttp) }

    inline fun <reified T> service(): T = authed.create(T::class.java)
    inline fun <reified T> publicService(): T = public.create(T::class.java)

    /**
     * Pone el Bearer, y ante un 401 renueva UNA vez y reintenta. Si la renovacion
     * falla, deja pasar el 401 y avisa: la interfaz manda al login.
     *
     * El reintento se serializa con un candado para que diez peticiones
     * simultaneas con el token caducado no disparen diez renovaciones —
     * la API detecta reuso del refresh y mata TODAS las sesiones del usuario.
     */
    private class AuthInterceptor : Interceptor {
        private val lock = Any()

        override fun intercept(chain: Interceptor.Chain): okhttp3.Response {
            val token = tokenProvider()
            val request = chain.request().withBearer(token)
            val response = chain.proceed(request)
            if (response.code != 401 || token.isNullOrBlank()) return response

            response.close()
            val fresh = synchronized(lock) {
                val current = tokenProvider()
                // Otro hilo ya renovo mientras esperabamos el candado.
                if (current != null && current != token) current
                else kotlinx.coroutines.runBlocking { refreshHandler() }
            }
            if (fresh.isNullOrBlank()) {
                SessionEvents.notifyExpired()
                return chain.proceed(request)
            }
            return chain.proceed(chain.request().withBearer(fresh))
        }

        private fun Request.withBearer(token: String?): Request =
            if (token.isNullOrBlank()) this else newBuilder().header("Authorization", "Bearer $token").build()
    }
}
