package mx.experiencebt.boletos.ui.wallet

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import mx.experiencebt.boletos.data.cliente.Fechas
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.Etiqueta
import mx.experiencebt.boletos.ui.components.Icono3D
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import mx.experiencebt.boletos.ui.components.superficie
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
import androidx.compose.ui.platform.LocalDensity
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
@Composable
fun PantallaDetalle(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, recuperar: () -> Unit, abrirQr: (() -> Unit)? = null) {
    ConClienteApp(modelo) { PantallaDetalleContenido(modelo, o, cerrar, recuperar, abrirQr) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PantallaDetalleContenido(modelo: AppModelo, o: OrdenGuardada, cerrar: () -> Unit, recuperar: () -> Unit, abrirQr: (() -> Unit)?) {
    val p = LocalPaleta.current
    val ctx = LocalContext.current
    val fallos by modelo.falloDetalle.collectAsStateWithLifecycle()
    val fallo = fallos[o.publicId]
    val buzon by modelo.buzon.collectAsStateWithLifecycle()
    val d = o.detalle
    LaunchedEffect(o.publicId) { modelo.verDetalle(o.publicId) }
    val copiar = {
        Acciones.copiar(ctx, "Folio", o.publicId)
        modelo.avisar("Folio copiado")
    }

    Box(Modifier.fillMaxSize().background(p.fondo).pointerInput(Unit) { detectTapGestures { } }) {
        Column(
            Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().verticalScroll(rememberScrollState()),
        ) {
            TopeLetra(1.3f) {
                Row(Modifier.fillMaxWidth().height(64.dp).padding(horizontal = Medidas.margen), verticalAlignment = Alignment.CenterVertically) {
                    BotonRedondo(Icons.AutoMirrored.Outlined.ArrowBack, "Volver", cerrar)
                    Text(
                        "Tu compra", style = MaterialTheme.typography.titleMedium, color = p.texto, textAlign = TextAlign.Center,
                        modifier = Modifier.weight(1f).semantics { heading() },
                    )
                    Spacer(Modifier.width(48.dp))
                }
            }
            Column(
                Modifier.align(Alignment.CenterHorizontally).widthIn(max = 640.dp).fillMaxWidth()
                    .padding(horizontal = Medidas.margen).padding(bottom = Medidas.xxl),
                verticalArrangement = Arrangement.spacedBy(Medidas.m),
            ) {
                // Resumen: foto, nombre, fecha y el estado de la compra.
                val grande = LocalDensity.current.fontScale >= 1.4f
                Column(Modifier.fillMaxWidth().superficie(22.dp).padding(Medidas.m)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        FondoEvento(o, Modifier.size(if (grande) 64.dp else 84.dp).clip(RoundedCornerShape(18.dp)))
                        Spacer(Modifier.width(Medidas.m))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(d?.eventoTitulo ?: o.titulo, style = MaterialTheme.typography.titleLarge, color = p.texto, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            val cuando = d?.eventoInicia ?: o.iniciaEn
                            if (cuando != null) Text(fechaSinRomper(Fechas.diaYHora(cuando)), style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            if (!grande) PastillaSituacion(o)
                        }
                    }
                    if (grande) {
                        Spacer(Modifier.height(Medidas.s))
                        PastillaSituacion(o)
                    }
                }
                val fecha = (d?.creadaEn ?: o.creadaEn?.let(java.time.Instant::ofEpochMilli))
                if (fecha != null || (d != null && fallo != null && o.detalleEn > 0)) {
                    Column(Modifier.padding(horizontal = Medidas.xs)) {
                        if (fecha != null) Text("Comprada el ${fechaRecibo(fecha)}", style = Dato.chico, color = p.apagado)
                        if (d != null && fallo != null && o.detalleEn > 0) {
                            Text(
                                "Actualizado ${haceTiempo(o.detalleEn)}" + if (fallo.sinRed) " · sin señal" else "",
                                style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                            )
                        }
                    }
                }

                when {
                    o.enlaceVencido || fallo?.llaveVencida == true -> {
                        Franja(
                            Icons.Outlined.LinkOff, "Enlace vencido",
                            texto = "Vuelve a abrir el enlace «Ver mis boletos» de tu correo para actualizar esta compra.",
                        )
                        Fila("Recuperar mis boletos", chevron = true, onClick = recuperar)
                    }
                    d == null && fallo?.status == 404 ->
                        Franja(Icons.Outlined.SearchOff, "No encontramos esta compra", texto = "Revisa que el enlace del correo sea el de esta compra.")
                    d == null && fallo != null ->
                        Franja(Icons.Outlined.CloudOff, "Conéctate para ver el recibo", texto = "Lo descargamos una vez y después se ve sin señal.")
                }

                // Lugares: uno por acceso, con su estado real (listo, usado o enviado a otra persona).
                val pases = o.pases?.pases.orEmpty()
                if (o.pagada && pases.isNotEmpty()) {
                    val ahora = System.currentTimeMillis()
                    Column(Modifier.fillMaxWidth().superficie(22.dp)) {
                        pases.forEachIndexed { i, pase ->
                            val enviado = buzon.enviadas.firstOrNull { it.ticketId == pase.ticketId && it.pendiente(ahora) }
                            if (i > 0) Divisor()
                            FilaLugar(
                                titulo = pase.lugar ?: "Entrada general",
                                subtitulo = when {
                                    enviado != null -> "Enviado a ${enviado.correo}, falta que acepte"
                                    pase.usado -> "Ya se usó"
                                    pases.size > 1 -> "Boleto ${i + 1} de ${pases.size}"
                                    else -> "Listo para entrar"
                                },
                                modulo = if (pase.section != null || pase.row != null || pase.seatNumber != null) Modulo.Asiento else Modulo.Boletos,
                                pendiente = enviado != null,
                                alQr = if (enviado == null && !pase.usado && o.qrListo) abrirQr else null,
                            )
                        }
                    }
                }

                // Total pagado.
                if (d != null) {
                    Row(Modifier.fillMaxWidth().superficie(22.dp).padding(horizontal = Medidas.l, vertical = Medidas.m), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Etiqueta("Total pagado")
                            Text(pesos(d.total), style = MaterialTheme.typography.headlineMedium, color = p.texto)
                        }
                    }
                }

                val destino = listOfNotNull(d?.sede, d?.direccion ?: d?.ciudad).joinToString(", ").takeIf { it.isNotBlank() }
                if (destino != null) {
                    Grupo(Modifier.padding(top = Medidas.s), encabezado = "El día del evento") {
                        Fila(
                            "Cómo llegar", icono = Icons.Outlined.Place, subtitulo = destino, chevron = true,
                            onClick = { Acciones.abrirMapa(ctx, destino) },
                        )
                    }
                }

                Grupo(Modifier.padding(top = Medidas.s), encabezado = "Compra") {
                    FilaFolio(o.publicId, alCopiar = copiar)
                    d?.nombre?.let { Fila("A nombre de", subtitulo = it, divisor = true) }
                    d?.correo?.let { Fila("Correo", subtitulo = it, divisor = true) }
                    d?.metodoTexto?.let { Fila("Método de pago", dato = it, divisor = true) }
                }

                if (d != null) {
                    Grupo(Modifier.padding(top = Medidas.s), encabezado = "Recibo") { Importes(d) }
                }

                Grupo(Modifier.padding(top = Medidas.s), encabezado = "Ayuda con esta compra") {
                    FilasContacto(modelo.catalogoApp, o.publicId)
                    Fila("Copiar folio", icono = Icons.Outlined.ContentCopy, divisor = true, onClick = copiar)
                }
            }
        }
    }
}

/** Un lugar de la compra: ícono 3D, «VIP · Fila C · Asiento 7», su estado y, si ya se puede, el botón «QR». */
@Composable
private fun FilaLugar(titulo: String, subtitulo: String, modulo: Modulo, pendiente: Boolean, alQr: (() -> Unit)?) {
    val p = LocalPaleta.current
    TopeLetra(1.3f) {
        Row(Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(horizontal = Medidas.m, vertical = Medidas.s), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(p.superficie2), contentAlignment = Alignment.Center) {
                Icono3D(modulo, lado = 38.dp)
            }
            Spacer(Modifier.width(Medidas.m))
            Column(Modifier.weight(1f)) {
                Text(titulo, style = MaterialTheme.typography.titleMedium, color = p.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(subtitulo, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            }
            if (pendiente) {
                Icon(Icons.Outlined.Schedule, "Esperando que acepte", tint = p.aviso, modifier = Modifier.padding(start = Medidas.s).size(24.dp))
            } else if (alQr != null) {
                Spacer(Modifier.width(Medidas.s))
                Box(
                    Modifier.heightIn(min = 44.dp).widthIn(min = 56.dp).clip(CircleShape).background(p.superficie2)
                        .clickable(role = Role.Button, onClickLabel = "Abrir el código QR", onClick = alQr),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("QR", style = MaterialTheme.typography.labelLarge, color = p.texto, modifier = Modifier.padding(horizontal = 16.dp))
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
}

/** Pastilla del estado de la orden (la misma de la tarjeta de la cartera). */
@Composable
internal fun PastillaSituacion(o: OrdenGuardada) {
    val (texto, icono, tono) = pastillaDe(o, System.currentTimeMillis())
    Pastilla(texto, icono = icono, tono = tono)
}
