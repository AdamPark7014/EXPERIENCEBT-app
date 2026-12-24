import SwiftUI
import UIKit

// MARK: - Contacto y ayuda (§4.8)

/// Filas de ayuda para un grupo «Ayuda»: WhatsApp y correo solo si `Contacto` (o el `supportEmail` del cliente) ya
/// tiene el dato oficial; «Centro de ayuda» de la tienda del cliente siempre. Con `folio`, el mensaje y el asunto lo llevan (nunca el token).
struct FilasContacto: View {
    @Environment(Modelo.self) private var modelo
    var folio: String?

    var body: some View {
        if let url = Contacto.urlWhatsApp(folio: folio) {
            Link(destination: url) {
                FilaGrupo(icono: "message", titulo: "Escríbenos por WhatsApp", accesorio: .externo)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
        }
        if let url = Contacto.urlCorreo(folio: folio, delCliente: modelo.plataforma ? nil : modelo.cliente.soporteCorreo) {
            Link(destination: url) {
                FilaGrupo(icono: "envelope", titulo: "Correo de soporte", accesorio: .externo)
            }
            .buttonStyle(PresionFila())
            DivisorFila()
        }
        Link(destination: modelo.webCasa.appendingPathComponent("ayuda")) {
            FilaGrupo(icono: "questionmark.circle", titulo: "Centro de ayuda", accesorio: .externo)
        }
        .buttonStyle(PresionFila())
    }
}

/// Grupo «Ayuda con esta compra» (recibo y estados de error del boleto).
struct GrupoAyudaCompra: View {
    let folio: String?
    var titulo = "Ayuda con esta compra"
    var conCopiar = true
    var alCopiar: (() -> Void)?

    var body: some View {
        Grupo(titulo: titulo, pie: Contacto.horario.map { "Horario de atención: \($0)" }) {
            FilasContacto(folio: folio)
            if conCopiar, let folio {
                DivisorFila()
                Button {
                    UIPasteboard.general.string = folio
                    alCopiar?()
                } label: {
                    FilaGrupo(icono: "doc.on.doc", titulo: "Copiar folio", valor: folio)
                }
                .buttonStyle(PresionFila())
                .accessibilityHint("Copia el folio para pegarlo en tu mensaje")
            }
        }
    }
}

// MARK: - Mensaje flotante

/// Mensaje breve arriba de la pantalla («Folio copiado»). Se va solo a los 2.5 s y se anuncia al lector de pantalla.
struct MensajeFlotante: ViewModifier {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Binding var texto: String?

    func body(content: Content) -> some View {
        content.overlay(alignment: .top) {
            if let texto {
                Text(texto)
                    .font(Tipo.fila()).foregroundStyle(p.oscuro ? Color(hex: 0x07080A) : .white)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Medida.xl).padding(.vertical, Medida.m)
                    .background(Capsule().fill(p.oscuro ? Color(hex: 0xF4F6F8) : Color(hex: 0x16181C)))
                    .shadow(color: .black.opacity(0.18), radius: 16, y: 6)
                    .padding(.horizontal, Medida.margen).padding(.top, Medida.s)
                    .transition(quieto ? .opacity : .move(edge: .top).combined(with: .opacity))
                    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
                    .accessibilityHidden(true)
                    .task(id: texto) {
                        UIAccessibility.post(notification: .announcement, argument: texto)
                        try? await Task.sleep(for: .seconds(2.5))
                        withAnimation(Movimiento.corto(quieto)) { self.texto = nil }
                    }
            }
        }
        .animation(Movimiento.corto(quieto), value: texto)
    }
}

extension View {
    func mensajeFlotante(_ texto: Binding<String?>) -> some View { modifier(MensajeFlotante(texto: texto)) }
}

// MARK: - Fechas para el recibo

extension Formato {
    /// «15 ene 2027, 10:03» en la hora de la sede.
    static func fechaCompra(_ fecha: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.timeZone = TimeZone(identifier: "America/Mexico_City")
        f.dateFormat = "d MMM yyyy, HH:mm"
        return f.string(from: fecha).replacingOccurrences(of: ".", with: "")
    }

    /// «hace 3 h», «hace 2 min».
    static func hace(_ fecha: Date, ahora: Date = .now) -> String {
        if ahora.timeIntervalSince(fecha) < 60 { return "hace un momento" }
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.unitsStyle = .short
        return f.localizedString(for: fecha, relativeTo: ahora)
    }

    /// «9:41» para una cuenta regresiva en segundos.
    static func minutosSegundos(_ segundos: Int) -> String {
        let s = max(0, segundos)
        return String(format: "%d:%02d", s / 60, s % 60)
    }
}
