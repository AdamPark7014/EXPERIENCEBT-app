package mx.experiencebt.mobile.ui.event

import android.content.Intent
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mx.experiencebt.mobile.core.model.EventCard
import mx.experiencebt.mobile.core.net.JsonMaps
import mx.experiencebt.mobile.ui.components.EbtBarra
import mx.experiencebt.mobile.ui.components.EbtCard
import mx.experiencebt.mobile.ui.components.EbtFilterChip
import mx.experiencebt.mobile.ui.components.EbtHoja
import mx.experiencebt.mobile.ui.components.EbtSecondaryButton
import mx.experiencebt.mobile.ui.components.EbtSectionHeader
import mx.experiencebt.mobile.ui.components.EbtTextField
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.util.formatInt
import mx.experiencebt.mobile.ui.util.formatMoneyCorto
import java.text.Normalizer

/** Cuanto vendio cada enlace compartido (`GET admin/events/:id/sources`). */
data class OrigenesVenta(val liga: String, val filas: List<Fila>) {
    data class Fila(val lugar: String?, val compras: Int, val boletos: Int, val dinero: Double)

    /** Las compras sin enlace solo dicen algo junto a las que si lo traen. */
    val visibles: List<Fila> get() = filas.filter { it.lugar != null }.let { con -> if (con.isEmpty()) con else con + filas.filter { it.lugar == null } }

    companion object {
        fun leer(o: Map<String, Any?>) = OrigenesVenta(
            JsonMaps.str(o, "link"),
            JsonMaps.list(o, "sources").map { f ->
                Fila(JsonMaps.str(f, "source").ifBlank { null }, JsonMaps.int(f, "orders") ?: 0, JsonMaps.int(f, "tickets") ?: 0, JsonMaps.num(f, "gross") ?: 0.0)
            },
        )

        /** Igual que la API y la tienda: «Volante Zócalo» y «volante-zocalo» son el mismo lugar. */
        fun etiqueta(nombre: String): String = Normalizer.normalize(nombre, Normalizer.Form.NFD)
            .replace(Regex("[\\u0300-\\u036f]"), "").lowercase().replace(Regex("[^a-z0-9]+"), "-").take(40).trim('-')

        fun nombre(etiqueta: String): String = when (etiqueta) {
            "whatsapp" -> "WhatsApp"
            "tiktok" -> "TikTok"
            "youtube" -> "YouTube"
            else -> etiqueta.replace('-', ' ').replaceFirstChar { it.uppercase() }
        }
    }
}

private val Lugares = listOf("Instagram", "Facebook", "WhatsApp", "TikTok", "Volante")

/** De donde llegan las compras en linea y el enlace que se comparte para medirlo. */
@Composable
fun DeDondeLlegan(event: EventCard, d: OrigenesVenta, modifier: Modifier = Modifier) {
    var creando by rememberSaveable { mutableStateOf(false) }
    val filas = d.visibles
    EbtCard(modifier) {
        EbtSectionHeader(
            "De dónde llegan las compras",
            if (filas.isEmpty()) "Crea un enlace para cada lugar donde anuncias y aquí verás cuántos boletos vendió cada uno." else "En línea, por enlace compartido",
        )
        val mayor = filas.maxOfOrNull { it.boletos }?.coerceAtLeast(1) ?: 1
        val gratis = filas.all { it.dinero == 0.0 }
        filas.forEach { f ->
            val boletos = if (f.boletos == 1) "1 boleto" else "${formatInt(f.boletos)} boletos"
            EbtBarra(
                f.lugar?.let(OrigenesVenta::nombre) ?: "Sin enlace", if (gratis) boletos else "$boletos, ${formatMoneyCorto(f.dinero, "MXN")}",
                f.boletos.toDouble() / mayor, color = if (f.lugar == null) EbtColors.Faint else EbtColors.Grafica,
            )
        }
        EbtSecondaryButton("Crear enlace", { creando = true }, Modifier.fillMaxWidth().padding(top = EbtDimens.GapSmall))
    }
    if (creando) CrearEnlace(event, d.liga) { creando = false }
}

@Composable
private fun CrearEnlace(event: EventCard, base: String, cerrar: () -> Unit) {
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    var nombre by rememberSaveable { mutableStateOf("") }
    var aviso by remember { mutableStateOf<String?>(null) }
    val etiqueta = OrigenesVenta.etiqueta(nombre)
    val liga = "$base?de=$etiqueta"
    val qr = remember(liga) { if (etiqueta.isEmpty()) null else codigoQr(liga) }
    val guardar = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("image/png")) { uri ->
        if (uri != null && qr != null) alcance.launch {
            aviso = withContext(Dispatchers.IO) {
                runCatching {
                    // Grande y sin suavizar: sirve para un volante.
                    val grande = Bitmap.createScaledBitmap(qr, qr.width * 24, qr.height * 24, false)
                    contexto.contentResolver.openOutputStream(uri)!!.use { grande.compress(Bitmap.CompressFormat.PNG, 100, it) }
                }.fold({ "QR guardado." }, { "No se pudo guardar el QR." })
            }
        }
    }
    EbtHoja(
        titulo = "Enlace para compartir", accion = "Compartir enlace", activa = etiqueta.isNotEmpty(), onCerrar = cerrar,
        onAccion = {
            val envio = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, liga)
            contexto.startActivity(Intent.createChooser(envio, "Compartir enlace"))
        },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("Quien compre después de abrirlo cuenta para este lugar durante 7 días.", style = MaterialTheme.typography.bodyLarge, color = EbtColors.Muted)
            EbtTextField(nombre, { nombre = it.take(40); aviso = null }, "Dónde lo vas a compartir", hint = "Ej. volante del centro, radio", imeAction = ImeAction.Done)
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                Lugares.forEach { l -> EbtFilterChip(l, OrigenesVenta.etiqueta(l) == etiqueta, { nombre = l; aviso = null }) }
            }
            if (qr != null) Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                // Negro sobre blanco siempre: es lo que lee cualquier camara.
                Image(
                    qr.asImageBitmap(), "Código QR del enlace", filterQuality = FilterQuality.None,
                    modifier = Modifier.size(132.dp).background(Color.White, RoundedCornerShape(14.dp)).padding(8.dp),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(EbtDimens.GapSmall)) {
                    Text(liga.removePrefix("https://"), style = MaterialTheme.typography.bodyMedium, color = EbtColors.Paper)
                    EbtSecondaryButton("Guardar QR", { guardar.launch("qr-${event.slug}-$etiqueta.png") })
                }
            }
            aviso?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted) }
        }
    }
}

/** Un pixel por modulo; se agranda al pintarlo. */
private fun codigoQr(texto: String): Bitmap {
    val m = QRCodeWriter().encode(texto, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 1))
    val puntos = IntArray(m.width * m.height) { i -> if (m[i % m.width, i / m.width]) android.graphics.Color.BLACK else android.graphics.Color.WHITE }
    return Bitmap.createBitmap(puntos, m.width, m.height, Bitmap.Config.ARGB_8888)
}
