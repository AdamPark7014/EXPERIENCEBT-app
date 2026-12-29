package mx.experiencebt.mobile.ui.components

import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.selectable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.CompositionLocalProvider
import mx.experiencebt.mobile.R
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.PaddingValues
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import mx.experiencebt.mobile.ui.theme.EbtColors
import mx.experiencebt.mobile.ui.theme.EbtDimens
import mx.experiencebt.mobile.ui.theme.EbtTone
import mx.experiencebt.mobile.ui.theme.bg
import mx.experiencebt.mobile.ui.theme.fg

/*
 * Sistema de diseno de la app. Todo lo que pinta una pantalla sale de aqui;
 * ninguna pantalla declara colores ni radios propios. Si falta una pieza, se
 * anade aqui y la usan todas.
 */

// --------------------------------------------------------------- superficie

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EbtScreen(
    modifier: Modifier = Modifier,
    isRefreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    content: @Composable BoxScope.() -> Unit,
) {
    Surface(modifier = modifier.fillMaxSize(), color = EbtColors.Ink) {
        if (onRefresh != null) {
            PullToRefreshBox(isRefreshing = isRefreshing, onRefresh = onRefresh, modifier = Modifier.fillMaxSize()) {
                Box(Modifier.fillMaxSize(), content = content)
            }
        } else {
            Box(Modifier.fillMaxSize(), content = content)
        }
    }
}

/** Dentro de una seccion las filas ya van alineadas con ella y la linea la pone `EbtRowDivider`. */
private val LocalEnSeccion = compositionLocalOf { false }

/** Linea de 1 px arriba o abajo, sin ocupar lugar. */
fun Modifier.lineaArriba(color: Color = EbtColors.Border): Modifier =
    drawBehind { drawLine(color, Offset(0f, 0f), Offset(size.width, 0f), 1.dp.toPx()) }

fun Modifier.lineaAbajo(color: Color = EbtColors.Border, margen: Dp = 0.dp): Modifier = drawBehind {
    val y = size.height - 0.5.dp.toPx()
    drawLine(color, Offset(margen.toPx(), y), Offset(size.width - margen.toPx(), y), 1.dp.toPx())
}

/** Seccion plana de la pantalla: una linea arriba y aire. Sin sombra, sin caja. */
@Composable
fun EbtCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    padding: Dp = EbtDimens.Gutter,
    content: @Composable ColumnScope.() -> Unit,
) {
    val anidada = LocalEnSeccion.current
    val base = modifier.fillMaxWidth().then(if (anidada) Modifier else Modifier.lineaArriba())
    val conToque = if (onClick != null) base.clickable(onClick = onClick) else base
    CompositionLocalProvider(LocalEnSeccion provides true) {
        Column(modifier = conToque.padding(vertical = padding), content = content)
    }
}

/** Grupo de campos o filas que se tocan: el unico caso con borde. */
@Composable
fun EbtGrupo(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    CompositionLocalProvider(LocalEnSeccion provides true) {
        Column(
            modifier.fillMaxWidth().border(1.dp, EbtColors.Border, RoundedCornerShape(EbtDimens.Radius)).padding(horizontal = EbtDimens.Gutter, vertical = 4.dp),
            content = content,
        )
    }
}

@Composable
fun EbtSectionHeader(title: String, subtitle: String? = null, modifier: Modifier = Modifier, trailing: (@Composable () -> Unit)? = null) {
    Row(modifier = modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = EbtColors.Paper)
            if (!subtitle.isNullOrBlank()) {
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, modifier = Modifier.padding(top = 2.dp, bottom = 6.dp))
            }
        }
        trailing?.invoke()
    }
}

@Composable
fun EbtEyebrow(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier,
        style = MaterialTheme.typography.titleSmall,
        color = EbtColors.Muted,
    )
}

// --------------------------------------------------------------- datos

@Composable
fun EbtKpi(label: String, value: String, modifier: Modifier = Modifier, hint: String? = null, tone: EbtTone = EbtTone.Neutral) {
    Column(modifier.padding(vertical = 4.dp)) { Cifra(label, value, hint, tone) }
}

@Composable
private fun Cifra(label: String, value: String, hint: String?, tone: EbtTone) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = EbtColors.Muted)
        Spacer(Modifier.height(4.dp))
        // Una cifra cortada no sirve: si no cabe, se achica hasta que entre completa.
        val base = MaterialTheme.typography.headlineSmall
        var escala by remember(value) { mutableStateOf(1f) }
        Text(
            value,
            style = base.copy(fontSize = base.fontSize * escala),
            color = EbtColors.Paper,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
            onTextLayout = { if (it.hasVisualOverflow && escala > 0.5f) escala -= 0.08f },
        )
        if (!hint.isNullOrBlank()) {
            Spacer(Modifier.height(2.dp))
            Text(hint, style = MaterialTheme.typography.bodySmall, color = if (tone == EbtTone.Neutral) EbtColors.Faint else tone.fg())
        }
}

@Composable
fun EbtChip(text: String, tone: EbtTone = EbtTone.Neutral, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier
            .background(tone.bg(), RoundedCornerShape(EbtDimens.RadiusPill))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        style = MaterialTheme.typography.labelSmall,
        color = tone.fg(),
        fontWeight = FontWeight.SemiBold,
    )
}

/** Filtro de una fila de opciones. El elegido va lleno en tinta: se tiene que ver de lejos cual esta puesto. */
@Composable
fun EbtFilterChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(EbtDimens.RadiusPill)
    Box(
        modifier
            .minimumInteractiveComponentSize()
            .heightIn(min = 36.dp)
            .clip(shape)
            .background(if (selected) EbtColors.Silver else EbtColors.SurfaceHigh)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            style = MaterialTheme.typography.labelLarge,
            color = if (selected) EbtColors.Ink else EbtColors.Paper,
            maxLines = 1,
        )
    }
}

/** Una sola opcion de pocas, a la vista: forma de pago, entrada o salida. La elegida va en tinta. */
@Composable
fun EbtSegmentos(opciones: List<Pair<String, String>>, elegida: String, onElegir: (String) -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val shape = RoundedCornerShape(EbtDimens.RadiusSmall)
    Row(modifier.fillMaxWidth().background(EbtColors.SurfaceHigh, shape).padding(4.dp).height(IntrinsicSize.Min).selectableGroup()) {
        opciones.forEach { (clave, nombre) ->
            val puesta = clave == elegida
            Box(
                Modifier.weight(1f).fillMaxHeight().heightIn(min = EbtDimens.Touch).clip(RoundedCornerShape(9.dp))
                    .then(if (puesta) Modifier.background(EbtColors.Silver) else Modifier)
                    .selectable(selected = puesta, enabled = enabled, role = Role.RadioButton) { onElegir(clave) }
                    .padding(horizontal = 2.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(nombre, style = MaterialTheme.typography.titleSmall, color = if (puesta) EbtColors.Ink else EbtColors.Paper, textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
fun EbtStatusDot(tone: EbtTone, modifier: Modifier = Modifier) {
    Box(modifier.size(8.dp).background(tone.fg(), CircleShape))
}

/** Fila de lista con titulo, subtitulo, meta y chevron. Toca toda la fila. */
@Composable
fun EbtRow(
    title: String,
    subtitle: String? = null,
    meta: String? = null,
    icon: ImageVector? = null,
    /** Foto del evento a la izquierda; "" pinta el degradado de la marca. */
    foto: String? = null,
    /** Nombre de una persona o un cliente: sus iniciales a la izquierda. */
    avatar: String? = null,
    trailing: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val suelta = !LocalEnSeccion.current
    val orilla = if (suelta) EbtDimens.Gutter else 0.dp
    val marco = if (suelta) modifier.lineaAbajo(margen = EbtDimens.Gutter) else modifier
    val base = marco.fillMaxWidth().heightIn(min = 56.dp)
    val m = if (onClick != null) base.clickable(role = Role.Button, onClick = onClick) else base
    Row(m.padding(horizontal = orilla, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (foto != null) {
            EbtFotoEvento(foto, nombre = title, modifier = Modifier.size(56.dp).clip(RoundedCornerShape(EbtDimens.RadiusSmall)))
            Spacer(Modifier.width(EbtDimens.Gap))
        } else if (avatar != null) {
            EbtAvatar(avatar)
            Spacer(Modifier.width(EbtDimens.Gap))
        } else if (icon != null) {
            Icon(icon, contentDescription = null, tint = EbtColors.Paper, modifier = Modifier.size(24.dp))
            Spacer(Modifier.width(EbtDimens.Gutter))
        }
        Column(Modifier.weight(1f)) {
            // Con letra grande caben menos palabras por renglon: uno mas evita cortar el nombre.
            val renglones = if (LocalDensity.current.fontScale > 1.15f) 3 else 2
            Text(title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, maxLines = renglones, overflow = TextOverflow.Ellipsis)
            if (!subtitle.isNullOrBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!meta.isNullOrBlank()) Text(meta, style = MaterialTheme.typography.bodySmall, color = EbtColors.Faint)
        }
        if (trailing != null) {
            Spacer(Modifier.width(EbtDimens.GapSmall))
            trailing()
        } else if (onClick != null) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
        }
    }
}

/** Linea entre dos `EbtRow` de la misma seccion. Sueltas no la llevan: cada una pinta la suya. */
@Composable
fun EbtRowDivider() {
    if (LocalEnSeccion.current) EbtDivider()
}

@Composable
fun EbtDivider(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().height(1.dp).background(EbtColors.Border))
}

// --------------------------------------------------------------- estados

@Composable
fun EbtLoading(message: String = "Cargando…", modifier: Modifier = Modifier) {
    Column(modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        CircularProgressIndicator(color = EbtColors.Silver, strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
        Spacer(Modifier.height(12.dp))
        Text(message, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted)
    }
}

@Composable
private fun EbtStateBlock(@DrawableRes art: Int?, icon: ImageVector, title: String, body: String?, actionLabel: String?, onAction: (() -> Unit)?, tone: EbtTone, modifier: Modifier) {
    Column(modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (art != null) Image(painterResource(art), contentDescription = null, modifier = Modifier.size(72.dp))
        else Icon(icon, contentDescription = null, tint = tone.fg(), modifier = Modifier.size(36.dp))
        Spacer(Modifier.height(16.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, textAlign = TextAlign.Center)
        if (!body.isNullOrBlank()) {
            Spacer(Modifier.height(6.dp))
            Text(body, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, textAlign = TextAlign.Center)
        }
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(16.dp))
            EbtSecondaryButton(actionLabel, onClick = onAction)
        }
    }
}

@Composable
fun EbtEmpty(title: String, body: String? = null, actionLabel: String? = null, onAction: (() -> Unit)? = null, modifier: Modifier = Modifier, @DrawableRes art: Int = R.drawable.mod_buscar) =
    EbtStateBlock(art, Icons.Outlined.Inbox, title, body, actionLabel, onAction, EbtTone.Neutral, modifier)

@Composable
fun EbtError(message: String, onRetry: (() -> Unit)? = null, modifier: Modifier = Modifier) =
    EbtStateBlock(null, Icons.Outlined.ErrorOutline, "Algo falló", message, if (onRetry != null) "Reintentar" else null, onRetry, EbtTone.Danger, modifier)

@Composable
fun EbtForbidden(what: String = "esta sección", modifier: Modifier = Modifier) =
    EbtStateBlock(null, Icons.Outlined.Lock, "Sin permiso", "Tu cuenta no puede ver $what. Pídele acceso a quien administra el evento.", null, null, EbtTone.Warning, modifier)

@Composable
fun EbtOffline(pending: Int = 0, onRetry: (() -> Unit)? = null, modifier: Modifier = Modifier) =
    EbtStateBlock(
        null, Icons.Outlined.CloudOff, "Sin conexión",
        if (pending > 0) "Hay $pending operaciones guardadas que se enviarán al volver la red." else "Los datos se cargarán cuando vuelva la red.",
        if (onRetry != null) "Reintentar" else null, onRetry, EbtTone.Warning, modifier,
    )

// --------------------------------------------------------------- acciones

@Composable
fun EbtPrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, loading: Boolean = false) {
    val shape = RoundedCornerShape(EbtDimens.RadiusPill)
    val activo = enabled && !loading
    Button(
        onClick = onClick,
        modifier = modifier.heightIn(min = EbtDimens.Touch).then(if (activo) Modifier.background(EbtColors.Cta, shape) else Modifier),
        enabled = activo,
        shape = shape,
        colors = ButtonDefaults.buttonColors(
            containerColor = Color.Transparent, contentColor = Color.White,
            disabledContainerColor = EbtColors.SurfaceHigh, disabledContentColor = EbtColors.Faint,
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(18.dp), color = EbtColors.Paper, strokeWidth = 2.dp)
        } else {
            Text(text, style = MaterialTheme.typography.titleSmall)
        }
    }
}

@Composable
fun EbtSecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, icon: ImageVector? = null) =
    BotonPlano(text, onClick, modifier, enabled, icon, EbtColors.Paper)

@Composable
fun EbtDangerButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) =
    BotonPlano(text, onClick, modifier, enabled, null, EbtColors.Danger)

@Composable
private fun BotonPlano(text: String, onClick: () -> Unit, modifier: Modifier, enabled: Boolean, icon: ImageVector?, tinta: Color) {
    Button(
        onClick = onClick,
        modifier = modifier.heightIn(min = EbtDimens.Touch),
        enabled = enabled,
        shape = RoundedCornerShape(EbtDimens.RadiusPill),
        colors = ButtonDefaults.buttonColors(
            containerColor = EbtColors.SurfaceHigh, contentColor = tinta,
            disabledContainerColor = EbtColors.SurfaceHigh, disabledContentColor = EbtColors.Faint,
        ),
        elevation = null,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(EbtDimens.GapSmall))
        }
        Text(text, style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
    }
}

@Composable
fun EbtTextButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, color: Color = EbtColors.Enlace) {
    TextButton(onClick = onClick, modifier = modifier) { Text(text, style = MaterialTheme.typography.titleSmall, color = color) }
}

// --------------------------------------------------------------- formularios

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EbtTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier.fillMaxWidth(),
    error: String? = null,
    hint: String? = null,
    singleLine: Boolean = true,
    password: Boolean = false,
    enabled: Boolean = true,
    keyboardType: KeyboardType = KeyboardType.Text,
    imeAction: ImeAction = ImeAction.Next,
    onImeAction: (() -> Unit)? = null,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
    /** Folio o codigo de boleto: mayusculas y sin que el teclado lo corrija. */
    esCodigo: Boolean = false,
) {
    val teclado = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        modifier = modifier,
        singleLine = singleLine,
        enabled = enabled,
        isError = error != null,
        supportingText = when {
            error != null -> ({ Text(error, color = EbtColors.Danger) })
            hint != null -> ({ Text(hint, color = EbtColors.Faint) })
            else -> null
        },
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(
            capitalization = if (esCodigo) KeyboardCapitalization.Characters else if (keyboardType == KeyboardType.Text) KeyboardCapitalization.Sentences else KeyboardCapitalization.None,
            autoCorrectEnabled = !esCodigo && keyboardType == KeyboardType.Text,
            keyboardType = keyboardType, imeAction = imeAction,
        ),
        keyboardActions = KeyboardActions(
            onNext = { onImeAction?.invoke() ?: focus.moveFocus(androidx.compose.ui.focus.FocusDirection.Down) },
            onDone = { onImeAction?.invoke() ?: focus.clearFocus() },
            // Sin clearFocus: con teclado fisico el foco saltaba a otro boton y el mismo Enter lo pulsaba.
            onSearch = { teclado?.hide(); onImeAction?.invoke() },
            onGo = { teclado?.hide(); onImeAction?.invoke() },
            onSend = { onImeAction?.invoke() },
        ),
        leadingIcon = leading,
        trailingIcon = trailing,
        shape = RoundedCornerShape(EbtDimens.RadiusSmall),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = EbtColors.Silver,
            unfocusedBorderColor = EbtColors.BorderStrong,
            cursorColor = EbtColors.Silver,
            focusedLabelColor = EbtColors.Silver,
            unfocusedLabelColor = EbtColors.Muted,
            focusedTextColor = EbtColors.Paper,
            unfocusedTextColor = EbtColors.Paper,
            focusedContainerColor = Color.Transparent,
            unfocusedContainerColor = Color.Transparent,
        ),
    )
}

/** Aviso fino de red o sincronizacion. Solo sale cuando hay algo que atender. */
@Composable
fun EbtSyncBar(text: String, tone: EbtTone, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) {
    val m = if (onClick != null) modifier.clickable(onClick = onClick).heightIn(min = EbtDimens.Touch) else modifier
    Row(
        m.fillMaxWidth().background(tone.bg()).padding(horizontal = EbtDimens.Gutter, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        EbtStatusDot(tone)
        Text(text, style = MaterialTheme.typography.labelMedium, color = tone.fg())
    }
}

/** Marca: el boleto de ExperienceBT, siempre sobre negro para que la plata se vea igual en claro y en oscuro. */
@Composable
fun EbtMark(size: Dp = 40.dp, modifier: Modifier = Modifier) {
    Image(
        painterResource(R.drawable.ebt_marca),
        contentDescription = null,
        modifier = modifier.size(size).clip(RoundedCornerShape(size * 0.225f)),
    )
}

/** El único interruptor de la app: verde encendido y, apagado, con contorno que sí se distingue del fondo. */
@Composable
fun EbtSwitch(checked: Boolean, onCheckedChange: ((Boolean) -> Unit)?, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        modifier = modifier,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            checkedThumbColor = EbtColors.Ink,
            checkedTrackColor = EbtColors.Success,
            checkedBorderColor = EbtColors.Success,
            uncheckedThumbColor = EbtColors.Muted,
            uncheckedTrackColor = EbtColors.SurfaceHigh,
            uncheckedBorderColor = EbtColors.Muted,
        ),
    )
}
