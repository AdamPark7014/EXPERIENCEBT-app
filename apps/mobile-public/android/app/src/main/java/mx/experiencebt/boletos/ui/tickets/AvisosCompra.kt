package mx.experiencebt.boletos.ui.tickets

import mx.experiencebt.boletos.ui.components.superficie
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.TimerOff
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.HourglassTop
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.Compra
import mx.experiencebt.boletos.ui.components.BotonTexto
import mx.experiencebt.boletos.ui.components.HojaSimple
import mx.experiencebt.boletos.ui.components.TextoHoja
import mx.experiencebt.boletos.ui.components.TituloHoja
import mx.experiencebt.boletos.ui.components.Hapticos
import mx.experiencebt.boletos.ui.components.BotonPrimario
import mx.experiencebt.boletos.ui.components.IconoCirculo
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas

/** «Se liberaron tus boletos» (§2.3): el apartado venció sin pagar. */
@Composable
internal fun ApartadoVencido(modelo: AppModelo) {
    HojaSimple(onCerrar = modelo::cerrarVencido) {
        IconoCirculo(Icons.Outlined.TimerOff, lado = 64.dp)
        Spacer(Modifier.height(Medidas.l))
        TituloHoja("Se liberaron tus boletos")
        Spacer(Modifier.height(Medidas.s))
        TextoHoja("Pasó el tiempo del apartado y los boletos volvieron a la venta. Puedes intentarlo de nuevo; no se hizo ningún cargo.")
        Spacer(Modifier.height(Medidas.xl))
        BotonPrimario("Volver a intentarlo", onClick = modelo::reintentarApartado, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(Medidas.s))
        BotonTexto("Cerrar", onClick = modelo::cerrarVencido, modifier = Modifier.fillMaxWidth())
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun EstadoCompra(compra: Compra, modelo: AppModelo, verBoleto: (String) -> Unit) {
    val p = LocalPaleta.current
    val vista = LocalView.current
    // Háptico de éxito al confirmar la compra.
    LaunchedEffect(compra is Compra.Lista) {
        if (compra is Compra.Lista) Hapticos.exito(vista)
    }
    if (compra is Compra.TotalCambio) {
        ModalBottomSheet(onDismissRequest = modelo::rechazarTotal, containerColor = p.superficie, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            Column(
                Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                IconoCirculo(Icons.Outlined.ErrorOutline, lado = 64.dp, tinta = p.aviso)
                Spacer(Modifier.height(Medidas.l))
                Text(
                    if (compra.pendiente != null) "Tienes esta compra sin pagar" else if (compra.habiaTotal) "El total cambió a ${pesos(compra.total)}" else "Tu total es ${pesos(compra.total)}",
                    style = MaterialTheme.typography.headlineSmall, color = p.texto,
                    textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() },
                )
                Spacer(Modifier.height(Medidas.s))
                Text(
                    if (compra.pendiente != null) {
                        compra.pendiente
                    } else if (compra.habiaTotal) {
                        "El total final de tu compra, con cargos e impuestos, es distinto al que te mostramos. Revisa antes de pagar."
                    } else {
                        "Es el total final de tu compra, con cargos e impuestos. Revísalo antes de pagar."
                    },
                    style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(Medidas.xl))
                BotonPrimario(if (compra.pendiente != null) "Terminar mi pago" else "Pagar ${pesos(compra.total)}", onClick = modelo::aceptarTotal, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(Medidas.s))
                BotonTexto("Cancelar", onClick = modelo::rechazarTotal, modifier = Modifier.fillMaxWidth())
            }
        }
        return
    }
    val visible = compra is Compra.Revisando || compra is Compra.Pendiente || compra is Compra.Lista || compra is Compra.Fallo
    if (!visible) return
    ModalBottomSheet(onDismissRequest = { if (compra !is Compra.Revisando) modelo.terminarCompra() }, containerColor = p.superficie, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = Medidas.margen).navigationBarsPadding().padding(bottom = Medidas.l),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            val (icono, color, titulo, texto) = when (compra) {
                is Compra.Revisando -> Cuatro(Icons.Outlined.HourglassTop, p.texto, "Confirmando tu pago", "Esto toma unos segundos. No cierres la app.")
                is Compra.Pendiente -> Cuatro(Icons.Outlined.Schedule, p.aviso, "Pago en revisión", "El banco aún no confirma. Tu boleto aparecerá en Mis boletos en cuanto se acredite.")
                is Compra.Lista -> Cuatro(Icons.Outlined.CheckCircle, p.exito, "¡Listo, ya tienes tus boletos!", "Tus QR quedan guardados en este equipo y funcionan sin señal.")
                is Compra.Fallo -> Cuatro(Icons.Outlined.ErrorOutline, p.error, "No se completó la compra", compra.mensaje)
                else -> return@Column
            }
            IconoCirculo(icono, lado = 64.dp, tinta = color)
            Spacer(Modifier.height(Medidas.l))
            Text(titulo, style = MaterialTheme.typography.headlineSmall, color = p.texto, textAlign = TextAlign.Center)
            Spacer(Modifier.height(Medidas.s))
            Text(texto, style = MaterialTheme.typography.bodyLarge, color = p.apagado, textAlign = TextAlign.Center)
            Spacer(Modifier.height(Medidas.xl))
            AnimatedVisibility(compra !is Compra.Revisando) {
                BotonPrimario(
                    when (compra) {
                        is Compra.Lista -> "Ver mis boletos"
                        is Compra.Pendiente -> "Revisar de nuevo"
                        else -> "Entendido"
                    },
                    onClick = {
                        when (compra) {
                            is Compra.Lista -> { modelo.terminarCompra(); verBoleto(compra.publicId) }
                            is Compra.Pendiente -> modelo.revisar(compra.publicId)
                            else -> modelo.terminarCompra()
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

private data class Cuatro(val icono: ImageVector, val color: Color, val titulo: String, val texto: String)
