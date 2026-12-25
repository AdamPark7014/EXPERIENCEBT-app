package mx.experiencebt.mobile.ui.components

import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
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
import androidx.compose.ui.res.painterResource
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
data class EbtCuenta(val nombre: String, val abrir: () -> Unit)

val LocalCuenta = compositionLocalOf<EbtCuenta?> { null }

/** Cuantos lugares caben en la barra a este ancho (dp): 5 en un telefono normal, 6 en uno grande. La cuenta del panel web (`bottom-bar-fit.ts`). */
fun lugaresDeBarra(ancho: Int): Int {
    val orilla = if (ancho <= 400) 16 else 8
    return maxOf(2, (ancho - orilla * 2 + 8) / (58 + 8))
}

/** Si todos caben van todos y no hay «Más»; si no, «Más» toma el ultimo lugar y lleva solo los que no cupieron, en el mismo orden. */
fun <T> repartirBarra(items: List<T>, lugares: Int): Pair<List<T>, List<T>> =
    if (items.size <= lugares) items to emptyList() else items.take(lugares - 1) to items.drop(lugares - 1)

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
 * Chrome de toda pantalla de consola: titulo, contexto (el evento en el que
 * estas) y una sola salida: la flecha. Es lo que evita que el usuario se
 * pierda al entrar a un evento: sabe donde esta y como salir.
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
    content: @Composable (PaddingValues) -> Unit,
) {
    val grande = LocalAncho.current.grande
    // En el menu lateral ya se ve donde estas y como salir: ni flecha ni casa.
    val conAtras = showBack && !(grande && LocalEnMenu.current)
    val cuerpo = @Composable { Scaffold(
        containerColor = EbtColors.Ink,
        topBar = {
            Column {
                Row(
                    Modifier.fillMaxWidth().background(EbtColors.Ink).statusBarsPadding().heightIn(min = 68.dp)
                        .padding(start = if (conAtras) 8.dp else EbtDimens.Gutter, end = 8.dp, top = 6.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (conAtras) {
                        IconButton(onClick = onBack) {
                            Box(Modifier.size(40.dp).superficie(CircleShape), contentAlignment = Alignment.Center) {
                                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver", tint = EbtColors.Paper, modifier = Modifier.size(20.dp))
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                    }
                    Column(Modifier.weight(1f)) {
                        Text(title, style = MaterialTheme.typography.headlineMedium, color = EbtColors.Paper, maxLines = 2, overflow = TextOverflow.Ellipsis)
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
            if (!grande) {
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
    val iniciales = cuenta.nombre.split(' ').filter { it.isNotBlank() }.take(2).joinToString("") { it.take(1).uppercase() }
    IconButton(onClick = cuenta.abrir) {
        Box(Modifier.size(40.dp).superficie(CircleShape).semantics { contentDescription = "Tu cuenta" }, contentAlignment = Alignment.Center) {
            Text(iniciales.ifEmpty { "·" }, style = MaterialTheme.typography.labelLarge, color = EbtColors.Paper, modifier = Modifier.clearAndSetSemantics {})
        }
    }
}

/** `art`: icono 3D del modulo. Sin el (la pestana «Más») queda el de linea. */
data class EbtTab(val route: String, val label: String, val icon: ImageVector? = null, @DrawableRes val art: Int? = null)

@Composable
fun EbtBottomBar(tabs: List<EbtTab>, isSelected: (String) -> Boolean, onSelect: (String) -> Unit) {
    val haptic = LocalHapticFeedback.current
    if (LocalAncho.current.grande) {
        // Taquilla y puerta: siempre angosto, el espacio es para vender y escanear.
        EbtMenuLateral(
            grupos = listOf(EbtMenuGrupo(null, tabs.map { EbtMenuItem(it.route, it.label, it.art, it.icon) })),
            activo = tabs.firstOrNull { isSelected(it.route) }?.route,
            onSelect = { if (!isSelected(it)) onSelect(it) },
            amplio = false,
        )
        return
    }
    // Capsula flotante con la activa en cromo: la misma barra que la app del publico.
    Row(
        Modifier.fillMaxWidth().background(EbtColors.Ink).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 10.dp)
            .superficie(CircleShape).padding(6.dp).selectableGroup(),
    ) {
        tabs.forEach { tab ->
            val selected = isSelected(tab.route)
            val tinta = if (selected) EbtColors.SobreCromo else EbtColors.Muted
            Column(
                Modifier.weight(1f).clip(CircleShape)
                    .then(if (selected) Modifier.background(EbtColors.Cromo).border(1.dp, Color.White.copy(alpha = 0.7f), CircleShape) else Modifier)
                    .selectable(selected = selected, role = Role.Tab) {
                        if (!selected) {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelect(tab.route)
                        }
                    }
                    .heightIn(min = 54.dp).padding(vertical = 5.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                val art = tab.art
                if (art != null) Image(painterResource(art), contentDescription = null, modifier = Modifier.size(28.dp))
                else if (tab.icon != null) Icon(tab.icon, contentDescription = null, tint = tinta, modifier = Modifier.size(26.dp))
                Text(tab.label, style = MaterialTheme.typography.labelSmall, color = tinta, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
