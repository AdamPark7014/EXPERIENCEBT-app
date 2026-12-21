package mx.experiencebt.boletos.ui.wallet

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.LinkOff
import androidx.compose.material.icons.outlined.SearchOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import mx.experiencebt.boletos.data.DetalleOrden
import mx.experiencebt.boletos.data.OrdenGuardada
import mx.experiencebt.boletos.ui.AppModelo
import mx.experiencebt.boletos.ui.components.Divisor
import mx.experiencebt.boletos.ui.components.Fila
import mx.experiencebt.boletos.ui.components.FilasContacto
import mx.experiencebt.boletos.ui.components.Franja
import mx.experiencebt.boletos.ui.components.Grupo
import mx.experiencebt.boletos.ui.components.Pastilla
import mx.experiencebt.boletos.ui.components.TituloGrande
import mx.experiencebt.boletos.ui.components.pesos
import mx.experiencebt.boletos.ui.theme.Dato
import mx.experiencebt.boletos.ui.theme.LocalPaleta
import mx.experiencebt.boletos.ui.theme.Medidas
import mx.experiencebt.boletos.ui.util.Acciones

/**
 * Detalle de la compra (recibo, ronda 8 §4.5): estado, folio, a nombre de quién, método de pago, accesos con cargos e
 * IVA, y ayuda. Se lee de la copia guardada (funciona sin señal: «Actualizado hace 3 h») y se refresca al abrir.
 * Nunca enseña los códigos fijos de los boletos ni la llave de la orden.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PantallaDetalle(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, recuperar: () -> Unit) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val fallos by modelo.falloDetalle.collectAsStateWithLifecycle()
    val fallo = fallos[o.publicId]
    val d = o.detalle
    LaunchedEffect(o.publicId) { modelo.verDetalle(o.publicId) }
    val copiar = {
        Acciones.copiar(ctx, "Folio", o.publicId)
        modelo.avisar("Folio copiado")
    }

    Box(Modifier.fillMaxSize().background(p.fondo)) {
        Column(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState()),
        ) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = Medidas.xs), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = cerrar, modifier = Modifier.semantics { contentDescription = "Volver" }) {
                    Icon(Icons.AutoMirrored.Outlined.ArrowBack, null, tint = p.texto)
                }
            }
            Column(
                Modifier.align(Alignment.CenterHorizontally).widthIn(max = 640.dp).fillMaxWidth()
                    .padding(horizontal = Medidas.margen).padding(bottom = Medidas.xxl),
            ) {
                TituloGrande("Detalle de la compra", subtitulo = d?.eventoTitulo ?: o.titulo)

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(Medidas.s), verticalArrangement = Arrangement.spacedBy(Medidas.xs),
                ) {
                    PastillaSituacion(o)
                    val fecha = (d?.creadaEn ?: o.creadaEn?.let(java.time.Instant::ofEpochMilli))
                    if (fecha != null) {
                        Text("Comprada el ${fechaRecibo(fecha)}", style = Dato.chico, color = p.apagado)
                    }
                }
                if (d != null && fallo != null && o.detalleEn > 0) {
                    Spacer(Modifier.height(Medidas.s))
                    Text(
                        "Actualizado ${haceTiempo(o.detalleEn)}" + if (fallo.sinRed) " · sin señal" else "",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
                }
                Spacer(Modifier.height(Medidas.xl))

                when {
                    o.enlaceVencido || fallo?.llaveVencida == true -> {
                        Franja(
                            Icons.Outlined.LinkOff, "Enlace vencido",
                            texto = "Vuelve a abrir el enlace «Ver mis boletos» de tu correo para actualizar esta compra.",
                        )
                        Spacer(Modifier.height(Medidas.s))
                        Fila("Recuperar mis boletos", chevron = true, onClick = recuperar)
                        Spacer(Modifier.height(Medidas.l))
                    }
                    d == null && fallo?.status == 404 -> {
                        Franja(Icons.Outlined.SearchOff, "No encontramos esta compra", texto = "Revisa que el enlace del correo sea el de esta compra.")
                        Spacer(Modifier.height(Medidas.l))
                    }
                    d == null && fallo != null -> {
                        Franja(Icons.Outlined.CloudOff, "Conéctate para ver el recibo", texto = "Lo descargamos una vez y después se ve sin señal.")
                        Spacer(Modifier.height(Medidas.l))
                    }
                }

                Grupo(encabezado = "Compra") {
                    FilaFolio(o.publicId, alCopiar = copiar)
                    d?.nombre?.let { Fila("A nombre de", subtitulo = it, divisor = true) }
                    d?.correo?.let { Fila("Correo", subtitulo = it, divisor = true) }
                    d?.metodoTexto?.let { Fila("Método de pago", dato = it, divisor = true) }
                }

                if (d != null) {
                    Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Accesos") { Importes(d) }
                }

                Grupo(Modifier.padding(top = Medidas.xl), encabezado = "Ayuda con esta compra") {
                    FilasContacto(modelo.catalogo, o.publicId)
                    Fila("Copiar folio", icono = Icons.Outlined.ContentCopy, divisor = true, onClick = copiar)
                }
            }
        }
    }
}

/** Folio en mono; tocarlo o dejarlo presionado lo copia. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FilaFolio(folio: String, alCopiar: () -> Unit) {
    val p = LocalPaleta.current
    Row(
        Modifier
            .fillMaxWidth()
            .combinedClickable(role = Role.Button, onClickLabel = "Copiar folio", onLongClickLabel = "Copiar folio", onLongClick = alCopiar, onClick = alCopiar)
            .heightIn(min = 56.dp)
            .padding(horizontal = Medidas.l, vertical = Medidas.m),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Folio", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
        Text(folio, style = Dato.normal, color = p.texto)
    }
}

/** Renglones del recibo: cada acceso, cargos, IVA, descuento y el total en mono negrita. */
@Composable
private fun Importes(d: DetalleOrden) {
    val p = LocalPaleta.current
    d.lineas.forEachIndexed { i, l ->
        Fila(
            "${l.nombre} × ${l.cantidad}", subtitulo = "${pesos(l.precioUnitario)} c/u",
            dato = pesos(l.precioUnitario * l.cantidad), divisor = i > 0,
        )
    }
    if (d.cargos > 0.004) Fila("Cargo por servicio", dato = pesos(d.cargos), divisor = true)
    if (d.iva > 0.004) Fila("IVA", dato = pesos(d.iva), divisor = true)
    if (d.descuento > 0.004) Fila("Descuento", dato = "−" + pesos(d.descuento), divisor = true)
    Divisor()
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = Medidas.l, vertical = Medidas.m),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Total", style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
        Text(pesos(d.total), style = Dato.medio.copy(fontWeight = FontWeight.Bold), color = p.texto)
    }
}

/** Pastilla del estado de la orden (la misma de la tarjeta de la cartera). */
@Composable
internal fun PastillaSituacion(o: OrdenGuardada) {
    val (texto, icono, tono) = pastillaDe(o, System.currentTimeMillis())
    Pastilla(texto, icono = icono, tono = tono)
}
