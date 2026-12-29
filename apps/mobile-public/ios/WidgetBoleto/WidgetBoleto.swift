import SwiftUI
import WidgetKit

/// «Tu próximo boleto» en la pantalla de inicio y en la de bloqueo. No usa la red: pinta lo último que dejó la app.
struct EntradaBoleto: TimelineEntry {
    let date: Date
    let resumen: ResumenBoleto?
}

struct ProveedorBoleto: TimelineProvider {
    func placeholder(in context: Context) -> EntradaBoleto { EntradaBoleto(date: .now, resumen: nil) }

    func getSnapshot(in context: Context, completion: @escaping (EntradaBoleto) -> Void) {
        completion(EntradaBoleto(date: .now, resumen: ResumenBoleto.siguiente(BuzonWidget.leer(), .now)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<EntradaBoleto>) -> Void) {
        let lista = BuzonWidget.leer()
        let entradas = ResumenBoleto.cambios(lista, desde: .now).map { EntradaBoleto(date: $0, resumen: ResumenBoleto.siguiente(lista, $0)) }
        completion(Timeline(entries: entradas, policy: .atEnd))
    }
}

struct VistaWidget: View {
    @Environment(\.widgetFamily) private var familia
    @Environment(\.widgetRenderingMode) private var modo
    let entrada: EntradaBoleto

    var body: some View {
        Group {
            if familia == .accessoryRectangular {
                bloqueo.containerBackground(for: .widget) { Color.clear }
            } else {
                CaraBoleto(resumen: entrada.resumen, ahora: entrada.date, ancha: familia != .systemSmall, aColor: modo == .fullColor)
                    .containerBackground(for: .widget) { FondoBoleto(resumen: entrada.resumen) }
            }
        }
        .widgetURL(URL(string: entrada.resumen.map { "experiencebt://atajo/orden?id=\($0.orden)" } ?? "experiencebt://atajo/cartera"))
    }

    private var bloqueo: some View {
        HStack(spacing: 8) {
            Image(systemName: "qrcode").font(.system(size: 26, weight: .semibold)).widgetAccentable()
            VStack(alignment: .leading, spacing: 1) {
                Text(entrada.resumen?.titulo ?? "Tu próximo boleto").font(.headline).lineLimit(1).widgetAccentable()
                Text(entrada.resumen?.cuenta(entrada.date) ?? "Aparece aquí al comprar").font(.subheadline).lineLimit(1)
                if let r = entrada.resumen { Text(r.cuando).font(.caption).lineLimit(1).minimumScaleFactor(0.8) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }
}

@main
struct WidgetBoleto: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "boleto", provider: ProveedorBoleto()) { VistaWidget(entrada: $0) }
            .configurationDisplayName("Tu próximo boleto")
            .description("Cuánto falta para tu evento y su código QR a un toque.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
            .contentMarginsDisabled()
    }
}
