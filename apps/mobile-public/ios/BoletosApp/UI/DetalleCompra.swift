import SwiftUI
import UIKit

/// «Tu compra»: resumen con la foto del evento y su estado, los boletos de la compra (con «QR» o su estado de envío),
/// el recibo con el total en grande, los datos de la compra y, juntas al final, las acciones: cómo llegar, calendario
/// (solo con datos reales) y ayuda. Se abre desde el boleto («Compra») y desde el menú «…» de Mis boletos. Sin señal enseña la
/// última copia guardada.
struct DetalleCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    @Environment(\.openURL) private var abrirURL
    let publicId: String
    @State private var mensaje: String?
    @State private var transferir = false
    @State private var agendar = false

    var body: some View {
        let orden = modelo.ordenes.first { $0.publicId == publicId }
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                barra(orden)
                if let orden {
                    // Con letra gigante estas filas partían el folio y la fecha: crecen hasta donde aún se leen enteras.
                    resumen(orden).dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    boletos(orden).dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                    if let d = orden.detalle {
                        recibo(orden, d)
                        compra(orden, d)
                    } else {
                        sinDetalle(orden)
                    }
                    if orden.situacion() == .eventoCancelado {
                        FranjaInfo(icono: "calendar.badge.exclamationmark", titulo: "Tu evento se canceló", detalle: orden.textoCancelado)
                    }
                    if orden.pagada { diaDelEvento(orden) }
                    GrupoAyudaCompra(folio: orden.publicId, conCopiar: false) { mensaje = "Folio copiado" }
                    pie(orden)
                } else {
                    FranjaInfo(icono: "questionmark.folder", titulo: "No encontramos esta compra",
                               detalle: "Ya no está en este equipo.")
                }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.s).padding(.bottom, Medida.xxl)
        }
        .background(p.fondo.ignoresSafeArea())
        .mensajeFlotante($mensaje)
        .task { await modelo.sincronizar(publicId) }
        .sheet(isPresented: $transferir) {
            HojaTransferir(publicId: publicId)
                .environment(\.paleta, p)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $agendar) { hojaAgendar }
    }

    // MARK: Barra

    private func barra(_ orden: OrdenGuardada?) -> some View {
        HStack(spacing: Medida.xs) {
            CarteraCirculoBoton(icono: "xmark", etiqueta: "Cerrar") { cerrar() }
            Spacer(minLength: Medida.xs)
            Text("Tu compra").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .lineLimit(1).minimumScaleFactor(0.7)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Medida.xs)
            if let orden, orden.pagada, orden.qrListo, !orden.recibida {
                CarteraCirculoBoton(icono: "paperplane", etiqueta: "Enviar un boleto") { transferir = true }
            } else {
                // Mismo ancho que el botón de cerrar: el título queda centrado.
                Color.clear.frame(width: Medida.toque, height: Medida.toque).accessibilityHidden(true)
            }
        }
    }

    // MARK: Resumen

    private func resumen(_ orden: OrdenGuardada) -> some View {
        HStack(alignment: .center, spacing: Medida.m) {
            CarteraFoto(orden: orden, alto: 66).frame(width: 66)
                .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            VStack(alignment: .leading, spacing: 4) {
                Text(orden.detalle?.event?.title ?? orden.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                    .lineLimit(3).multilineTextAlignment(.leading)
                if let fechas = modelo.fechas(de: orden) {
                    Text(fechas).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                }
                estado(orden)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func estado(_ orden: OrdenGuardada) -> some View {
        if orden.situacion() == .pagada && !orden.vencida {
            Chip(texto: "Pagada", icono: "checkmark.circle.fill", tono: .exito)
        } else {
            ChipEstado(orden: orden, enCurso: modelo.pasesEnCurso.contains(publicId))
        }
    }

    // MARK: Boletos

    @ViewBuilder
    private func boletos(_ orden: OrdenGuardada) -> some View {
        if orden.pagada, let pases = orden.pases?.pases, !pases.isEmpty {
            Grupo(titulo: pases.count == 1 ? "Tu boleto" : "Tus boletos") {
                ForEach(Array(pases.enumerated()), id: \.offset) { i, pase in
                    if i > 0 { DivisorFila() }
                    filaBoleto(orden, pase, i + 1)
                }
            }
        }
    }

    @ViewBuilder
    private func filaBoleto(_ orden: OrdenGuardada, _ pase: Pase, _ n: Int) -> some View {
        // Un envío que la otra persona aún no acepta: el boleto sigue siendo tuyo, pero ya no entra con tu QR.
        let envio = modelo.buzon.enviadas.first { $0.ticketId == pase.ticketId && $0.pendiente }
        let detalle: String = {
            if pase.usado { return "Ya se usó" }
            if let envio { return "Enviado a \(envio.correo), falta que acepte" }
            return "Tuyo · Folio \(pase.folio)"
        }()
        CarteraFilaCompra(icono: envio == nil ? "ticket" : "paperplane", titulo: pase.lugar ?? "Entrada general", detalle: detalle) {
            if pase.usado {
                Chip(texto: "Usado", icono: "xmark.circle")
            } else if envio != nil {
                Chip(texto: "Sin aceptar", icono: "paperplane", tono: .aviso)
            } else if orden.qrListo {
                Button(action: abrirBoleto) {
                    Label("QR", systemImage: "qrcode").font(Tipo.etiqueta()).foregroundStyle(p.texto)
                        .padding(.horizontal, Medida.m)
                        .frame(minHeight: 44)
                        .background(Capsule().fill(p.superficie2))
                        .contentShape(Capsule())
                }
                .buttonStyle(Presionable())
                .accessibilityLabel("Abrir el código QR del boleto \(n)")
            }
        }
    }

    /// «QR»: cierra el recibo y deja abierto el boleto (si el recibo se abrió desde el boleto, solo se cierra).
    private func abrirBoleto() {
        if modelo.boletoAbierto == nil { modelo.alCerrar = { [modelo, publicId] in modelo.boletoAbierto = publicId } }
        cerrar()
    }

    // MARK: El día del evento

    private var flecha: some View {
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(p.apagado.opacity(0.7))
            .accessibilityHidden(true)
    }

    @ViewBuilder
    private func diaDelEvento(_ orden: OrdenGuardada) -> some View {
        let llegar = destino(orden)
        let calendario = fechaParaCalendario(orden)
        if llegar != nil || calendario {
            Grupo(titulo: "El día del evento") {
                if let llegar {
                    Button(action: llegar.accion) {
                        CarteraFilaCompra(icono: "mappin.circle", titulo: "Cómo llegar", detalle: llegar.detalle) { flecha }
                    }
                    .buttonStyle(PresionFila())
                }
                if llegar != nil && calendario { DivisorFila() }
                if calendario {
                    Button { agendar = true } label: {
                        CarteraFilaCompra(icono: "calendar", titulo: "Agregar al calendario", detalle: modelo.fechas(de: orden)) { flecha }
                    }
                    .buttonStyle(PresionFila())
                }
            }
        }
    }

    /// Cómo llegar: la pestaña Info del evento de la app o el mapa de la sede de la orden. Sin ninguno, no hay fila.
    private func destino(_ orden: OrdenGuardada) -> (detalle: String?, accion: () -> Void)? {
        if modelo.modoInicio == .evento, orden.host.caseInsensitiveCompare(modelo.cliente.host) == .orderedSame {
            let pr = modelo.presentacion
            return (pr.sede ?? pr.lugarCorto, {
                modelo.boletoAbierto = nil
                modelo.detalleAbierto = nil
                modelo.pestana = .info
                cerrar()
            })
        }
        if let sede = orden.sede, !sede.isEmpty,
           let url = sede.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed).flatMap({ URL(string: "maps://?q=\($0)") }) {
            return (sede, { abrirURL(url) })
        }
        return nil
    }

    /// Solo un evento que todavía no empieza y con fecha real.
    private func fechaParaCalendario(_ orden: OrdenGuardada) -> Bool {
        guard let inicio = orden.iniciaEvento, inicio > .now else { return false }
        return enlaceEvento(orden) != nil
    }

    private func enlaceEvento(_ orden: OrdenGuardada) -> URL? {
        if let slug = orden.eventoSlug, !slug.isEmpty, let url = URL(string: "https://\(orden.host)/events/\(slug)") { return url }
        return URL(string: "https://\(orden.host)")
    }

    @ViewBuilder private var hojaAgendar: some View {
        if let orden = modelo.ordenes.first(where: { $0.publicId == publicId }),
           let inicio = orden.iniciaEvento, let enlace = enlaceEvento(orden) {
            AgendarEvento(titulo: orden.detalle?.event?.title ?? orden.titulo, inicio: inicio, enlace: enlace)
                .ignoresSafeArea()
        }
    }

    // MARK: Total y recibo

    /// Cada boleto, los cargos y, al final y en grande, el total.
    private func recibo(_ orden: OrdenGuardada, _ d: DetalleOrden) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Raya().padding(.bottom, Medida.s)
            ForEach(Array((d.items ?? []).enumerated()), id: \.offset) { _, item in
                let cantidad = item.quantity ?? 1
                let monto = item.subtotal?.valor ?? (item.unitPrice?.valor ?? 0) * Double(cantidad)
                RenglonCompra(etiqueta: "\(item.offer?.name ?? "Acceso") × \(cantidad)", valor: Formato.pesos(monto))
            }
            if let cargos = d.fees?.valor, cargos > 0.004 {
                RenglonCompra(etiqueta: "Cargo por servicio", valor: Formato.pesos(cargos))
            }
            if let iva = d.taxAmount?.valor, iva > 0.004 {
                RenglonCompra(etiqueta: "IVA", valor: Formato.pesos(iva))
            }
            if let descuento = d.discountAmount?.valor, descuento > 0.004 {
                RenglonCompra(etiqueta: "Descuento", valor: Formato.pesos(-descuento))
            }
            if let monto = d.totalAmount?.valor {
                HStack(alignment: .firstTextBaseline, spacing: Medida.s) {
                    Text(orden.pagada ? "Total pagado" : "Total").font(Tipo.renglon())
                    Spacer(minLength: Medida.s)
                    Text(Formato.pesos(monto)).font(Tipo.titulo()).tracking(Tipo.apretado(34))
                        .lineLimit(1).minimumScaleFactor(0.6)
                }
                .foregroundStyle(p.texto)
                .padding(.top, Medida.s)
                .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                .accessibilityElement(children: .combine)
            }
            if d.devuelto > 0.004 { RenglonCompra(etiqueta: "Ya devuelto", valor: Formato.pesos(-d.devuelto)) }
        }
    }

    private func compra(_ orden: OrdenGuardada, _ d: DetalleOrden) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Raya().padding(.bottom, Medida.s)
            folio(orden)
            if let creada = d.createdAt { RenglonCompra(etiqueta: "Comprada", valor: Formato.fechaCompra(creada)) }
            if let nombre = d.buyerName, !nombre.isEmpty { RenglonCompra(etiqueta: "A nombre de", valor: nombre) }
            if let correo = d.buyerEmail, !correo.isEmpty { RenglonCompra(etiqueta: "Correo", valor: correo) }
            if let metodo = d.metodoPago { RenglonCompra(etiqueta: "Pago", valor: metodo) }
        }
    }

    /// Tocar el folio lo copia.
    private func folio(_ orden: OrdenGuardada) -> some View {
        Button { copiarFolio(orden.publicId) } label: {
            RenglonCompra(etiqueta: "Folio", valor: orden.publicId, copiar: true)
        }
        .buttonStyle(PresionFila())
        .accessibilityHint("Copia el folio")
    }

    @ViewBuilder
    private func sinDetalle(_ orden: OrdenGuardada) -> some View {
        folio(orden)
        if modelo.detalleError[publicId] == 404 {
            FranjaInfo(icono: "questionmark.folder", titulo: "No encontramos esta compra",
                       detalle: "Revisa el enlace de tu correo o escríbenos con tu folio.")
        } else if orden.vencida {
            FranjaInfo(icono: "link", titulo: "Enlace vencido", detalle: TextoOrden.vencido)
        } else if modelo.pasesEnCurso.contains(publicId) {
            HStack(spacing: Medida.m) {
                ProgressView()
                Text("Cargando el detalle…").font(Tipo.secundario()).foregroundStyle(p.apagado)
            }
        } else {
            FranjaInfo(icono: "wifi.slash", titulo: "Sin detalle todavía",
                       detalle: "Conéctate una vez para ver el recibo; después queda guardado en este equipo.")
        }
    }

    @ViewBuilder
    private func pie(_ orden: OrdenGuardada) -> some View {
        if let en = orden.detalleEn {
            Text("Actualizado \(Formato.hace(en))").font(Tipo.nota()).foregroundStyle(p.apagado)
                .frame(maxWidth: .infinity)
        }
    }

    private func copiarFolio(_ folio: String) {
        UIPasteboard.general.string = folio
        mensaje = "Folio copiado"
    }
}

/// Un dato de la compra en una línea: etiqueta a la izquierda y valor a la derecha. Con letra muy grande, uno sobre otro.
private struct RenglonCompra: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let etiqueta: String
    let valor: String
    var copiar = false

    var body: some View {
        let grande = letra.isAccessibilitySize
        let pila = grande
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: Medida.l))
        pila {
            Text(etiqueta).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
            if !grande { Spacer(minLength: 0) }
            HStack(spacing: Medida.s) {
                Text(valor).font(Tipo.cuerpo()).foregroundStyle(p.texto)
                    .multilineTextAlignment(grande ? .leading : .trailing)
                if copiar {
                    Image(systemName: "doc.on.doc").font(.footnote).foregroundStyle(p.apagado).accessibilityHidden(true)
                }
            }
        }
        .padding(.vertical, Medida.s)
        .frame(maxWidth: .infinity, minHeight: copiar ? 44 : 40, alignment: .leading)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Textos de los estados de la orden (iguales en la tarjeta, el boleto y el recibo).
enum TextoOrden {
    static let vencido = "Abre el enlace de tu correo para reactivar este boleto. Tu QR guardado sigue entrando."
}

/// Pastilla de estado de una orden en la cartera y en el recibo.
struct ChipEstado: View {
    let orden: OrdenGuardada
    /// Se están bajando sus pases ahora mismo.
    var enCurso: Bool

    var body: some View {
        switch orden.situacion() {
        case .confirmando: Chip(texto: "Confirmando pago", icono: "hourglass", tono: .aviso)
        case .pendiente: Chip(texto: "Pago pendiente", icono: "clock", tono: .aviso)
        case .noCompletada: Chip(texto: "Pago no completado", icono: "xmark.circle")
        case .atencion: Chip(texto: "Requiere atención", icono: "exclamationmark.triangle.fill", tono: .error)
        case .eventoCancelado: Chip(texto: "Evento cancelado", icono: "calendar.badge.exclamationmark", tono: .error)
        case .reembolsada: Chip(texto: "Reembolsada", icono: "arrow.uturn.backward.circle")
        case .reembolsoParcial, .pagada:
            if orden.vencida {
                Chip(texto: "Enlace vencido", icono: "link", tono: .aviso)
            } else if orden.situacion() == .reembolsoParcial {
                Chip(texto: "Reembolso parcial", icono: "arrow.uturn.backward.circle")
            } else if orden.cambioDeFecha {
                Chip(texto: "Nueva fecha", icono: "calendar.badge.clock", tono: .aviso)
            } else if orden.qrListo {
                Chip(texto: "QR dinámico listo", icono: "checkmark.circle.fill", tono: .exito)
            } else if enCurso {
                Chip(texto: "Activando…", icono: "arrow.down.circle")
            } else {
                Chip(texto: "Sin descargar", icono: "icloud.slash")
            }
        }
    }
}
