package mx.experiencebt.mobile.ui.platform

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color as ColorAndroid
import android.graphics.ImageDecoder
import android.graphics.Paint
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.net.toUserMessage
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

internal const val MAX_ARTE = 4
/** El cuerpo de la peticion no puede pasar de 1 MB: entre todas las imagenes no pasan de aqui. */
private const val PRESUPUESTO_IA = 880_000
private const val MAX_GUARDADO = 940_000

enum class TipoArte(val clave: String, val etiqueta: String) {
    Cartel("cartel", "Cartel"), Foto("foto", "Foto"), Logo("logo", "Logotipo");

    companion object {
        fun de(clave: String?): TipoArte? = entries.firstOrNull { it.clave == clave }
    }
}

/** Una imagen adjunta, ya reducida. `dataUrl`: como se guarda (JPG de hasta 1920 px). `logoUrl`: PNG que respeta la transparencia. */
data class Arte(
    val id: String,
    val nombre: String,
    val dataUrl: String,
    val logoUrl: String,
    val vista: ImageBitmap,
    val paleta: List<String>,
    val tipo: TipoArte,
)

data class BoletoLeido(val nombre: String, val precio: String)

/** Lo que la IA leyo del arte (`POST ai-studio/arte/interpretar`). */
class LecturaArte(raiz: JSONObject) {
    val conIa = raiz.optString("mode") == "ai"
    val aviso: String? = raiz.texto("aviso")
    private val lectura = raiz.optJSONObject("lectura")
    private val evento = lectura?.optJSONObject("evento") ?: JSONObject()
    private val contacto = lectura?.optJSONObject("contacto") ?: JSONObject()
    private val marca = raiz.optJSONObject("marca")
    private val sugerencia = marca?.optJSONObject("suggestion")

    val archivos: List<TipoArte?> = lectura?.optJSONArray("archivos").textos().map(TipoArte::de)
    val avisos: List<String> = lectura?.optJSONArray("avisos").textos()

    val titulo = evento.texto("title")
    val descripcion = evento.texto("description")
    val categoria = evento.texto("category")
    val fecha = evento.texto("date")
    val funciones: List<String> = evento.optJSONArray("showtimes").textos()
    val duracion: Int? = evento.optInt("durationMinutes").takeIf { it > 0 }
    val recinto = evento.texto("venueName")
    val direccion = evento.texto("address")
    val ciudad = evento.texto("city")
    val estado = evento.texto("state")
    val boletos: List<BoletoLeido> = evento.optJSONArray("tickets").objetos().mapNotNull { t ->
        BoletoLeido(t.texto("name") ?: return@mapNotNull null, numero(t.optDouble("price")))
    }

    val organizador = contacto.texto("organizador")
    val correo = contacto.texto("correo")
    val sitio = contacto.texto("sitio")

    /** Fondo, texto y acento; null si no hubo marca que leer. */
    val colores: List<String>? = sugerencia?.let { s ->
        listOf("primaryColor", "secondaryColor", "accentColor").mapNotNull(s::texto).takeIf { it.size == 3 }
    }
    val nombreMarca = sugerencia?.texto("displayName")
    val wordmark = sugerencia?.texto("wordmark")
    val frase = sugerencia?.texto("description")
    val logotipo: JSONObject? = marca?.optJSONObject("logotipo")
}

internal fun JSONArray?.textos(): List<String> =
    if (this == null) emptyList() else (0 until length()).map { if (isNull(it)) "" else optString(it) }

/** «150» en vez de «150.0»; vacio si no es un numero. */
internal fun numero(n: Double): String = when {
    n.isNaN() -> ""
    n % 1.0 == 0.0 -> n.toLong().toString()
    else -> n.toString()
}

/**
 * Arte adjunto de un alta. Al agregar archivos la IA los lee sola y avisa con `alLeer`; quitar uno o cambiar su tipo no
 * vuelve a gastar IA. La misma conducta que `use-arte-ia.ts` del panel.
 */
class ArteIa(
    private val context: Context,
    private val scope: CoroutineScope,
    private val repo: PlatformRepository,
    private val nombre: () -> String,
    private val alLeer: (LecturaArte) -> Unit,
) {
    val artes = mutableStateListOf<Arte>()
    var abriendo by mutableStateOf(false)
        private set
    var leyendo by mutableStateOf(false)
        private set
    var lectura by mutableStateOf<LecturaArte?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    private var trabajo: Job? = null

    val ocupado get() = abriendo || leyendo
    val lleno get() = artes.size >= MAX_ARTE
    val logo get() = artes.firstOrNull { it.tipo == TipoArte.Logo }
    val portada get() = artes.firstOrNull { it.tipo == TipoArte.Cartel } ?: artes.firstOrNull { it.tipo == TipoArte.Foto }

    fun agregar(uris: List<Uri>) {
        if (uris.isEmpty() || abriendo) return
        abriendo = true
        error = null
        scope.launch {
            val fallas = mutableListOf<String>()
            val caben = MAX_ARTE - artes.size
            val (nuevos, sobran) = withContext(Dispatchers.Default) { abrir(uris, caben, fallas) }
            abriendo = false
            artes += nuevos.take(MAX_ARTE - artes.size)
            if (sobran) fallas += "Caben $MAX_ARTE imágenes; las demás no se adjuntaron."
            if (fallas.isNotEmpty()) error = fallas.joinToString(" ")
            if (nuevos.isNotEmpty()) leer(conservar = error)
        }
    }

    fun leer(conservar: String? = null) {
        val lista = artes.toList()
        if (lista.isEmpty()) return
        // Un archivo nuevo a media lectura cancela la anterior: solo cuenta la ultima.
        trabajo?.cancel()
        leyendo = true
        error = conservar
        trabajo = scope.launch {
            val r = attempt {
                val cuerpo = withContext(Dispatchers.Default) {
                    JSONObject().put("images", JSONArray(reducir(lista)))
                        .put("palette", JSONArray(lista.flatMap { it.paleta }.distinct().take(12)))
                        .apply { nombre().trim().take(120).ifEmpty { null }?.let { put("nameHint", it) } }
                }
                LecturaArte(repo.interpretarArte(cuerpo))
            }
            r.onSuccess { l ->
                lista.forEachIndexed { i, a -> l.archivos.getOrNull(i)?.let { cambiarTipo(a.id, it) } }
                lectura = l
                alLeer(l)
            }.onFailure { error = listOfNotNull(conservar, it.toUserMessage("No se pudo leer el arte.")).joinToString(" ") }
            leyendo = false
        }
    }

    fun quitar(id: String) {
        artes.removeAll { it.id == id }
        error = null
        if (artes.isEmpty()) {
            trabajo?.cancel()
            leyendo = false
            lectura = null
        }
    }

    fun cambiarTipo(id: String, tipo: TipoArte) {
        val i = artes.indexOfFirst { it.id == id }
        if (i >= 0) artes[i] = artes[i].copy(tipo = tipo)
    }

    /** El arte que ya se adjunto al dar de alta al cliente. */
    fun retomar(lista: List<Arte>, previa: LecturaArte?) {
        artes.clear()
        artes += lista
        lectura = previa
        if (previa != null) alLeer(previa) else leer()
    }

    private fun abrir(uris: List<Uri>, caben: Int, fallas: MutableList<String>): Pair<List<Arte>, Boolean> {
        val nuevos = mutableListOf<Arte>()
        var sobran = false
        for (uri in uris) {
            val libres = caben - nuevos.size
            if (libres <= 0) { sobran = true; break }
            val nombre = nombreDe(uri)
            try {
                if (context.contentResolver.getType(uri) == "application/pdf" || nombre.endsWith(".pdf", ignoreCase = true)) {
                    val (paginas, total) = paginasDePdf(uri, libres)
                    if (total > paginas.size) sobran = true
                    paginas.forEachIndexed { i, b -> nuevos += preparar(b, if (total > 1) "$nombre, pág. ${i + 1}" else nombre) }
                } else {
                    nuevos += preparar(abrirImagen(uri), nombre)
                }
            } catch (e: Exception) {
                fallas += "No se pudo abrir $nombre. Prueba con PNG, JPG o PDF."
            } catch (e: OutOfMemoryError) {
                fallas += "$nombre es demasiado grande para este teléfono."
            }
        }
        return nuevos to sobran
    }

    private fun nombreDe(uri: Uri): String = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        }
    }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Imagen"

    private fun abrirImagen(uri: Uri): Bitmap {
        if (Build.VERSION.SDK_INT >= 28) {
            // Gira sola las fotos de camara (EXIF).
            return ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { d, info, _ ->
                d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                val k = 1920f / max(info.size.width, info.size.height)
                if (k < 1f) d.setTargetSize(max(1, (info.size.width * k).roundToInt()), max(1, (info.size.height * k).roundToInt()))
            }
        }
        val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, medidas) }
        val op = BitmapFactory.Options().apply {
            inSampleSize = 1
            while (max(medidas.outWidth, medidas.outHeight) / (inSampleSize * 2) >= 1920) inSampleSize *= 2
        }
        return context.contentResolver.openInputStream(uri).use { BitmapFactory.decodeStream(it, null, op) } ?: error("imagen ilegible")
    }

    /** Las primeras `caben` paginas y cuantas trae. Se copia a cache porque el lector necesita un archivo de verdad. */
    private fun paginasDePdf(uri: Uri, caben: Int): Pair<List<Bitmap>, Int> {
        val copia = File.createTempFile("arte", ".pdf", context.cacheDir)
        try {
            (context.contentResolver.openInputStream(uri) ?: error("sin archivo")).use { de -> copia.outputStream().use { de.copyTo(it) } }
            ParcelFileDescriptor.open(copia, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                PdfRenderer(fd).use { pdf ->
                    val paginas = (0 until minOf(caben, pdf.pageCount)).map { i ->
                        pdf.openPage(i).use { p ->
                            val k = 1920f / max(p.width, p.height)
                            val b = Bitmap.createBitmap(max(1, (p.width * k).roundToInt()), max(1, (p.height * k).roundToInt()), Bitmap.Config.ARGB_8888)
                            b.eraseColor(ColorAndroid.WHITE)
                            p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            b
                        }
                    }
                    return paginas to pdf.pageCount
                }
            }
        } finally {
            copia.delete()
        }
    }

    private fun preparar(b: Bitmap, nombre: String): Arte {
        val dataUrl = aJpeg(b, 1920, MAX_GUARDADO) ?: error("pesa demasiado")
        val mini = escalar(b, 48)
        return Arte(
            id = UUID.randomUUID().toString(), nombre = nombre, dataUrl = dataUrl, logoUrl = aPng(b),
            vista = escalar(b, 360).asImageBitmap(), paleta = paletaDe(mini),
            tipo = if (transparente(mini)) TipoArte.Logo else TipoArte.Cartel,
        )
    }

    private fun reducir(lista: List<Arte>): List<String> {
        val tope = PRESUPUESTO_IA / lista.size
        val lado = when (lista.size) { 1 -> 1568; 2 -> 1280; else -> 1024 }
        return lista.map { a ->
            val bytes = Base64.decode(a.dataUrl.substringAfter(','), Base64.DEFAULT)
            val b = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: error("${a.nombre} no se pudo leer.")
            aJpeg(b, lado, tope) ?: error("${a.nombre} pesa demasiado para leerla.")
        }
    }
}

private fun escalar(b: Bitmap, lado: Int): Bitmap {
    val k = lado.toFloat() / max(b.width, b.height)
    if (k >= 1f) return b
    return Bitmap.createScaledBitmap(b, max(1, (b.width * k).roundToInt()), max(1, (b.height * k).roundToInt()), true)
}

private fun aJpeg(b: Bitmap, lado: Int, tope: Int): String? {
    for (f in listOf(1f, 0.8f, 0.62f)) {
        val chica = escalar(b, (lado * f).roundToInt())
        // JPG no tiene transparencia: sin fondo, un logo en PNG saldria sobre negro.
        val lienzo = Bitmap.createBitmap(chica.width, chica.height, Bitmap.Config.ARGB_8888)
        lienzo.eraseColor(ColorAndroid.WHITE)
        Canvas(lienzo).drawBitmap(chica, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
        for (q in listOf(86, 76, 64, 52)) {
            val url = dataUrl(lienzo, Bitmap.CompressFormat.JPEG, q)
            if (url.length <= tope) return url
        }
    }
    return null
}

private fun aPng(b: Bitmap): String {
    for (lado in listOf(720, 512)) {
        val url = dataUrl(escalar(b, lado), Bitmap.CompressFormat.PNG, 100)
        if (url.length <= MAX_GUARDADO) return url
    }
    return dataUrl(escalar(b, 360), Bitmap.CompressFormat.PNG, 100)
}

private fun dataUrl(b: Bitmap, formato: Bitmap.CompressFormat, calidad: Int): String {
    val salida = ByteArrayOutputStream()
    b.compress(formato, calidad, salida)
    val tipo = if (formato == Bitmap.CompressFormat.PNG) "png" else "jpeg"
    return "data:image/$tipo;base64," + Base64.encodeToString(salida.toByteArray(), Base64.NO_WRAP)
}

private fun transparente(b: Bitmap): Boolean =
    listOf(0 to 0, b.width - 1 to 0, 0 to b.height - 1, b.width - 1 to b.height - 1).count { (x, y) -> ColorAndroid.alpha(b.getPixel(x, y)) < 40 } >= 3

/** Los seis colores que mas pesan y no se parecen entre si. */
private fun paletaDe(b: Bitmap): List<String> {
    val grupos = HashMap<Int, IntArray>()
    for (y in 0 until b.height) for (x in 0 until b.width) {
        val p = b.getPixel(x, y)
        if (ColorAndroid.alpha(p) < 128) continue
        val r = ColorAndroid.red(p); val g = ColorAndroid.green(p); val a = ColorAndroid.blue(p)
        grupos.getOrPut((r shr 5) * 64 + (g shr 5) * 8 + (a shr 5)) { IntArray(4) }.let { it[0]++; it[1] += r; it[2] += g; it[3] += a }
    }
    val elegidos = mutableListOf<IntArray>()
    for (s in grupos.values.sortedByDescending { it[0] }) {
        val c = intArrayOf(s[1] / s[0], s[2] / s[0], s[3] / s[0])
        if (elegidos.none { e -> abs(e[0] - c[0]) + abs(e[1] - c[1]) + abs(e[2] - c[2]) < 60 }) elegidos += c
        if (elegidos.size == 6) break
    }
    return elegidos.map { "#%02x%02x%02x".format(it[0], it[1], it[2]) }
}

/**
 * Los campos de un alta y lo que puso la IA en ellos: solo llena lo que la persona no ha tocado, y se puede deshacer sin
 * perder lo que ella escribio despues.
 */
class FormularioIa(private val vacio: Map<String, String>) {
    private val valores = mutableStateMapOf<String, String>().apply { putAll(vacio) }
    private val puesto = mutableMapOf<String, String>()
    private var antes: Map<String, String>? = null

    /** Nombres de lo que lleno la IA, para decirlo en pantalla. */
    var llenado by mutableStateOf(emptyList<String>())
        private set

    operator fun get(campo: String): String = valores[campo].orEmpty()
    operator fun set(campo: String, valor: String) { valores[campo] = valor }

    fun libre(campo: String): Boolean = this[campo].let { it.isBlank() || it == vacio[campo] || it == puesto[campo] }

    fun poner(campo: String, valor: String?, nombre: String? = null): Boolean {
        if (valor.isNullOrBlank() || !libre(campo)) return false
        if (antes == null) antes = valores.toMap()
        puesto[campo] = valor
        this[campo] = valor
        if (nombre != null) decir(nombre)
        return true
    }

    fun decir(nombre: String) { if (nombre !in llenado) llenado = llenado + nombre }

    fun deshacer() {
        antes?.let { a -> puesto.forEach { (campo, v) -> if (this[campo] == v) this[campo] = a[campo].orEmpty() } }
        antes = null
        puesto.clear()
        llenado = emptyList()
    }
}

/** El arte del alta de un cliente pasa a la de su evento, para no adjuntarlo dos veces. Vive mientras la app esta abierta. */
internal object ArtePendiente {
    var orgId: String? = null
        private set
    var artes: List<Arte> = emptyList()
        private set
    var lectura: LecturaArte? = null
        private set

    fun dejar(orgId: String, artes: List<Arte>, lectura: LecturaArte?) {
        this.orgId = orgId.takeIf { artes.isNotEmpty() }
        this.artes = artes
        this.lectura = lectura
    }

    fun olvidar() = dejar("", emptyList(), null)
}
