package mx.experiencebt.mobile.ui.components

import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.selectable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.CompositionLocalProvider
import mx.experiencebt.mobile.R
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Shape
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
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material3.OutlinedButton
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

/** Dentro de una tarjeta las filas van juntas, separadas por una linea. */
private val LocalEnTarjeta = compositionLocalOf { false }

/** Una fila suelta sobre el fondo se pierde: fuera de una tarjeta, cada una lleva la suya. */
private val filaSuelta: Boolean
    @Composable get() = !LocalEnTarjeta.current

/** Tarjeta: sombra suave en claro, filo fino en oscuro. */
fun Modifier.superficie(shape: Shape): Modifier = (
    if (EbtColors.oscuro) border(1.dp, EbtColors.Border, shape)
    else shadow(3.dp, shape, clip = false, ambientColor = Color.Black.copy(alpha = 0.07f), spotColor = Color.Black.copy(alpha = 0.12f))
    ).clip(shape).background(EbtColors.Surface)

@Composable
fun EbtCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    padding: androidx.compose.ui.unit.Dp = EbtDimens.Gutter,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(EbtDimens.Radius)
    val base = modifier.fillMaxWidth().superficie(shape)
    val clickable = if (onClick != null) base.clickable(onClick = onClick) else base
    CompositionLocalProvider(LocalEnTarjeta provides true) {
        Column(modifier = clickable.padding(padding), content = content)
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
    // Dentro de una tarjeta la cifra va suelta: caja dentro de caja solo mete ruido.
    if (LocalEnTarjeta.current) {
        Column(modifier.padding(vertical = 4.dp)) { Cifra(label, value, hint, tone) }
    } else {
        EbtCard(modifier = modifier) { Cifra(label, value, hint, tone) }
    }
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

/** Filtro de una fila de opciones. El elegido va lleno en plata: se tiene que ver de lejos cual esta puesto. */
@Composable
fun EbtFilterChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(EbtDimens.RadiusPill)
    Box(
        modifier
            .minimumInteractiveComponentSize()
            .heightIn(min = 34.dp)
            .clip(shape)
            .background(if (selected) EbtColors.Silver else EbtColors.Surface)
            .border(1.dp, if (selected) EbtColors.Silver else EbtColors.BorderStrong, shape)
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
    @DrawableRes art: Int? = null,
    /** Foto del evento a la izquierda; "" pinta el degradado de la marca. */
    foto: String? = null,
    trailing: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(EbtDimens.Radius)
    val marco = if (filaSuelta) {
        modifier.padding(horizontal = EbtDimens.Gutter, vertical = 5.dp).superficie(shape)
    } else {
        modifier
    }
    val base = marco.fillMaxWidth().heightIn(min = EbtDimens.Touch)
    val m = if (onClick != null) base.clickable(onClick = onClick) else base
    Row(m.padding(horizontal = EbtDimens.Gutter, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        if (foto != null) {
            EbtFotoEvento(foto, Modifier.size(56.dp).clip(RoundedCornerShape(EbtDimens.RadiusSmall)))
            Spacer(Modifier.width(EbtDimens.Gap))
        } else if (art != null) {
            Image(painterResource(art), contentDescription = null, modifier = Modifier.size(44.dp))
            Spacer(Modifier.width(EbtDimens.Gap))
        } else if (icon != null) {
            Box(
                Modifier.size(36.dp).background(EbtColors.SurfaceHigh, RoundedCornerShape(EbtDimens.RadiusSmall)),
                contentAlignment = Alignment.Center,
            ) { Icon(icon, contentDescription = null, tint = EbtColors.Silver, modifier = Modifier.size(20.dp)) }
            Spacer(Modifier.width(EbtDimens.Gap))
        }
        Column(Modifier.weight(1f)) {
            // Con letra grande caben menos palabras por renglon: uno mas evita cortar el nombre.
            val renglones = if (LocalDensity.current.fontScale > 1.15f) 3 else 2
            Text(title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper, maxLines = renglones, overflow = TextOverflow.Ellipsis)
            if (!subtitle.isNullOrBlank()) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!meta.isNullOrBlank()) Text(meta, style = MaterialTheme.typography.labelSmall, color = EbtColors.Faint)
        }
        if (trailing != null) {
            Spacer(Modifier.width(EbtDimens.GapSmall))
            trailing()
        } else if (onClick != null) {
            Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = EbtColors.Faint)
        }
    }
}

/** Linea entre dos `EbtRow` de la misma tarjeta. Sueltas no la llevan: cada una ya es una tarjeta. */
@Composable
fun EbtRowDivider() {
    if (!filaSuelta) EbtDivider()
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
private fun EbtStateBlock(icon: ImageVector, title: String, body: String?, actionLabel: String?, onAction: (() -> Unit)?, tone: EbtTone, modifier: Modifier) {
    Column(modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(56.dp).background(tone.bg(), CircleShape), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = null, tint = tone.fg(), modifier = Modifier.size(26.dp))
        }
        Spacer(Modifier.height(16.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, color = EbtColors.Paper)
        if (!body.isNullOrBlank()) {
            Spacer(Modifier.height(6.dp))
            Text(body, style = MaterialTheme.typography.bodySmall, color = EbtColors.Muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(16.dp))
            EbtSecondaryButton(actionLabel, onClick = onAction)
        }
    }
}

@Composable
fun EbtEmpty(title: String, body: String? = null, actionLabel: String? = null, onAction: (() -> Unit)? = null, modifier: Modifier = Modifier) =
    EbtStateBlock(Icons.Outlined.Inbox, title, body, actionLabel, onAction, EbtTone.Neutral, modifier)

@Composable
fun EbtError(message: String, onRetry: (() -> Unit)? = null, modifier: Modifier = Modifier) =
    EbtStateBlock(Icons.Outlined.ErrorOutline, "Algo falló", message, if (onRetry != null) "Reintentar" else null, onRetry, EbtTone.Danger, modifier)

@Composable
fun EbtForbidden(what: String = "esta sección", modifier: Modifier = Modifier) =
    EbtStateBlock(Icons.Outlined.Lock, "Sin permiso", "Tu cuenta no puede ver $what. Pídele acceso a quien administra el evento.", null, null, EbtTone.Warning, modifier)

@Composable
fun EbtOffline(pending: Int = 0, onRetry: (() -> Unit)? = null, modifier: Modifier = Modifier) =
    EbtStateBlock(
        Icons.Outlined.CloudOff, "Sin conexión",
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

/** La opcion elegida de un grupo (entrada o salida, este evento o todos). No es una accion: va en plata, no en verde. */
@Composable
fun EbtSelectedButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        modifier = modifier.heightIn(min = EbtDimens.Touch).semantics { selected = true },
        enabled = enabled,
        shape = RoundedCornerShape(EbtDimens.RadiusPill),
        colors = ButtonDefaults.buttonColors(
            containerColor = EbtColors.Silver, contentColor = EbtColors.Ink,
            disabledContainerColor = EbtColors.SurfaceHigh, disabledContentColor = EbtColors.Faint,
        ),
    ) { Text(text, style = MaterialTheme.typography.titleSmall) }
}

@Composable
fun EbtSecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, @DrawableRes art: Int? = null, compacto: Boolean = false) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.heightIn(min = EbtDimens.Touch),
        enabled = enabled,
        shape = RoundedCornerShape(EbtDimens.RadiusPill),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = EbtColors.Paper),
        contentPadding = if (compacto) androidx.compose.foundation.layout.PaddingValues(horizontal = 10.dp) else ButtonDefaults.ContentPadding,
        border = androidx.compose.foundation.BorderStroke(1.dp, EbtColors.BorderStrong),
    ) {
        if (art != null) {
            Image(painterResource(art), contentDescription = null, modifier = Modifier.size(26.dp))
            Spacer(Modifier.width(EbtDimens.GapSmall))
        }
        Text(text, style = MaterialTheme.typography.titleSmall, maxLines = if (compacto) 1 else Int.MAX_VALUE)
    }
}

@Composable
fun EbtDangerButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.heightIn(min = EbtDimens.Touch),
        enabled = enabled,
        shape = RoundedCornerShape(EbtDimens.RadiusPill),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = EbtColors.Danger),
        border = androidx.compose.foundation.BorderStroke(1.dp, EbtColors.Danger.copy(alpha = 0.5f)),
    ) { Text(text, style = MaterialTheme.typography.titleSmall) }
}

@Composable
fun EbtTextButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    TextButton(onClick = onClick, modifier = modifier) { Text(text, style = MaterialTheme.typography.titleSmall, color = EbtColors.Silver) }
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
) {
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
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = imeAction),
        keyboardActions = KeyboardActions(
            onNext = { onImeAction?.invoke() ?: focus.moveFocus(androidx.compose.ui.focus.FocusDirection.Down) },
            onDone = { onImeAction?.invoke() ?: focus.clearFocus() },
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
            focusedContainerColor = EbtColors.InkSoft,
            unfocusedContainerColor = EbtColors.InkSoft,
        ),
    )
}

/** Barra fina de estado de red / sincronizacion, siempre visible en operacion. */
@Composable
fun EbtSyncBar(text: String, tone: EbtTone, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) {
    val m = if (onClick != null) modifier.clickable(onClick = onClick) else modifier
    // Todo bien es lo normal: basta el punto verde. El color de fondo es para lo que hay que atender.
    val bien = tone == EbtTone.Success
    Row(
        m.fillMaxWidth().background(if (bien) EbtColors.Ink else tone.bg()).padding(horizontal = EbtDimens.Gutter, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        EbtStatusDot(tone)
        Text(text, style = MaterialTheme.typography.labelMedium, color = if (bien) EbtColors.Muted else tone.fg())
    }
}

/** Marca: el boleto de ExperienceBT, siempre sobre negro para que la plata se vea igual en claro y en oscuro. */
@Composable
fun EbtMark(size: androidx.compose.ui.unit.Dp = 40.dp, modifier: Modifier = Modifier) {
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
