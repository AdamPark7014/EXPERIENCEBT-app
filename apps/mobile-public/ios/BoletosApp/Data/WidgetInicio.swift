import SwiftUI
import UIKit
import WidgetKit

/// Lo que la app le deja al widget «Tu próximo boleto»: las compras que siguen, con la foto y los colores de su evento.
extension Modelo {
    private static let maximoWidget = 3

    private var paraWidget: [OrdenGuardada] {
        Array(pagadas.filter(\.qrListo).sorted { ($0.iniciaEvento ?? .distantFuture) < ($1.iniciaEvento ?? .distantFuture) }.prefix(Self.maximoWidget))
    }

    /// Cambia cuando el widget se tiene que volver a pintar.
    var firmaWidget: [String] {
        paraWidget.map { o in
            "\(o.publicId)|\(o.titulo)|\(o.iniciaEvento?.timeIntervalSince1970 ?? 0)|\(o.accesos)|\(o.marca?.primario ?? "")|\(imagenPase(o) ?? "")"
        }
    }

    @MainActor func resumenesWidget() async -> [ResumenBoleto] {
        var lista: [ResumenBoleto] = []
        for o in paraWidget {
            let m = o.marca
            var r = ResumenBoleto(orden: o.publicId, titulo: o.titulo, cuando: "", lugar: "", inicia: o.iniciaEvento, termina: o.terminaEvento,
                                  zona: o.zonaEvento, profundo: m?.profundo ?? "#15181d", vivo: m.map { $0.acento ?? $0.primario } ?? "#1d4ed8")
            if let inicia = o.iniciaEvento {
                if let fin = o.terminaEvento, fin > inicia, Falta.variosDias(inicia, fin, en: o.zonaEvento) {
                    r.cuando = Formato.rangoFechas(inicia, fin, en: o.zonaEvento)
                } else {
                    r.cuando = "\(Formato.diaCorto(inicia, en: o.zonaEvento)), \(Formato.horaSede(inicia, en: o.zonaEvento))"
                }
            }
            let pases = o.pases?.pases ?? []
            r.lugar = (pases.count == 1 ? pases[0].lugar : nil) ?? (pases.count == 1 ? "1 boleto" : "\(pases.count) boletos")
            // Un cartel ya trae sus letras: detrás del texto no se leería ninguno. Se queda el color.
            let e = EncuadreImagen.leer(imagenPase(o) ?? "")
            if e.tipo == .foto, let foto = await Self.fotoWidget(e.src) {
                r.foto = foto
                r.x = e.x
                r.y = e.y
            }
            lista.append(r)
        }
        return lista
    }

    @MainActor func actualizarWidget() async {
        let lista = await resumenesWidget()
        guard !Task.isCancelled, lista != BuzonWidget.leer(), BuzonWidget.guardar(lista) else { return }
        WidgetCenter.shared.reloadAllTimelines()
    }

    /// La foto en JPEG y chica: un widget tiene muy poca memoria.
    private static func fotoWidget(_ ref: String) async -> Data? {
        let caja = CGSize(width: 640, height: 320)
        let imagen: UIImage?
        if ref.hasPrefix("https://"), let url = URL(string: ref) {
            imagen = await Imagenes.cargar(url, caja: caja, llenar: true)
        } else {
            imagen = ref.isEmpty ? nil : UIImage(named: ref.hasPrefix("asset:") ? String(ref.dropFirst(6)) : ref)
        }
        guard let imagen, imagen.size.width > 0, imagen.size.height > 0 else { return nil }
        let k = min(1, max(caja.width / imagen.size.width, caja.height / imagen.size.height))
        let tam = CGSize(width: (imagen.size.width * k).rounded(), height: (imagen.size.height * k).rounded())
        let formato = UIGraphicsImageRendererFormat()
        formato.scale = 1
        formato.opaque = true
        return UIGraphicsImageRenderer(size: tam, format: formato).jpegData(withCompressionQuality: 0.72) { _ in
            imagen.draw(in: CGRect(origin: .zero, size: tam))
        }
    }

    /// `experiencebt://atajo/orden?id=EBT-…`: el toque en el widget.
    @MainActor func abrirWidget(_ url: URL) -> Bool {
        guard url.scheme == "experiencebt", url.host() == "atajo" else { return false }
        let orden = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "id" }?.value
        abrirAtajo(url.lastPathComponent == "orden" ? .orden : .cartera, orden: orden)
        return true
    }
}

#if DEBUG
/// Solo capturas (`-pantalla widget`): el widget en sus dos tamaños, con boleto y sin él.
struct MuestraWidget: View {
    @Environment(Modelo.self) private var modelo
    @State private var resumen: ResumenBoleto?

    static var pedida: Bool { UserDefaults.standard.string(forKey: "pantalla") == "widget" }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            cara(resumen, CGSize(width: 345, height: 162))
            HStack(spacing: 21) {
                cara(resumen, CGSize(width: 162, height: 162))
                cara(nil, CGSize(width: 162, height: 162))
            }
            cara(nil, CGSize(width: 345, height: 162))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(hex: 0x7C8AA5))
        .task { resumen = await modelo.resumenesWidget().first }
    }

    private func cara(_ r: ResumenBoleto?, _ tam: CGSize) -> some View {
        CaraBoleto(resumen: r, ahora: .now, ancha: tam.width > 200)
            .frame(width: tam.width, height: tam.height)
            .background { FondoBoleto(resumen: r) }
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
}
#endif
