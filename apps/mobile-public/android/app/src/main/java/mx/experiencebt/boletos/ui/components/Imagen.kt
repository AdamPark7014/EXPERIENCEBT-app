package mx.experiencebt.boletos.ui.components

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import mx.experiencebt.boletos.data.Api
import mx.experiencebt.boletos.data.cliente.Encuadre
import okhttp3.Cache
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Imágenes del cliente (portada, fotos de la ficha, cartel del evento) sin librería extra: OkHttp con caché en disco
 * (los assets del tenant son `immutable`) y una caché en memoria. `res:nombre` pinta un drawable empaquetado (copia
 * de la Feria). Mientras carga o si falla: [respaldo] (por omisión, la superficie elevada lisa).
 */
@Composable
fun ImagenCliente(
    url: String?,
    descripcion: String?,
    modifier: Modifier = Modifier,
    escala: ContentScale = ContentScale.Crop,
    respaldo: @Composable () -> Unit = { Box(modifier.background(mx.experiencebt.boletos.ui.theme.LocalPaleta.current.superficie2)) },
) {
    val ctx = LocalContext.current
    if (url.isNullOrBlank()) {
        respaldo()
        return
    }
    val e = remember(url) { Encuadre.leer(url) }
    // Un cartel trae letras: completo y con su color a los lados. Una foto se recorta alrededor de su punto.
    val completo = e.cartel && escala == ContentScale.Crop
    val ajuste = if (completo) ContentScale.Fit else escala
    // Compose pasa el tamaño ya escalado de la imagen y el de la caja: ahí se sabe cuánto cortar de cada lado.
    val alineacion = remember(e) { Alignment { t, caja, _ -> IntOffset(-Encuadre.corte(e.x, t.width, caja.width), -Encuadre.corte(e.y, t.height, caja.height)) } }
    val marco = if (completo) {
        modifier.background(e.color?.let { Color(0xFF000000 or it.toLong()) } ?: mx.experiencebt.boletos.ui.theme.LocalPaleta.current.superficie2)
    } else {
        modifier
    }
    if (e.src.startsWith("res:")) {
        val id = remember(url) { Imagenes.recurso(ctx, e.src.removePrefix("res:")) }
        if (id != 0) Image(painterResource(id), descripcion, contentScale = ajuste, alignment = alineacion, modifier = marco) else respaldo()
        return
    }
    var bitmap by remember(url) { mutableStateOf(Imagenes.enMemoria(url)) }
    var fallo by remember(url) { mutableStateOf(false) }
    LaunchedEffect(url) {
        if (bitmap == null) {
            bitmap = Imagenes.cargar(ctx, url)
            fallo = bitmap == null
        }
    }
    val b = bitmap
    when {
        b != null -> Image(b, descripcion, contentScale = ajuste, alignment = alineacion, modifier = marco)
        fallo -> respaldo()
        else -> Box(
            modifier.background(Color.Gray.copy(alpha = 0.12f)).semantics { if (descripcion != null) contentDescription = descripcion },
        )
    }
}

object Imagenes {
    private const val LADO_MAX = 1600
    private val memoria = object : LruCache<String, ImageBitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: ImageBitmap): Int = value.width * value.height * 4
    }

    @Volatile private var cliente: OkHttpClient? = null

    private fun cliente(ctx: Context): OkHttpClient = cliente ?: synchronized(this) {
        cliente ?: Api.client.newBuilder()
            .cache(Cache(File(ctx.cacheDir, "imagenes"), 60L * 1024 * 1024))
            .build().also { cliente = it }
    }

    /** La llave es la imagen sin su encuadre: la misma foto con otro punto no se baja dos veces. */
    fun enMemoria(url: String): ImageBitmap? = memoria.get(url.substringBefore('#'))

    @SuppressLint("DiscouragedApi")
    fun recurso(ctx: Context, nombre: String): Int = ctx.resources.getIdentifier(nombre, "drawable", ctx.packageName)

    /** La imagen como `data:` JPEG de 1280 px a lo más, para la escena 3D (que no tiene red). */
    suspend fun comoDatos(ctx: Context, url: String): String? {
        val mapa = withContext(Dispatchers.IO) {
            if (url.startsWith("res:")) {
                recurso(ctx, url.substringBefore('#').removePrefix("res:")).takeIf { it != 0 }?.let { BitmapFactory.decodeResource(ctx.resources, it) }
            } else {
                (enMemoria(url) ?: cargar(ctx, url))?.asAndroidBitmap()
            }
        } ?: return null
        return withContext(Dispatchers.Default) {
            val k = minOf(1f, 1280f / maxOf(mapa.width, mapa.height))
            val chico = if (k < 1f) Bitmap.createScaledBitmap(mapa, (mapa.width * k).toInt(), (mapa.height * k).toInt(), true) else mapa
            val salida = ByteArrayOutputStream()
            chico.compress(Bitmap.CompressFormat.JPEG, 84, salida)
            "data:image/jpeg;base64," + Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
        }
    }

    /** Baja y decodifica a lo más [LADO_MAX] px de lado; null si no hay red o no es imagen. */
    suspend fun cargar(ctx: Context, url: String): ImageBitmap? = withContext(Dispatchers.IO) {
        if (!url.startsWith("https://")) return@withContext null
        runCatching {
            cliente(ctx).newCall(Request.Builder().url(url.substringBefore('#')).header("Accept", "image/*").build()).execute().use { r ->
                if (!r.isSuccessful) return@use null
                val bytes = r.body?.bytes() ?: return@use null
                val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, limites)
                var muestra = 1
                while (maxOf(limites.outWidth, limites.outHeight) / muestra > LADO_MAX) muestra *= 2
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = muestra })
                    ?.asImageBitmap()
            }
        }.getOrNull()?.also { memoria.put(url.substringBefore('#'), it) }
    }
}

/** Superficie de marca de una orden (cabecera del pase sin foto): la de su cliente o la de la app. */
@Composable
fun colorProfundo(o: mx.experiencebt.boletos.data.OrdenGuardada): Color {
    val m = o.marca
    return if (m != null) {
        val hex = mx.experiencebt.boletos.ui.theme.TemaCliente.profundo(m.primario).removePrefix("#")
        Color(0xFF000000 or hex.toLong(16))
    } else {
        mx.experiencebt.boletos.ui.theme.LocalPaleta.current.profundo
    }
}
