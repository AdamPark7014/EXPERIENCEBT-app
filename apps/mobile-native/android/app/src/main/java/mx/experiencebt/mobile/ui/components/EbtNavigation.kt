package mx.experiencebt.mobile.ui.components

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxHeight

private const val AnimMs = 220

/** Barra de abajo de la consola en la que esta la pantalla. La pone el NavHost en cada modulo de primer nivel. */
val LocalBarra = compositionLocalOf<(@Composable () -> Unit)?> { null }

/** La persona que entro, para el circulo de arriba a la derecha: su cuenta no vive en «Más». */
data class EbtCuenta(val nombre: String, val abrir: () -> Unit) {
    val iniciales: String get() = iniciales(nombre)
}

val LocalCuenta = compositionLocalOf<EbtCuenta?> { null }

/** Cuantos lugares caben en la barra a este ancho (dp): a lo mas 5, que con letra grande siguen leyendose. */
fun lugaresDeBarra(ancho: Int): Int {
    val orilla = if (ancho <= 400) 16 else 8
    return ((ancho - orilla * 2 + 8) / (58 + 8)).coerceIn(2, 5)
}

enum class EbtNavStyle { Tab, Push, Modal }

/**
 * `composable` con transiciones segun el tipo de destino: nada entre pestanas
 * (el deslizamiento ahi se ve mal), deslizamiento en push de detalle, fundido
 * en modales. Todas las pantallas se registran con esto.
 */
fun NavGraphBuilder.ebtComposable(
    route: String,
    style: EbtNavStyle = EbtNavStyle.Tab,
    arguments: List<androidx.navigation.NamedNavArgument> = emptyList(),
    content: @Composable (NavBackStackEntry) -> Unit,
) {
    val none: AnimatedContentTransitionScope<NavBackStackEntry>.() -> EnterTransition = { EnterTransition.None }
    val noneExit: AnimatedContentTransitionScope<NavBackStackEntry>.() -> ExitTransition = { ExitTransition.None }
    when (style) {
        EbtNavStyle.Tab -> composable(route, arguments = arguments, enterTransition = none, exitTransition = noneExit, popEnterTransition = none, popExitTransition = noneExit) { content(it) }
        EbtNavStyle.Push -> composable(
            route, arguments = arguments,
            enterTransition = { slideInHorizontally(tween(AnimMs)) { it } },
            exitTransition = { slideOutHorizontally(tween(AnimMs)) { -it / 4 } },
            popEnterTransition = { slideInHorizontally(tween(AnimMs)) { -it / 4 } },
            popExitTransition = { slideOutHorizontally(tween(AnimMs)) { it } },
        ) { content(it) }
        EbtNavStyle.Modal -> composable(
            route, arguments = arguments,
            enterTransition = { fadeIn(tween(AnimMs)) }, exitTransition = { fadeOut(tween(AnimMs)) },
            popEnterTransition = { fadeIn(tween(AnimMs)) }, popExitTransition = { fadeOut(tween(AnimMs)) },
        ) { content(it) }
    }
}

/**
 * Chrome de toda pantalla de consola: flecha y titulo en un renglon. `context` solo
 * donde cambia lo que se decide (la taquilla dice de que evento es la caja).
 *
 * `bottomBar` va siempre abajo; `pestanas` (un `EbtBottomBar`) va abajo en
 * telefono y a la izquierda en tableta.
 */
@Composable
fun EbtModuleScaffold(
    title: String,
    context: String? = null,
    showBack: Boolean = true,
    onBack: () -> Unit = {},
    actions: @Composable () -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    pestanas: @Composable () -> Unit = {},
    topExtra: (@Composable () -> Unit)? = null,
    /** Pantalla completa (la camara de la puerta): sin encabezado ni barra. Solo telefono. */
    pleno: Boolean = false,
    /** La pantalla pone sus propios botones sobre una foto; la barra de abajo se queda. Solo telefono. */
    sinEncabezado: Boolean = false,
    content: @Composable (PaddingValues) -> Unit,
) {
    val grande = LocalAncho.current.grande
    // Una pestana de la barra no lleva flecha, y en el menu lateral ya se ve donde estas y como salir.
    val sinChrome = pleno && !grande
    val conAtras = showBack && LocalBarra.current == null && !(grande && LocalEnMenu.current)
    val cuerpo = @Composable { Scaffold(
        containerColor = EbtColors.Ink,
        topBar = {
            if (!sinChrome && (grande || !sinEncabezado)) Column {
                Row(
                    Modifier.fillMaxWidth().background(EbtColors.Ink).statusBarsPadding().heightIn(min = 56.dp)
                        .padding(start = if (conAtras) 4.dp else EbtDimens.Gutter, end = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (conAtras) {
                        IconButton(onClick = onBack) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBackIos, contentDescription = "Volver", tint = EbtColors.Paper, modifier = Modifier.size(20.dp))
                        }
                        Spacer(Modifier.width(4.dp))
                    }
                    Column(Modifier.weight(1f)) {
                        Text(title, style = if (conAtras) MaterialTheme.typography.titleLarge else MaterialTheme.typography.headlineMedium, color = EbtColors.Paper, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (!context.isNullOrBlank() && context != title) {
                            Text(context, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    actions()
                    val cuenta = LocalCuenta.current
                    if (cuenta != null && !grande) CirculoCuenta(cuenta)
                }
                topExtra?.invoke()
            }
        },
        bottomBar = {
            bottomBar()
            if (!grande && !sinChrome) {
                pestanas()
                LocalBarra.current?.invoke()
            }
        },
        content = content,
    ) }
    // En tableta las pestanas son un menu lateral.
    if (grande) Row(Modifier.fillMaxSize()) {
        pestanas()
        Box(Modifier.weight(1f).fillMaxHeight()) { cuerpo() }
    } else {
        cuerpo()
    }
}

@Composable
private fun CirculoCuenta(cuenta: EbtCuenta) {
    IconButton(onClick = cuenta.abrir) {
        Box(Modifier.size(40.dp).background(EbtColors.SurfaceHigh, CircleShape).semantics { contentDescription = "Tu cuenta" }, contentAlignment = Alignment.Center) {
            Text(cuenta.iniciales, style = MaterialTheme.typography.labelLarge, color = EbtColors.Paper, modifier = Modifier.clearAndSetSemantics {})
        }
    }
}

/** `globo`: lo que espera respuesta ahi. */
data class EbtTab(val route: String, val label: String, val icon: ImageVector, val globo: Int = 0)

@Composable
fun EbtBottomBar(tabs: List<EbtTab>, isSelected: (String) -> Boolean, onSelect: (String) -> Unit) {
    val haptic = LocalHapticFeedback.current
    if (LocalAncho.current.grande) {
        // Taquilla y puerta: siempre angosto, el espacio es para vender y escanear.
        EbtMenuLateral(
            grupos = listOf(EbtMenuGrupo(null, tabs.map { EbtMenuItem(it.route, it.label, it.icon) })),
            activo = tabs.firstOrNull { isSelected(it.route) }?.route,
            onSelect = { if (!isSelected(it)) onSelect(it) },
            amplio = false,
        )
        return
    }
    // Una capsula que flota sobre el contenido; la activa, en cromo.
    val fondo = if (EbtColors.oscuro) Color(0xFF17191D) else Color.White
    Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(0f to EbtColors.Ink.copy(alpha = 0f), 0.42f to EbtColors.Ink))) {
        Row(
            Modifier.navigationBarsPadding().padding(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 10.dp).fillMaxWidth()
                .shadow(14.dp, CircleShape, ambientColor = Color(0x330B1A33), spotColor = Color(0x660B1A33))
                .background(fondo, CircleShape).border(1.dp, EbtColors.Border, CircleShape).padding(5.dp).selectableGroup(),
        ) {
            tabs.forEach { tab ->
                val selected = isSelected(tab.route)
                Column(
                    Modifier.weight(1f).clip(CircleShape).then(if (selected) Modifier.background(EbtColors.Cromo) else Modifier)
                        .selectable(selected = selected, role = Role.Tab) {
                            if (!selected) {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                onSelect(tab.route)
                            }
                        }
                        .heightIn(min = 56.dp).padding(vertical = 6.dp, horizontal = 2.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    val tinta = if (selected) EbtColors.SobreCromo else EbtColors.Muted
                    Box {
                        Icon(tab.icon, contentDescription = null, tint = tinta, modifier = Modifier.size(23.dp))
                        if (tab.globo > 0) Box(Modifier.align(Alignment.TopEnd).offset(x = 4.dp, y = (-2).dp).size(10.dp).background(Color(0xFFD92D3A), CircleShape).semantics { contentDescription = "${tab.globo} sin leer" })
                    }
                    Text(
                        tab.label, color = tinta, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp),
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium, fontSize = 12.sp, lineHeight = 15.sp),
                    )
                }
            }
        }
    }
}
