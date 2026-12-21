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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import mx.experiencebt.mobile.ui.theme.EbtColors

private const val AnimMs = 220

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
 * estas), atras, y "volver al inicio" siempre a mano. Es lo que evita que el
 * usuario se pierda al entrar a un evento: sabe donde esta y como salir.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EbtModuleScaffold(
    title: String,
    context: String? = null,
    showBack: Boolean = true,
    onBack: () -> Unit = {},
    onHome: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    topExtra: (@Composable () -> Unit)? = null,
    content: @Composable (PaddingValues) -> Unit,
) {
    Scaffold(
        containerColor = EbtColors.Ink,
        topBar = {
            Column {
                TopAppBar(
                    title = {
                        Column {
                            if (!context.isNullOrBlank()) {
                                Text(context, style = MaterialTheme.typography.labelSmall, color = EbtColors.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = EbtColors.Paper, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    },
                    navigationIcon = {
                        if (showBack) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Volver", tint = EbtColors.Paper) }
                    },
                    actions = {
                        actions()
                        if (onHome != null) IconButton(onClick = onHome) { Icon(Icons.Outlined.Home, contentDescription = "Inicio", tint = EbtColors.Muted) }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = EbtColors.Ink, titleContentColor = EbtColors.Paper),
                )
                topExtra?.invoke()
            }
        },
        bottomBar = bottomBar,
        content = content,
    )
}

/** `art`: icono 3D del modulo. Sin el (la pestana «Más») queda el de linea. */
data class EbtTab(val route: String, val label: String, val icon: ImageVector, @DrawableRes val art: Int? = null)

@Composable
fun EbtBottomBar(tabs: List<EbtTab>, isSelected: (String) -> Boolean, onSelect: (String) -> Unit) {
    val haptic = LocalHapticFeedback.current
    NavigationBar(containerColor = EbtColors.InkSoft, modifier = Modifier.fillMaxWidth()) {
        tabs.forEach { tab ->
            val selected = isSelected(tab.route)
            NavigationBarItem(
                selected = selected,
                onClick = {
                    if (!selected) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onSelect(tab.route)
                    }
                },
                icon = {
                    val art = tab.art
                    if (art != null) {
                        Image(painterResource(art), contentDescription = tab.label, modifier = Modifier.size(28.dp), alpha = if (selected) 1f else 0.62f)
                    } else {
                        Icon(tab.icon, contentDescription = tab.label)
                    }
                },
                label = { Text(tab.label, style = MaterialTheme.typography.labelSmall) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = EbtColors.Paper,
                    selectedTextColor = EbtColors.Paper,
                    indicatorColor = EbtColors.BorderStrong,
                    unselectedIconColor = EbtColors.Muted,
                    unselectedTextColor = EbtColors.Muted,
                ),
            )
        }
    }
}
