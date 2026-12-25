import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// Adjuntar carteles, fotos, logos o PDF y que la IA llene el formulario (Adam,
/// 25-12-2026). Va al principio del alta. Lo que llenó se dice aquí mismo y se
/// puede deshacer.
struct ArteConIa: View {

    @ObservedObject var arte: ArteIa
    let titulo: String
    let ayuda: String
    let llenado: [String]
    let conFechas: Bool
    let activo: Bool
    let onDeshacer: () -> Void

    @State private var fotos: [PhotosPickerItem] = []
    @State private var conArchivos = false

    private var avisos: [String] {
        [arte.lectura?.aviso].compactMap { $0 } + (conFechas ? arte.lectura?.avisos ?? [] : [])
    }

    var body: some View {
        EbtCard {
            HStack(spacing: EbtDimens.gap) {
                Image(systemName: "sparkles")
                    .font(.title2)
                    .foregroundStyle(EbtColors.grafica)
                    .frame(width: 44, height: 44)
                    .background(EbtColors.grafica.opacity(0.16), in: Circle())
                    .accessibilityHidden(true)
                Text(titulo)
                    .font(.title3.weight(.semibold))
                    .foregroundStyle(EbtColors.paper)
                    .accessibilityAddTraits(.isHeader)
            }
            Text(ayuda)
                .font(.subheadline)
                .foregroundStyle(EbtColors.muted)
                .padding(.top, EbtDimens.gapSmall)

            ForEach(arte.artes) { fila($0) }
            estado
            if !arte.lleno { selectores }
        }
        .fileImporter(isPresented: $conArchivos, allowedContentTypes: [.image, .pdf], allowsMultipleSelection: true) { r in
            guard case .success(let urls) = r else { return }
            Task { await arte.agregar { Self.leer(urls) } }
        }
        .onChange(of: fotos) { _, elegidas in
            guard !elegidas.isEmpty else { return }
            fotos = []
            Task { await arte.agregar { await Self.leer(elegidas) } }
        }
    }

    private func fila(_ a: Arte) -> some View {
        HStack(spacing: EbtDimens.gap) {
            Image(uiImage: a.vista)
                .resizable()
                .aspectRatio(contentMode: a.tipo == .logo ? .fit : .fill)
                .frame(width: 68, height: 68)
                .background(EbtColors.surfaceHigh)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(a.nombre)
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
                    .lineLimit(1)
                Picker("Qué es \(a.nombre)", selection: Binding(get: { a.tipo }, set: { arte.cambiarTipo(a.id, $0) })) {
                    ForEach(TipoArte.allCases) { Text($0.etiqueta).tag($0) }
                }
                .labelsHidden()
                .tint(EbtColors.paper)
                .disabled(!activo || arte.ocupado)
            }
            Spacer(minLength: 0)
            Button { arte.quitar(a.id) } label: {
                Image(systemName: "xmark")
                    .foregroundStyle(EbtColors.muted)
                    .frame(width: 44, height: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!activo)
            .accessibilityLabel("Quitar \(a.nombre)")
        }
        .padding(.top, EbtDimens.gap)
    }

    @ViewBuilder
    private var estado: some View {
        if arte.ocupado {
            HStack(spacing: EbtDimens.gapSmall) {
                ProgressView().tint(EbtColors.grafica)
                Text(arte.abriendo ? "Abriendo los archivos…" : "La IA está leyendo tu arte…")
                    .font(.subheadline)
                    .foregroundStyle(EbtColors.paper)
            }
            .padding(.top, EbtDimens.gap)
        } else {
            if !llenado.isEmpty {
                HStack(alignment: .firstTextBaseline) {
                    Text("La IA llenó: \(llenado.joined(separator: ", ")). Revísalo antes de seguir.")
                        .font(.subheadline)
                        .foregroundStyle(EbtColors.paper)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    EbtTextButton("Deshacer", action: onDeshacer)
                }
                .padding(.top, EbtDimens.gap)
            }
            ForEach(avisos, id: \.self) { aviso in
                Text(aviso)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.warning)
                    .padding(.top, EbtDimens.gapSmall)
            }
            if let error = arte.error {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.danger)
                    .padding(.top, EbtDimens.gapSmall)
            }
            if !arte.artes.isEmpty && (arte.lectura == nil || arte.lectura?.aviso != nil) {
                EbtTextButton("Volver a leer") { arte.leer() }
            }
        }
    }

    private var selectores: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: EbtDimens.gapSmall) {
                PhotosPicker(selection: $fotos, maxSelectionCount: ArteIa.maximo - arte.artes.count, matching: .images) {
                    Text("Fotos")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(EbtColors.paper)
                        .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                        .overlay(Capsule().strokeBorder(EbtColors.borderStrong, lineWidth: 1))
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                EbtSecondaryButton("Archivos o PDF") { conArchivos = true }
            }
            .disabled(!activo || arte.ocupado)
            Text("Hasta \(ArteIa.maximo). Puedes seguir sin arte.")
                .font(.caption)
                .foregroundStyle(EbtColors.faint)
        }
        .padding(.top, EbtDimens.gap)
    }

    private nonisolated static func leer(_ items: [PhotosPickerItem]) async -> (archivos: [ArchivoArte], fallas: [String]) {
        var archivos: [ArchivoArte] = []
        var fallas: [String] = []
        for (i, item) in items.enumerated() {
            let nombre = items.count > 1 ? "Foto \(i + 1)" : "Foto"
            if let datos = try? await item.loadTransferable(type: Data.self) {
                archivos.append(ArchivoArte(nombre: nombre, datos: datos))
            } else {
                fallas.append("No se pudo abrir \(nombre).")
            }
        }
        return (archivos, fallas)
    }

    private nonisolated static func leer(_ urls: [URL]) -> (archivos: [ArchivoArte], fallas: [String]) {
        var archivos: [ArchivoArte] = []
        var fallas: [String] = []
        for url in urls {
            let permiso = url.startAccessingSecurityScopedResource()
            defer { if permiso { url.stopAccessingSecurityScopedResource() } }
            if let datos = try? Data(contentsOf: url) {
                archivos.append(ArchivoArte(nombre: url.lastPathComponent, datos: datos))
            } else {
                fallas.append("No se pudo abrir \(url.lastPathComponent).")
            }
        }
        return (archivos, fallas)
    }
}

/// Una parte del formulario: título y campos separados parejo.
struct SeccionAlta<Content: View>: View {
    private let titulo: String
    private let ayuda: String?
    private let content: Content

    init(_ titulo: String, ayuda: String? = nil, @ViewBuilder content: () -> Content) {
        self.titulo = titulo
        self.ayuda = ayuda
        self.content = content()
    }

    var body: some View {
        EbtCard {
            EbtSectionHeader(titulo, subtitle: ayuda)
            VStack(alignment: .leading, spacing: EbtDimens.gap) { content }
                .padding(.top, EbtDimens.gapSmall)
        }
    }
}

/// Un valor con su lista: tocar abre las opciones.
struct ElegirAlta: View {
    let etiqueta: String
    let opciones: [(clave: String, nombre: String)]
    let elegido: String?
    let onPick: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(etiqueta)
                .font(.caption.weight(.medium))
                .foregroundStyle(EbtColors.muted)
            Menu {
                ForEach(opciones, id: \.clave) { op in
                    Button(op.nombre) { onPick(op.clave) }
                }
            } label: {
                HStack {
                    Text(opciones.first { $0.clave == elegido }?.nombre ?? "Elegir")
                        .foregroundStyle(EbtColors.paper)
                        .lineLimit(1)
                    Spacer()
                    Image(systemName: "chevron.up.chevron.down")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                }
                .campoAlta()
            }
            .accessibilityLabel(etiqueta)
        }
    }
}

/// Un texto de varios renglones.
struct TextoAlta: View {
    let etiqueta: String
    @Binding var texto: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(etiqueta)
                .font(.caption.weight(.medium))
                .foregroundStyle(EbtColors.muted)
            TextField("", text: $texto, axis: .vertical)
                .lineLimit(2...8)
                .foregroundStyle(EbtColors.paper)
                .padding(.vertical, 10)
                .campoAlta()
                .accessibilityLabel(etiqueta)
        }
    }
}

extension View {
    /// La misma caja que `EbtTextField`.
    func campoAlta() -> some View {
        padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: EbtDimens.touch, alignment: .leading)
            .background(EbtColors.inkSoft, in: RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous).strokeBorder(EbtColors.borderStrong, lineWidth: 1))
    }
}

/// Colores escritos como «#0A0A0A».
enum ColorAlta {
    static func valido(_ s: String) -> Bool {
        s.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil
    }

    static func color(_ s: String) -> Color {
        guard valido(s), let n = Int(s.dropFirst(), radix: 16) else { return .clear }
        return Color(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
    }

    static func texto(_ c: Color) -> String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0
        UIColor(c).getRed(&r, green: &g, blue: &b, alpha: nil)
        let n = [r, g, b].map { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", n[0], n[1], n[2])
    }
}

/// El «+» de una lista: dar de alta uno nuevo.
struct EbtNuevo: View {
    let que: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "plus")
                .font(.body.weight(.bold))
                .foregroundStyle(.white)
                .frame(width: 40, height: 40)
                .background(EbtColors.cta, in: Circle())
                .frame(width: 48, height: 48)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(que)
    }
}

/// Paso de un alta que ya terminó: qué quedó y qué no.
struct PasoAlta: Identifiable, Sendable {
    let id = UUID()
    let nombre: String
    let bien: Bool
    var detalle: String?
}

struct PasosAlta: View {
    let pasos: [PasoAlta]

    var body: some View {
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            ForEach(pasos) { p in
                HStack(alignment: .firstTextBaseline, spacing: EbtDimens.gapSmall) {
                    Image(systemName: p.bien ? "checkmark.circle" : "exclamationmark.circle")
                        .foregroundStyle(p.bien ? EbtColors.success : EbtColors.danger)
                        .accessibilityLabel(p.bien ? "Listo" : "No se guardó")
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.nombre).font(.subheadline).foregroundStyle(EbtColors.paper)
                        if let detalle = p.detalle { Text(detalle).font(.caption).foregroundStyle(EbtColors.muted) }
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.top, EbtDimens.gapSmall)
    }
}

/// Un recinto que se puede elegir en vez de escribirlo.
struct VenueSuggestion: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let address: String
    let city: String
    let state: String
    let mapsUrl: String
    /// Del catálogo: su plano con zonas se copia al evento.
    let delCatalogo: Bool

    init?(_ o: JsonObject, delCatalogo: Bool) {
        guard let id = JsonMaps.optionalStr(o, "id"), let name = JsonMaps.optionalStr(o, "name") else { return nil }
        self.id = id
        self.name = name
        address = JsonMaps.str(o, "address")
        city = JsonMaps.str(o, "city")
        state = JsonMaps.str(o, "state")
        let web = JsonMaps.str(o, "website")
        mapsUrl = Self.esMapa(web) ? web : ""
        self.delCatalogo = delCatalogo
    }

    static func esMapa(_ s: String) -> Bool {
        s.range(
            of: #"^https://(www\.)?(google\.[a-z.]+/maps|maps\.app\.goo\.gl|maps\.google\.|goo\.gl/maps)"#,
            options: [.regularExpression, .caseInsensitive]
        ) != nil
    }
}

enum AltaTexto {
    static let dominio = "experiencebt.com.mx"

    static func correoValido(_ s: String) -> Bool {
        s.range(of: #"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"#, options: .regularExpression) != nil
    }

    /// «Prueba Payasos» → «prueba-payasos», igual que en el panel.
    static func subdominio(_ s: String, escribiendo: Bool = false) -> String {
        var t = s.folding(options: .diacriticInsensitive, locale: Locale(identifier: "en_US_POSIX")).lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
        t = String(t.drop { $0 == "-" }.prefix(40))
        while !escribiendo, t.hasSuffix("-") { t.removeLast() }
        return t
    }
}
