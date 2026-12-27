package mx.experiencebt.boletos.ui.components

import kotlinx.coroutines.Deferred
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.CoroutineScope
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.mutableIntStateOf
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
 * de la Feria). Sin imagen o si falla: [respaldo] (por omisión, la superficie elevada lisa). Mientras llega se ve
 * [previa], otra foto del mismo evento que ya se haya pintado (la de su tarjeta).
 */
@Composable
fun ImagenCliente(
    url: String?,
    descripcion: String?,
    modifier: Modifier = Modifier,
    escala: ContentScale = ContentScale.Crop,
    previa: String? = null,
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
    // Se decodifica del tamaño de la caja; mientras, sirve la misma foto de otro tamaño si ya está en memoria.
    var lado by remember { mutableIntStateOf(0) }
    var bitmap by remember(e.src) { mutableStateOf(Imagenes.enMemoria(e.src)) }
    var fallo by remember(e.src) { mutableStateOf(false) }
    LaunchedEffect(e.src, lado) {
        if (lado == 0) return@LaunchedEffect
        val justa = Imagenes.cargar(ctx, e.src, lado)
        if (justa != null) bitmap = justa
        fallo = bitmap == null
    }
    // La de la tarjeta solo hace falta si la buena no está ya en memoria.
    val encuadrePrevio = remember(previa) { previa?.takeIf { it.isNotBlank() }?.let { Encuadre.leer(it) } }
    val anterior = remember(encuadrePrevio, bitmap == null) { if (bitmap == null) encuadrePrevio?.let { Imagenes.enMemoria(it.src) } else null }
    val medida = marco.onSizeChanged { lado = Imagenes.cubeta(maxOf(it.width, it.height)) }
    val b = bitmap
    when {
        b != null -> Image(b, descripcion, contentScale = ajuste, alignment = alineacion, modifier = medida)
        anterior != null && encuadrePrevio != null -> Image(
            anterior, descripcion, contentScale = ajuste, modifier = medida,
            alignment = Alignment { t, caja, _ ->
                IntOffset(-Encuadre.corte(encuadrePrevio.x, t.width, caja.width), -Encuadre.corte(encuadrePrevio.y, t.height, caja.height))
            },
        )
        fallo -> respaldo()
        else -> Box(
            medida.background(Color.Gray.copy(alpha = 0.12f)).semantics { if (descripcion != null) contentDescription = descripcion },
        )
    }
}

object Imagenes {
    /** Lados a los que se guarda una imagen, en píxeles: pocas medidas para que dos cajas parecidas compartan la misma. */
    private val LADOS = intArrayOf(160, 320, 640, 1080, 1600)
    private val memoria = object : LruCache<String, ImageBitmap>((Runtime.getRuntime().maxMemory() / 6).coerceIn(24L * 1024 * 1024, 96L * 1024 * 1024).toInt()) {
        override fun sizeOf(key: String, value: ImageBitmap): Int = value.width * value.height * 4
    }
    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** Lo que ya se está bajando o decodificando: quien pide lo mismo espera ese resultado. */
    private val bajando = HashMap<String, Deferred<ByteArray?>>()
    private val abriendo = HashMap<String, Deferred<ImageBitmap?>>()

    @Volatile private var cliente: OkHttpClient? = null

    private fun cliente(ctx: Context): OkHttpClient = cliente ?: synchronized(this) {
        cliente ?: Api.client.newBuilder()
            .cache(Cache(File(ctx.cacheDir, "imagenes"), 60L * 1024 * 1024))
            .build().also { cliente = it }
    }

    fun cubeta(px: Int): Int = LADOS.firstOrNull { it >= px } ?: LADOS.last()

    private fun llave(src: String, lado: Int) = "$lado $src"

    /** La imagen ya decodificada, de [lado] o más; si no hay, la más grande que se tenga. */
    fun enMemoria(src: String, lado: Int = LADOS.last()): ImageBitmap? =
        LADOS.filter { it >= lado }.firstNotNullOfOrNull { memoria.get(llave(src, it)) } ?: LADOS.reversed().firstNotNullOfOrNull { memoria.get(llave(src, it)) }

    @SuppressLint("DiscouragedApi")
    fun recurso(ctx: Context, nombre: String): Int = ctx.resources.getIdentifier(nombre, "drawable", ctx.packageName)

    /** La imagen como `data:` JPEG de 1280 px a lo más, para la escena 3D (que no tiene red). */
    suspend fun comoDatos(ctx: Context, url: String): String? {
        val src = url.substringBefore('#')
        val mapa = withContext(Dispatchers.IO) {
            if (src.startsWith("res:")) {
                recurso(ctx, src.removePrefix("res:")).takeIf { it != 0 }?.let { BitmapFactory.decodeResource(ctx.resources, it) }
            } else {
                cargar(ctx, src, LADOS.last())?.asAndroidBitmap()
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

    /** La imagen decodificada para una caja de [lado] px; null si no hay red o no es imagen. */
    suspend fun cargar(ctx: Context, src: String, lado: Int): ImageBitmap? {
        if (!src.startsWith("https://")) return null
        val llave = llave(src, lado)
        LADOS.filter { it >= lado }.firstNotNullOfOrNull { memoria.get(llave(src, it)) }?.let { return it }
        return unir(abriendo, llave) {
            bajar(ctx.applicationContext, src)?.let { bytes -> withContext(Dispatchers.Default) { abrir(bytes, lado) } }?.also { memoria.put(llave, it) }
        }
    }

    private suspend fun bajar(ctx: Context, src: String): ByteArray? = unir(bajando, src) {
        cliente(ctx).newCall(Request.Builder().url(src).header("Accept", "image/*").build()).execute().use { r -> if (r.isSuccessful) r.body?.bytes() else null }
    }

    /** Un solo trabajo por [llave]. Sigue aunque la fila que lo pidió ya no esté a la vista: lo bajado queda en caché. */
    private suspend fun <T> unir(curso: HashMap<String, Deferred<T?>>, llave: String, trabajo: suspend () -> T?): T? = synchronized(curso) {
        curso.getOrPut(llave) {
            alcance.async(start = CoroutineStart.LAZY) {
                try {
                    runCatching { trabajo() }.getOrNull()
                } finally {
                    synchronized(curso) { curso.remove(llave) }
                }
            }
        }
    }.await()

    private fun abrir(bytes: ByteArray, lado: Int): ImageBitmap? {
        val limites = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, limites)
        val opciones = BitmapFactory.Options().apply { inSampleSize = muestraDe(limites.outWidth, limites.outHeight, lado) }
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opciones)?.asImageBitmap()
    }
}

/** Cuánto reducir: a la mitad cuantas veces se pueda sin que el lado corto quede menor que [lado] (llena la caja sin verse borrosa). */
internal fun muestraDe(ancho: Int, alto: Int, lado: Int, maximo: Int = 1600): Int {
    var m = 1
    while (minOf(ancho, alto) / (m * 2) >= lado || maxOf(ancho, alto) / m > maximo) m *= 2
    return m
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
