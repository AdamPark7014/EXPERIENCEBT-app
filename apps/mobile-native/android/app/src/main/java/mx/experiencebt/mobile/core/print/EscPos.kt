package mx.experiencebt.mobile.core.print

import java.io.ByteArrayOutputStream
import java.nio.charset.Charset
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.Normalizer
import java.util.Locale

/**
 * Ancho del rollo. Manda las columnas de la fuente A (12x24): 32 en 58 mm y
 * 48 en 80 mm. Todo el recibo se compone contra ese numero, por eso vive aqui
 * y no en la pantalla.
 */
enum class PaperWidth(val millimeters: Int, val columns: Int, val label: String) {
    MM58(58, 32, "58 mm"),
    MM80(80, 48, "80 mm"),
    ;

    companion object {
        fun of(millimeters: Int?): PaperWidth = if (millimeters == 80) MM80 else MM58
    }
}

enum class EscPosAlign(internal val code: Int) { LEFT(0), CENTER(1), RIGHT(2) }

/**
 * Generador de comandos ESC/POS.
 *
 * Solo el subconjunto que imprime un boleto: inicializacion, alineacion,
 * negrita, doble alto, corte, QR y CODE128. Nada de graficos: en una impresora
 * de 58 mm alimentada por bateria, cada bitmap es medio segundo de fila.
 *
 * Texto: se selecciona la pagina de codigos 16 (WPC1252) y se codifica en
 * windows-1252, que cubre acentos y la enie. Un caracter que la pagina no
 * tenga se pliega a ASCII antes de salir: preferimos "MUNOZ" a un simbolo roto.
 */
class EscPosBuilder(val paper: PaperWidth) {

    private val out = ByteArrayOutputStream(1024)

    val columns: Int get() = paper.columns

    fun raw(vararg bytes: Int): EscPosBuilder {
        for (b in bytes) out.write(b and 0xFF)
        return this
    }

    /** ESC @ (reset) + ESC t 16 (pagina de codigos WPC1252). */
    fun init(): EscPosBuilder = raw(0x1B, 0x40).raw(0x1B, 0x74, 16)

    /** ESC a n */
    fun align(align: EscPosAlign): EscPosBuilder = raw(0x1B, 0x61, align.code)

    /** ESC E n */
    fun bold(on: Boolean): EscPosBuilder = raw(0x1B, 0x45, if (on) 1 else 0)

    /** GS ! n — 0x00 normal, 0x01 doble alto, 0x10 doble ancho, 0x11 ambos. */
    fun size(doubleWidth: Boolean = false, doubleHeight: Boolean = false): EscPosBuilder {
        var n = 0
        if (doubleWidth) n = n or 0x10
        if (doubleHeight) n = n or 0x01
        return raw(0x1D, 0x21, n)
    }

    fun text(value: String): EscPosBuilder {
        out.write(encode(value))
        return this
    }

    fun line(value: String = ""): EscPosBuilder {
        out.write(encode(value))
        out.write(0x0A)
        return this
    }

    /** Parte la cadena en renglones del ancho del rollo, respetando palabras. */
    fun wrapped(value: String): EscPosBuilder {
        for (row in wrap(value, columns)) line(row)
        return this
    }

    /** Etiqueta a la izquierda, importe a la derecha, relleno al centro. */
    fun row(left: String, right: String): EscPosBuilder {
        val r = right.take(columns)
        val space = columns - r.length
        val l = if (left.length > space - 1 && space > 1) left.take(space - 1) else left
        val pad = (columns - l.length - r.length).coerceAtLeast(1)
        return line(l + " ".repeat(pad) + r)
    }

    fun rule(char: Char = '-'): EscPosBuilder = line(char.toString().repeat(columns))

    /** ESC d n */
    fun feed(lines: Int): EscPosBuilder = raw(0x1B, 0x64, lines.coerceIn(0, 255))

    /** GS V 66 n — corte parcial tras alimentar n puntos. */
    fun cut(): EscPosBuilder = raw(0x1D, 0x56, 66, 0x00)

    /**
     * QR modelo 2 por GS ( k. Cuatro comandos: modelo, tamano de modulo,
     * correccion de errores y almacenar/imprimir.
     */
    fun qr(data: String, moduleSize: Int = 6): EscPosBuilder {
        val payload = encode(data)
        if (payload.isEmpty()) return this
        raw(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00)
        raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, moduleSize.coerceIn(1, 16))
        // 0x31 = correccion M (15%): sobrevive a un rollo manchado sin crecer de mas.
        raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31)
        val length = payload.size + 3
        raw(0x1D, 0x28, 0x6B, length and 0xFF, (length shr 8) and 0xFF, 0x31, 0x50, 0x30)
        out.write(payload)
        raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30)
        return this
    }

    /**
     * CODE128 (GS k m=73). Respaldo cuando la impresora no trae QR. Devuelve
     * false si el dato tiene caracteres fuera de ASCII imprimible: mejor no
     * imprimir codigo que imprimir uno que no lee el lector.
     */
    fun code128(data: String, height: Int = 70): Boolean {
        if (data.isEmpty() || data.any { it.code !in 32..126 }) return false
        val payload = "{B$data".toByteArray(Charsets.US_ASCII)
        if (payload.size > 255) return false
        raw(0x1D, 0x68, height.coerceIn(1, 255))
        raw(0x1D, 0x77, 2)
        raw(0x1D, 0x48, 2) // HRI debajo del codigo
        raw(0x1D, 0x6B, 73, payload.size)
        out.write(payload)
        line()
        return true
    }

    fun build(): ByteArray = out.toByteArray()

    private companion object {
        val charset: Charset = runCatching { Charset.forName("windows-1252") }.getOrElse { Charsets.US_ASCII }

        fun encode(value: String): ByteArray {
            val encoder = charset.newEncoder()
            val sb = StringBuilder(value.length)
            for (c in value) {
                if (c == '\n' || c == '\r') { sb.append(' '); continue }
                if (encoder.canEncode(c)) sb.append(c) else sb.append(fold(c))
            }
            return sb.toString().toByteArray(charset)
        }

        fun fold(c: Char): String {
            val plain = Normalizer.normalize(c.toString(), Normalizer.Form.NFD)
                .filter { it.code in 32..126 }
            return plain.ifEmpty { " " }
        }

        fun wrap(value: String, columns: Int): List<String> {
            if (value.isBlank()) return listOf("")
            val words = value.trim().split(' ')
            val rows = mutableListOf<String>()
            var current = StringBuilder()
            for (word in words) {
                var w = word
                while (w.length > columns) {
                    if (current.isNotEmpty()) { rows.add(current.toString()); current = StringBuilder() }
                    rows.add(w.take(columns))
                    w = w.drop(columns)
                }
                when {
                    current.isEmpty() -> current.append(w)
                    current.length + 1 + w.length <= columns -> current.append(' ').append(w)
                    else -> { rows.add(current.toString()); current = StringBuilder(w) }
                }
            }
            if (current.isNotEmpty()) rows.add(current.toString())
            return rows
        }
    }
}

/**
 * Importes del papel: sin espacio duro ni simbolo de moneda ISO, que en fuente
 * monoespaciada descuadran la columna derecha.
 */
internal fun printMoney(amount: Double?): String {
    if (amount == null) return "-"
    val symbols = DecimalFormatSymbols(Locale("es", "MX"))
    return DecimalFormat("$#,##0.00", symbols).format(amount)
}
