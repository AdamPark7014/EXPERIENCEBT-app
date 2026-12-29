import CoreImage.CIFilterBuiltins
import SwiftUI

/// Cuánto vendió cada enlace compartido (`GET admin/events/:id/sources`). Espejo de `EventOrigenes.kt`.
struct OrigenesVenta: Equatable, Sendable {
    struct Fila: Identifiable, Equatable, Sendable {
        let lugar: String?
        let compras: Int
        let boletos: Int
        let dinero: Double
        var id: String { lugar ?? "" }
    }

    let liga: String
    let filas: [Fila]

    init(_ o: JsonObject) {
        liga = JsonMaps.str(o, "link")
        filas = JsonMaps.list(o, "sources").map { f in
            let lugar = JsonMaps.str(f, "source")
            return Fila(lugar: lugar.isEmpty ? nil : lugar, compras: JsonMaps.int(f, "orders") ?? 0,
                        boletos: JsonMaps.int(f, "tickets") ?? 0, dinero: JsonMaps.num(f, "gross") ?? 0)
        }
    }

    /// Las compras sin enlace solo dicen algo junto a las que sí lo traen.
    var visibles: [Fila] {
        let con = filas.filter { $0.lugar != nil }
        return con.isEmpty ? [] : con + filas.filter { $0.lugar == nil }
    }

    /// Igual que la API y la tienda: «Volante Zócalo» y «volante-zocalo» son el mismo lugar.
    static func etiqueta(_ nombre: String) -> String {
        let limpio = nombre.folding(options: .diacriticInsensitive, locale: Locale(identifier: "es_MX")).lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
        return String(limpio.prefix(40)).trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }

    static func nombre(_ etiqueta: String) -> String {
        switch etiqueta {
        case "whatsapp": return "WhatsApp"
        case "tiktok": return "TikTok"
        case "youtube": return "YouTube"
        default:
            let t = etiqueta.replacingOccurrences(of: "-", with: " ")
            return t.prefix(1).uppercased() + t.dropFirst()
        }
    }
}

/// De dónde llegan las compras en línea y el enlace que se comparte para medirlo.
struct DeDondeLlegan: View {
    let event: EventCard
    let datos: OrigenesVenta

    @State private var creando = false

    var body: some View {
        let filas = datos.visibles
        let mayor = Double(max(1, filas.map(\.boletos).max() ?? 1))
        let gratis = filas.allSatisfy { $0.dinero == 0 }
        return EbtCard {
            EbtSectionHeader(
                "De dónde llegan las compras",
                subtitle: filas.isEmpty
                    ? "Crea un enlace para cada lugar donde anuncias y aquí verás cuántos boletos vendió cada uno."
                    : "En línea, por enlace compartido"
            )
            ForEach(filas) { f in
                EbtBarra(nombre: f.lugar.map(OrigenesVenta.nombre) ?? "Sin enlace", valor: valor(f, gratis: gratis),
                         ratio: Double(f.boletos) / mayor, color: f.lugar == nil ? EbtColors.faint : EbtColors.grafica)
            }
            EbtSecondaryButton("Crear enlace") { creando = true }
                .padding(.top, EbtDimens.gapSmall)
        }
        .padding(.horizontal, EbtDimens.gutter)
        .sheet(isPresented: $creando) { CrearEnlace(slug: event.slug, base: datos.liga) { creando = false } }
    }

    private func valor(_ f: OrigenesVenta.Fila, gratis: Bool) -> String {
        let boletos = f.boletos == 1 ? "1 boleto" : "\(EbtFormat.int(f.boletos)) boletos"
        return gratis ? boletos : "\(boletos), \(EbtFormat.moneyCorto(f.dinero))"
    }
}

private struct CrearEnlace: View {
    let slug: String
    let base: String
    let cerrar: () -> Void

    private struct Compartir: Identifiable {
        let url: URL
        var id: String { url.absoluteString }
    }

    @State private var nombre = ""
    @State private var compartir: Compartir?
    @State private var aviso: String?

    private let lugares = ["Instagram", "Facebook", "WhatsApp", "TikTok", "Volante"]
    private var etiqueta: String { OrigenesVenta.etiqueta(nombre) }
    private var liga: String { "\(base)?de=\(etiqueta)" }

    var body: some View {
        EbtHoja(titulo: "Enlace para compartir", accion: "Compartir enlace", activa: !etiqueta.isEmpty,
                onAccion: { if let u = URL(string: liga) { compartir = Compartir(url: u) } }, onCerrar: cerrar) {
            Text("Quien compre después de abrirlo cuenta para este lugar durante 7 días.")
                .font(.body).foregroundStyle(EbtColors.muted)
            EbtTextField("Dónde lo vas a compartir", text: $nombre, hint: "Ej. volante del centro, radio", submitLabel: .done)
                .onChange(of: nombre) { _, nuevo in
                    aviso = nil
                    if nuevo.count > 40 { nombre = String(nuevo.prefix(40)) }
                }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: EbtDimens.gapSmall) {
                    ForEach(lugares, id: \.self) { l in
                        EbtFilterChip(l, isSelected: OrigenesVenta.etiqueta(l) == etiqueta) { nombre = l }
                    }
                }
            }
            if !etiqueta.isEmpty, let qr = CodigoQrEnlace.imagen(liga) {
                HStack(spacing: 16) {
                    // Negro sobre blanco siempre: es lo que lee cualquier cámara.
                    Image(uiImage: qr)
                        .interpolation(.none).resizable().scaledToFit()
                        .padding(10)
                        .frame(width: 132, height: 132)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .accessibilityLabel("Código QR del enlace")
                    VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                        Text(liga.replacingOccurrences(of: "https://", with: "")).font(.subheadline).foregroundStyle(EbtColors.paper)
                        EbtSecondaryButton("Compartir QR") { compartirQr(qr) }
                    }
                }
            }
            if let aviso { Text(aviso).font(.footnote).foregroundStyle(EbtColors.muted) }
        }
        .sheet(item: $compartir) { c in HojaCompartir(url: c.url) }
    }

    private func compartirQr(_ qr: UIImage) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("qr-\(slug)-\(etiqueta).png")
        do {
            guard let png = qr.pngData() else { throw CocoaError(.fileWriteUnknown) }
            try png.write(to: url)
            compartir = Compartir(url: url)
        } catch {
            aviso = "No se pudo preparar el QR."
        }
    }
}

/// Grande y sin suavizar: sirve para un volante.
private enum CodigoQrEnlace {
    static func imagen(_ texto: String) -> UIImage? {
        let filtro = CIFilter.qrCodeGenerator()
        filtro.message = Data(texto.utf8)
        filtro.correctionLevel = "M"
        guard let chica = filtro.outputImage else { return nil }
        let grande = chica.transformed(by: CGAffineTransform(scaleX: 24, y: 24))
        guard let cg = CIContext().createCGImage(grande, from: grande.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}
