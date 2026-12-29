import SwiftUI
import UIKit

/// La cara del widget: la foto del evento con los colores de su cliente, cuánto falta y su QR a un toque. La pinta el
/// widget y, en las capturas, la app.
struct CaraBoleto: View {
    let resumen: ResumenBoleto?
    let ahora: Date
    /// El widget mediano; el chico no lleva el botón del QR.
    let ancha: Bool
    /// Con el teléfono en tinte, iOS pinta todo de un color: el botón lleno taparía su propio ícono.
    var aColor = true

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(resumen?.cuenta(ahora) ?? "ExperienceBT")
                    .font(.custom("Inter-Medium", size: 13, relativeTo: .footnote))
                    .opacity(0.9)
                    .lineLimit(1)
                Text(resumen?.titulo ?? "Tu próximo boleto")
                    .font(.custom("InterTight-ExtraBold", size: ancha ? 24 : 20, relativeTo: .title2))
                    .lineLimit(ancha ? 2 : 3)
                    .minimumScaleFactor(0.8)
                    .padding(.top, 3)
                Spacer(minLength: 6)
                if let resumen {
                    Text(resumen.cuando)
                        .font(.custom("Inter-SemiBold", size: 14, relativeTo: .subheadline))
                        .lineLimit(ancha ? 1 : 2)
                        .minimumScaleFactor(0.85)
                    if ancha {
                        Text(resumen.lugar)
                            .font(.custom("Inter-Regular", size: 13, relativeTo: .footnote))
                            .opacity(0.85)
                            .lineLimit(1)
                            .padding(.top, 2)
                    }
                } else {
                    Text(ancha ? "Al comprar, aparece aquí con su QR" : "Aparece aquí al comprar")
                        .font(.custom("Inter-Medium", size: 14, relativeTo: .subheadline))
                        .lineLimit(2)
                        .minimumScaleFactor(0.85)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if ancha, resumen != nil {
                Image(systemName: "qrcode")
                    .font(.system(size: 30, weight: .semibold))
                    .foregroundStyle(aColor ? Color(red: 0.08, green: 0.09, blue: 0.11) : .white)
                    .frame(width: 60, height: 60)
                    .background {
                        if aColor {
                            RoundedRectangle(cornerRadius: 17, style: .continuous).fill(Self.cromo)
                        }
                    }
            }
        }
        .foregroundStyle(.white)
        .padding(16)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lectura)
    }

    private var lectura: String {
        guard let r = resumen else { return "ExperienceBT. Tu próximo boleto aparecerá aquí." }
        return [r.titulo, r.cuenta(ahora), r.cuando, r.lugar, "Abrir el código QR"].joined(separator: ". ")
    }

    private static let cromo = LinearGradient(stops: [
        .init(color: .white, location: 0),
        .init(color: Color(red: 0.79, green: 0.81, blue: 0.84), location: 0.5),
        .init(color: Color(red: 0.95, green: 0.96, blue: 0.97), location: 1),
    ], startPoint: .topLeading, endPoint: .bottomTrailing)
}

/// La foto bajo el degradado del cliente. Sin boleto, tinta con el azul de ExperienceBT.
struct FondoBoleto: View {
    let resumen: ResumenBoleto?

    var body: some View {
        let profundo = Self.color(resumen?.profundo) ?? Color(red: 0.08, green: 0.09, blue: 0.11)
        let vivo = Self.color(resumen?.vivo) ?? Color(red: 0.11, green: 0.31, blue: 0.85)
        ZStack {
            profundo
            if let r = resumen, let foto = r.foto.flatMap(UIImage.init(data:)), foto.size.width > 0, foto.size.height > 0 {
                GeometryReader { g in
                    let k = max(g.size.width / foto.size.width, g.size.height / foto.size.height)
                    let w = foto.size.width * k, h = foto.size.height * k
                    Image(uiImage: foto).resizable()
                        .frame(width: w, height: h)
                        .offset(x: -min(max(r.x * w - g.size.width / 2, 0), max(w - g.size.width, 0)),
                                y: -min(max(r.y * h - g.size.height / 2, 0), max(h - g.size.height, 0)))
                }
                .clipped()
            }
            LinearGradient(stops: [
                .init(color: profundo.opacity(0.94), location: 0),
                .init(color: profundo.opacity(0.74), location: 0.55),
                .init(color: vivo.opacity(0.72), location: 1),
            ], startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }

    private static func color(_ hex: String?) -> Color? {
        guard let n = hex.flatMap({ UInt32($0.replacingOccurrences(of: "#", with: ""), radix: 16) }) else { return nil }
        return Color(red: Double((n >> 16) & 0xFF) / 255, green: Double((n >> 8) & 0xFF) / 255, blue: Double(n & 0xFF) / 255)
    }
}
