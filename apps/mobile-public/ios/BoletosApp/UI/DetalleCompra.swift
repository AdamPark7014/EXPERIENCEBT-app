import SwiftUI
import UIKit

/// Detalle de la compra (recibo): qué se pagó, cuánto, a nombre de quién y el folio. Se abre desde el boleto
/// («Detalles») y desde el menú «…» de la tarjeta en Mis boletos. Sin señal enseña la última copia guardada.
struct DetalleCompra: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.dismiss) private var cerrar
    let publicId: String
    @State private var mensaje: String?

    var body: some View {
        let orden = modelo.ordenes.first { $0.publicId == publicId }
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.xl) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Detalle de la compra").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: Medida.s)
                    BotonTexto(texto: "Listo") { cerrar() }
                }
                if let orden {
                    encabezado(orden)
                    if let d = orden.detalle {
                        compra(orden, d)
                        importes(d)
                    } else {
                        sinDetalle(orden)
                    }
                    GrupoAyudaCompra(folio: orden.publicId) { mensaje = "Folio copiado" }
                    pie(orden)
                } else {
                    FranjaInfo(icono: "questionmark.folder", titulo: "No encontramos esta compra",
                               detalle: "Ya no está en este teléfono.")
                }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xl).padding(.bottom, Medida.xxl)
        }
        .background(p.fondo.ignoresSafeArea())
        .mensajeFlotante($mensaje)
        .task { await modelo.sincronizar(publicId) }
    }

    /// Título del evento, estado y fecha de compra en mono.
    private func encabezado(_ orden: OrdenGuardada) -> some View {
        VStack(alignment: .leading, spacing: Medida.s) {
            Text(orden.detalle?.event?.title ?? orden.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
            ChipEstado(orden: orden, enCurso: false)
            if let creada = orden.detalle?.createdAt {
                Text("Comprada el \(Formato.fechaCompra(creada))").font(Tipo.dato(14, relativeTo: .subheadline))
                    .foregroundStyle(p.apagado)
            }
        }
        .padding(Medida.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .tarjeta()
        .accessibilityElement(children: .combine)
    }

    private func compra(_ orden: OrdenGuardada, _ d: DetalleOrden) -> some View {
        Grupo(titulo: "Compra") {
            FilaGrupo(icono: "number", titulo: "Folio", valor: orden.publicId)
                .contentShape(Rectangle())
                .onLongPressGesture { copiarFolio(orden.publicId) }
                .contextMenu {
                    Button("Copiar folio", systemImage: "doc.on.doc") { copiarFolio(orden.publicId) }
                }
                .accessibilityAction(named: "Copiar folio") { copiarFolio(orden.publicId) }
                .accessibilityHint("Mantén presionado para copiar")
            if let nombre = d.buyerName, !nombre.isEmpty {
                DivisorFila()
                FilaGrupo(icono: "person", titulo: "A nombre de", detalle: nombre)
            }
            if let correo = d.buyerEmail, !correo.isEmpty {
                DivisorFila()
                FilaGrupo(icono: "envelope", titulo: "Correo", detalle: correo)
            }
            if let metodo = d.metodoPago {
                DivisorFila()
                FilaGrupo(icono: "creditcard", titulo: "Método de pago", valor: metodo)
            }
        }
    }

    /// «Entrada General × 2», cargo por servicio, IVA, descuento y el total en mono.
    private func importes(_ d: DetalleOrden) -> some View {
        Grupo(titulo: "Accesos") {
            ForEach(Array((d.items ?? []).enumerated()), id: \.offset) { i, item in
                if i > 0 { DivisorFila(sangria: Medida.l) }
                let cantidad = item.quantity ?? 1
                let monto = item.subtotal?.valor ?? (item.unitPrice?.valor ?? 0) * Double(cantidad)
                LineaImporte(titulo: "\(item.offer?.name ?? "Acceso") × \(cantidad)", monto: monto)
            }
            if let cargos = d.fees?.valor, cargos > 0.004 {
                DivisorFila(sangria: Medida.l)
                LineaImporte(titulo: "Cargo por servicio", monto: cargos)
            }
            if let iva = d.taxAmount?.valor, iva > 0.004 {
                DivisorFila(sangria: Medida.l)
                LineaImporte(titulo: "IVA", monto: iva)
            }
            if let descuento = d.discountAmount?.valor, descuento > 0.004 {
                DivisorFila(sangria: Medida.l)
                LineaImporte(titulo: "Descuento", monto: -descuento)
            }
            if let total = d.totalAmount?.valor {
                DivisorFila(sangria: 0)
                LineaImporte(titulo: "Total", monto: total, fuerte: true)
            }
        }
    }

    @ViewBuilder
    private func sinDetalle(_ orden: OrdenGuardada) -> some View {
        Grupo(titulo: "Compra") {
            FilaGrupo(icono: "number", titulo: "Folio", valor: orden.publicId)
                .contentShape(Rectangle())
                .onLongPressGesture { copiarFolio(orden.publicId) }
                .accessibilityAction(named: "Copiar folio") { copiarFolio(orden.publicId) }
        }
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
            .padding(.horizontal, Medida.l)
        } else {
            FranjaInfo(icono: "wifi.slash", titulo: "Sin detalle todavía",
                       detalle: "Conéctate una vez para ver el recibo; después queda guardado en este teléfono.")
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

/// Renglón de importe: concepto a la izquierda, monto en mono a la derecha (el total en negrita).
private struct LineaImporte: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let titulo: String
    let monto: Double
    var fuerte = false

    var body: some View {
        let pila = letra.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: Medida.s))
        pila {
            Text(titulo).font(fuerte ? Tipo.renglon() : Tipo.cuerpo()).foregroundStyle(p.texto)
            if !letra.isAccessibilitySize { Spacer(minLength: Medida.s) }
            Text(Formato.pesos(monto)).font(Tipo.dato(fuerte ? 18 : 15, relativeTo: fuerte ? .headline : .subheadline))
                .fontWeight(fuerte ? .bold : nil)
                .foregroundStyle(fuerte ? p.texto : p.apagado)
        }
        .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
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
        case .reembolsada: Chip(texto: "Reembolsada", icono: "arrow.uturn.backward.circle")
        case .reembolsoParcial, .pagada:
            if orden.vencida {
                Chip(texto: "Enlace vencido", icono: "link", tono: .aviso)
            } else if orden.situacion() == .reembolsoParcial {
                Chip(texto: "Reembolso parcial", icono: "arrow.uturn.backward.circle")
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
