package mx.experiencebt.mobile.core.api

import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.converter.scalars.ScalarsConverterFactory
import java.io.File

/**
 * Retrofit arma cada llamada hasta que se usa: una mal declarada compila y truena al tocar el boton.
 * Aqui se arman todas de una vez. Un `Map<String, Any?>` sin `@JvmSuppressWildcards` dejo sin salir
 * del telefono las ventas guardadas, los reembolsos y los roles.
 */
class LlamadasApiTest {
    @Test
    fun todasLasLlamadasSePuedenArmar() {
        val retrofit = Retrofit.Builder().baseUrl("http://localhost/")
            .addConverterFactory(ScalarsConverterFactory.create())
            .addConverterFactory(MoshiConverterFactory.create(Moshi.Builder().add(KotlinJsonAdapterFactory()).build()))
            .validateEagerly(true)
            .build()
        val interfaces = File("src/main/java/mx/experiencebt/mobile/core/api").listFiles().orEmpty()
            .flatMap { Regex("""^interface (\w+Api)\b""", RegexOption.MULTILINE).findAll(it.readText()).map { m -> m.groupValues[1] } }
        assertTrue("No se encontraron las interfaces de la API", interfaces.size >= 8)
        val fallas = interfaces.mapNotNull { nombre ->
            runCatching { retrofit.create(Class.forName("mx.experiencebt.mobile.core.api.$nombre")) }.exceptionOrNull()?.let { "$nombre: ${it.message}" }
        }
        assertTrue(fallas.joinToString("\n"), fallas.isEmpty())
    }
}
