package mx.experiencebt.boletos.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import mx.experiencebt.boletos.R

/**
 * Canon de la ronda 6 (`.ai/drafts/app-publica-ronda-6.md`): neutros y un solo acento de la Feria, el rosa mexicano,
 * que solo pinta el botón primario de cada pantalla y el foco. Verde solo para «válido / a la venta». El cromo del
 * logo solo va en el pase (nombre y filo) y en la marca. Claro por omisión (regla de Adam); el oscuro es negro de sala.
 */
@Immutable
data class Paleta(
    val oscuro: Boolean,
    /** Fondo de pantalla. */
    val fondo: Color,
    /** Tarjetas y listas agrupadas sobre el fondo. */
    val superficie: Color,
    /** Superficie elevada: botón tonal, pista del segmentado, círculo de ícono, indicador de la barra. */
    val superficie2: Color,
    /** Divisores (con sangría) y el filo de 1 px de las tarjetas en oscuro. */
    val linea: Color,
    val texto: Color,
    val apagado: Color,
    /** Rosa mexicano: el primario de cada pantalla y el foco. Nada más. */
    val acento: Color,
    val sobreAcento: Color,
    val exito: Color,
    val aviso: Color,
    val error: Color,
    val sobreCromo: Color,
    /** Foco de campos y controles: el acento si se ve (≥ 3:1) contra el fondo; si no, la tinta (ronda 9 §4.2). */
    val foco: Color = acento,
    /** Enlaces y cifras resaltadas: el acento con ≥ 4.5:1 contra la superficie. */
    val acentoTexto: Color = acento,
    /** Superficie plana del evento (héroe sin foto, cabecera del pase de otro cliente); texto blanco ≥ 9:1. */
    val profundo: Color = Color(0xFF8F0251),
    /** Relleno del botón primario cuando no es liso: el verde a azul de ExperienceBT. */
    val cta: Brush? = null,
)

val PaletaClara = Paleta(
    oscuro = false,
    fondo = Color(0xFFF2F3F5),
    superficie = Color(0xFFFFFFFF),
    superficie2 = Color(0xFFE9EBEE),
    linea = Color(0xFFE0E3E7),
    texto = Color(0xFF0B0D10),
    apagado = Color(0xFF4F5661),
    acento = Color(0xFFE6007E),
    sobreAcento = Color(0xFFFFFFFF),
    exito = Color(0xFF0B7A4B),
    aviso = Color(0xFF8A5A00),
    error = Color(0xFFB3261E),
    sobreCromo = Color(0xFF07080A),
)

val PaletaOscura = Paleta(
    oscuro = true,
    fondo = Color(0xFF000000),
    superficie = Color(0xFF111316),
    superficie2 = Color(0xFF1D2025),
    linea = Color(0x14FFFFFF),
    texto = Color(0xFFF4F6F8),
    apagado = Color(0xFFA3AAB4),
    acento = Color(0xFFFF3FA4),
    sobreAcento = Color(0xFFFFFFFF),
    exito = Color(0xFF3DDC97),
    aviso = Color(0xFFFFC46B),
    error = Color(0xFFFF8A80),
    sobreCromo = Color(0xFF07080A),
)

/** Escala de espacio (4/8/12/16/24/32), margen lateral y radios del canon. */
object Medidas {
    val xs = 4.dp
    val s = 8.dp
    val m = 12.dp
    val l = 16.dp
    val xl = 24.dp
    val xxl = 32.dp

    /** Margen lateral de todas las pantallas. */
    val margen = 20.dp

    /** Filas y campos. */
    val radioFila = 12.dp

    /** Tarjetas y listas agrupadas. */
    val radioTarjeta = 16.dp

    /** Pase y héroe. */
    val radioPase = 24.dp
}

/** Acción principal de ExperienceBT, la misma del panel y la taquilla. Blanco encima da ≥ 5:1 en todo el recorrido. */
val DegradadoCta: Brush = Brush.linearGradient(0f to Color(0xFF0F7A43), 0.5f to Color(0xFF0B6B7A), 1f to Color(0xFF1D4ED8))

/** Cromo del logo (ebt-mark.svg): blanco, plata, acero y vuelta al brillo. */
object Cromo {
    val paradas = arrayOf(
        0f to Color(0xFFFFFFFF),
        0.28f to Color(0xFFD3D8DF),
        0.5f to Color(0xFF9AA2AD),
        0.66f to Color(0xFFF1F4F7),
        0.86f to Color(0xFFB4BBC4),
        1f to Color(0xFFE7EBF0),
    )

    fun brocha(ancho: Float = 900f, alto: Float = 300f): Brush =
        Brush.linearGradient(colorStops = paradas, start = Offset.Zero, end = Offset(ancho, alto))

    /** Cromo suave para el producto (tarjeta del boleto en Comprar): el texto oscuro manda. */
    val suave: Brush = Brush.linearGradient(
        colorStops = arrayOf(
            0f to Color(0xFFF7F8FA),
            0.45f to Color(0xFFDDE1E6),
            0.7f to Color(0xFFF1F3F6),
            1f to Color(0xFFCDD2D9),
        ),
        start = Offset.Zero,
        end = Offset(1100f, 700f),
    )

    /** El mismo producto en «negro de sala»: cromo grafito, apenas más claro que la superficie, con tinta clara. */
    val grafito: Brush = Brush.linearGradient(
        colorStops = arrayOf(
            0f to Color(0xFF2A2E34),
            0.45f to Color(0xFF181B1F),
            0.7f to Color(0xFF24282D),
            1f to Color(0xFF15171A),
        ),
        start = Offset.Zero,
        end = Offset(1100f, 700f),
    )
}

/** Inter Tight 800: titulares. */
val InterTight = FontFamily(Font(R.font.inter_tight_extrabold, FontWeight.ExtraBold))

/** Inter 400/500/600: todo el texto. */
val Inter = FontFamily(
    Font(R.font.inter_regular, FontWeight.Normal),
    Font(R.font.inter_medium, FontWeight.Medium),
    Font(R.font.inter_semibold, FontWeight.SemiBold),
)

private val centrado = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

private fun titular(tam: Int, alto: Int) = TextStyle(
    fontFamily = InterTight, fontWeight = FontWeight.ExtraBold, fontSize = tam.sp, lineHeight = alto.sp,
    letterSpacing = (-0.02).em, lineHeightStyle = centrado,
)

private fun texto(tam: Int, alto: Int, peso: FontWeight, tracking: Float = 0f) = TextStyle(
    fontFamily = Inter, fontWeight = peso, fontSize = tam.sp, lineHeight = alto.sp, letterSpacing = tracking.em,
)

/**
 * Escala: héroe 42 · título de pantalla 34 · sección 22 · cuerpo 16 · secundario 14 · etiqueta 13 (mayúsculas +6 %).
 * Nada bajo 13. Cada pantalla usa a lo más cuatro de estos tamaños.
 */
val Tipos = Typography(
    displayLarge = titular(42, 46),
    displayMedium = titular(42, 46),
    displaySmall = titular(34, 40),
    headlineLarge = titular(34, 40),
    headlineMedium = titular(22, 28),
    headlineSmall = titular(22, 28),
    titleLarge = texto(16, 22, FontWeight.SemiBold),
    titleMedium = texto(16, 22, FontWeight.SemiBold),
    titleSmall = texto(14, 20, FontWeight.SemiBold),
    bodyLarge = texto(16, 24, FontWeight.Normal),
    bodyMedium = texto(14, 20, FontWeight.Normal),
    bodySmall = texto(13, 18, FontWeight.Normal),
    labelLarge = texto(16, 20, FontWeight.SemiBold),
    labelMedium = texto(14, 18, FontWeight.Medium),
    labelSmall = texto(13, 16, FontWeight.SemiBold, 0.06f),
)

/** Datos (fechas, precios, cuentas): la letra de la app con cifras de ancho fijo para que no bailen. */
object Dato {
    private fun dato(tam: Int, alto: Int, peso: FontWeight) = texto(tam, alto, peso).copy(fontFeatureSettings = "tnum")
    val grande = dato(28, 32, FontWeight.SemiBold)
    val medio = dato(22, 28, FontWeight.SemiBold)
    val normal = dato(16, 22, FontWeight.SemiBold)
    val chico = dato(14, 18, FontWeight.Medium)
    val etiqueta = dato(13, 16, FontWeight.Medium)
}

val LocalPaleta = staticCompositionLocalOf { PaletaClara }

/**
 * Quién pinta el acento (ronda 9 §4.2). El cliente solo cambia **un papel**: el acento y lo que se deriva de él;
 * neutros, semánticos, tipografía de interfaz y QR nunca cambian.
 */
sealed interface AcentoApp {
    /** Rosa mexicano del canon de la ronda 6: la build de la Feria (`MARCA_FIJA`), idéntica a la ronda 8. */
    data object Feria : AcentoApp

    /** App ExperienceBT: neutros, cromo y la acción principal en verde a azul. */
    data object Plataforma : AcentoApp

    /** Casco ExperienceBT: un solo acento neutro en tinta. */
    data object Neutro : AcentoApp

    /** Marca del cliente con contraste automático. */
    data class Cliente(val tokens: TokensMarca) : AcentoApp
}

private fun color(hex: String): Color = Color(0xFF000000 or hex.removePrefix("#").toLong(16))

private fun hex(c: Color): String {
    val argb = (c.value shr 32).toLong() and 0xFFFFFFFFL
    return "#" + (argb and 0xFFFFFF).toString(16).padStart(6, '0')
}

/** Paleta del canon con el acento de [acento]. */
fun paletaPara(oscuro: Boolean, acento: AcentoApp): Paleta {
    val base = if (oscuro) PaletaOscura else PaletaClara
    return when (acento) {
        AcentoApp.Feria -> base
        AcentoApp.Plataforma -> base.copy(
            acento = Color(0xFF0B6B7A), sobreAcento = Color.White, foco = if (oscuro) Color(0xFF6FC7E8) else Color(0xFF0B6B7A),
            acentoTexto = if (oscuro) Color(0xFF6FC7E8) else Color(0xFF1D4ED8), profundo = Color(0xFF14171C), cta = DegradadoCta,
        )
        AcentoApp.Neutro -> base.copy(
            acento = base.texto, sobreAcento = base.fondo, foco = base.texto, acentoTexto = base.texto,
            profundo = Color(0xFF14171C),
        )
        is AcentoApp.Cliente -> {
            val t = acento.tokens
            val a = color(if (oscuro) t.acentoOscuro else t.acento)
            base.copy(
                acento = a,
                sobreAcento = color(if (oscuro) t.sobreAcentoOscuro else t.sobreAcento),
                foco = color(TemaCliente.foco(hex(a), hex(base.fondo), hex(base.texto))),
                acentoTexto = color(if (oscuro) t.acentoTextoOscuro else t.acentoTexto),
                profundo = color(t.profundo),
            )
        }
    }
}

/** Acento de la marca guardada de un cliente (para pintar un pase o un evento de otro cliente). */
fun acentoDe(marca: Marca?, fallback: AcentoApp): AcentoApp =
    marca?.let { TemaCliente.tokens(it) }?.let { AcentoApp.Cliente(it) } ?: fallback

enum class Apariencia { Claro, Oscuro, Sistema }

/** Esquema de Material para una paleta (los componentes de M3 que no pintamos a mano toman de aquí). */
fun esquemaDe(p: Paleta) = if (p.oscuro) {
    darkColorScheme(
        primary = p.acento, onPrimary = p.sobreAcento, background = p.fondo, onBackground = p.texto,
        surface = p.superficie, onSurface = p.texto, surfaceVariant = p.superficie2, onSurfaceVariant = p.apagado,
        outline = p.linea, outlineVariant = p.linea, error = p.error, surfaceContainerLowest = p.fondo,
        surfaceContainerLow = p.superficie, surfaceContainer = p.superficie, surfaceContainerHigh = p.superficie2,
        surfaceContainerHighest = p.superficie2, secondaryContainer = p.superficie2, onSecondaryContainer = p.texto,
        inverseSurface = p.texto, inverseOnSurface = p.fondo, inversePrimary = p.acento,
    )
} else {
    lightColorScheme(
        primary = p.acento, onPrimary = p.sobreAcento, background = p.fondo, onBackground = p.texto,
        surface = p.superficie, onSurface = p.texto, surfaceVariant = p.superficie2, onSurfaceVariant = p.apagado,
        outline = p.linea, outlineVariant = p.linea, error = p.error, surfaceContainerLowest = p.superficie,
        surfaceContainerLow = p.superficie, surfaceContainer = p.superficie, surfaceContainerHigh = p.superficie,
        surfaceContainerHighest = p.superficie2, secondaryContainer = p.superficie2, onSecondaryContainer = p.texto,
        inverseSurface = p.texto, inverseOnSurface = p.superficie, inversePrimary = p.acento,
    )
}

@Composable
fun TemaBoletos(apariencia: Apariencia, acento: AcentoApp = AcentoApp.Feria, content: @Composable () -> Unit) {
    val oscuro = when (apariencia) {
        Apariencia.Claro -> false
        Apariencia.Oscuro -> true
        Apariencia.Sistema -> isSystemInDarkTheme()
    }
    TemaPaleta(paletaPara(oscuro, acento), content)
}

/** Pinta un bloque con el acento de otro cliente (evento de la cartelera, pase de otra marca) sobre el tema actual. */
@Composable
fun TemaAcento(acento: AcentoApp, content: @Composable () -> Unit) {
    val actual = LocalPaleta.current
    TemaPaleta(paletaPara(actual.oscuro, acento), content)
}

/** Aplica una paleta concreta (el boleto abierto va siempre en negro de sala, sea cual sea el tema). */
@Composable
fun TemaPaleta(p: Paleta, content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPaleta provides p) {
        MaterialTheme(colorScheme = esquemaDe(p), typography = Tipos, content = content)
    }
}
