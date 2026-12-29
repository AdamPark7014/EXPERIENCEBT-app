package mx.experiencebt.boletos.ui.wallet

import mx.experiencebt.boletos.data.Situacion
import androidx.compose.material.icons.outlined.EventBusy
import mx.experiencebt.boletos.ui.components.IconosSistema
import mx.experiencebt.boletos.ui.components.linea
import androidx.compose.foundation.background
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
import mx.experiencebt.boletos.ui.components.BotonRedondo
import mx.experiencebt.boletos.ui.components.Modulo
import mx.experiencebt.boletos.ui.components.TopeLetra
import mx.experiencebt.boletos.ui.components.fechaSinRomper
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.ui.semantics.semantics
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
import mx.experiencebt.boletos.ui.components.pesos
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
    IconosSistema()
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
                Column(Modifier.fillMaxWidth().padding(top = Medidas.s)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        FondoEvento(o, Modifier.size(if (grande) 64.dp else 84.dp).clip(RoundedCornerShape(Medidas.radioTarjeta)))
                        Spacer(Modifier.width(Medidas.m))
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(d?.eventoTitulo ?: o.titulo, style = MaterialTheme.typography.titleLarge, color = p.texto, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            val cuando = d?.eventoInicia ?: o.iniciaEn
                            if (cuando != null) Text(fechaSinRomper(if (o.variosDias) o.fechas else o.reloj.diaYHora(cuando)), style = MaterialTheme.typography.bodyMedium, color = p.apagado)
                            if (!grande) PastillaSituacion(o)
                        }
                    }
                    if (grande) {
                        Spacer(Modifier.height(Medidas.s))
                        PastillaSituacion(o)
                    }
                }
                if (d != null && fallo != null && o.detalleEn > 0) {
                    Text(
                        "Actualizado ${haceTiempo(o.detalleEn)}" + if (fallo.sinRed) " · sin señal" else "",
                        style = MaterialTheme.typography.bodyMedium, color = p.apagado,
                    )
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

                if (o.situacion(System.currentTimeMillis()) == Situacion.EVENTO_CANCELADO) {
                    Franja(Icons.Outlined.EventBusy, "Tu evento se canceló", texto = o.textoCancelado(::pesos))
                }

                // Lugares: uno por acceso, con su estado real (listo, usado o enviado a otra persona).
                val pases = o.pases?.pases.orEmpty()
                if (o.pagada && pases.isNotEmpty()) {
                    val ahora = System.currentTimeMillis()
                    Column(Modifier.fillMaxWidth()) {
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

                if (d != null) {
                    Divisor()
                    Recibo(d, if (o.pagada) "Total pagado" else "Total")
                }

                Column(Modifier.fillMaxWidth().padding(top = Medidas.s)) {
                    Divisor(Modifier.padding(bottom = Medidas.s))
                    Renglon("Folio", o.publicId, alCopiar = copiar)
                    (d?.creadaEn ?: o.creadaEn?.let(java.time.Instant::ofEpochMilli))?.let { Renglon("Comprada", fechaRecibo(it)) }
                    d?.nombre?.takeIf { it.isNotBlank() }?.let { Renglon("A nombre de", it) }
                    d?.correo?.takeIf { it.isNotBlank() }?.let { Renglon("Correo", it) }
                    d?.metodoTexto?.let { Renglon("Pago", it) }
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

                Grupo(Modifier.padding(top = Medidas.s), encabezado = "Ayuda con esta compra") {
                    FilasContacto(modelo.catalogoApp, o.publicId)
                }
            }
        }
    }
}

/** Un lugar de la compra: «VIP · Fila C · Asiento 7», su estado y, si ya se puede, el botón «QR». */
@Composable
private fun FilaLugar(titulo: String, subtitulo: String, modulo: Modulo, pendiente: Boolean, alQr: (() -> Unit)?) {
    val p = LocalPaleta.current
    TopeLetra(1.3f) {
        Row(Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(vertical = Medidas.s), verticalAlignment = Alignment.CenterVertically) {
            Icon(modulo.linea, null, tint = p.texto, modifier = Modifier.size(24.dp))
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

/** Un dato de la compra en una línea: etiqueta a la izquierda y valor a la derecha. Con letra muy grande, uno sobre otro. */
@Composable
private fun Renglon(etiqueta: String, valor: String, alCopiar: (() -> Unit)? = null) {
    val p = LocalPaleta.current
    val toque = if (alCopiar == null) Modifier else {
        Modifier.clickable(role = Role.Button, onClickLabel = "Copiar ${etiqueta.lowercase()}", onClick = alCopiar)
    }
    val base = Modifier.fillMaxWidth().then(toque).heightIn(min = if (alCopiar == null) 40.dp else 48.dp)
        .padding(vertical = Medidas.s).semantics(mergeDescendants = true) { }
    val copia: @Composable () -> Unit = {
        if (alCopiar != null) {
            Icon(Icons.Outlined.ContentCopy, null, tint = p.apagado, modifier = Modifier.padding(start = Medidas.s).size(18.dp))
        }
    }
    if (LocalDensity.current.fontScale >= 1.6f) {
        Column(base) {
            Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(valor, style = MaterialTheme.typography.bodyLarge, color = p.texto, modifier = Modifier.weight(1f, fill = false))
                copia()
            }
        }
    } else {
        Row(base, verticalAlignment = Alignment.CenterVertically) {
            Text(etiqueta, style = MaterialTheme.typography.bodyMedium, color = p.apagado)
            Spacer(Modifier.width(Medidas.l))
            Text(valor, style = MaterialTheme.typography.bodyLarge, color = p.texto, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
            copia()
        }
    }
}

/** El recibo: cada boleto, los cargos y, al final y en grande, el total. */
@Composable
private fun Recibo(d: DetalleOrden, total: String) {
    val p = LocalPaleta.current
    Column(Modifier.fillMaxWidth()) {
        d.lineas.forEach { l -> Renglon("${l.nombre} × ${l.cantidad}", pesos(l.precioUnitario * l.cantidad)) }
        if (d.cargos > 0.004) Renglon("Cargo por servicio", pesos(d.cargos))
        if (d.iva > 0.004) Renglon("IVA", pesos(d.iva))
        if (d.descuento > 0.004) Renglon("Descuento", "−" + pesos(d.descuento))
        Row(
            Modifier.fillMaxWidth().padding(top = Medidas.s).semantics(mergeDescendants = true) { },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(total, style = MaterialTheme.typography.titleMedium, color = p.texto, modifier = Modifier.weight(1f))
            TopeLetra(1.3f) { Text(pesos(d.total), style = MaterialTheme.typography.headlineLarge, color = p.texto, maxLines = 1) }
        }
        if (d.devuelto > 0.004) Renglon("Ya devuelto", "−" + pesos(d.devuelto))
    }
}

/** Pastilla del estado de la orden (la misma de la tarjeta de la cartera). */
@Composable
internal fun PastillaSituacion(o: OrdenGuardada) {
    val (texto, icono, tono) = pastillaDe(o, System.currentTimeMillis())
    Pastilla(texto, icono = icono, tono = tono)
}
