import MapKit
import SwiftUI

/// Colores de los módulos: el mismo tema tiene el mismo color en toda la app. Dan ≥ 4.5:1 con el blanco del ícono.
enum ColorModulo {
    static let boleto = Color(hex: 0x6741D9)
    static let lugar = Color(hex: 0x0B7A4B)
    static let fecha = Color(hex: 0xC2255C)
    static let persona = Color(hex: 0x1864AB)
    static let magia = Color(hex: 0x9C36B5)
    static let mapa = Color(hex: 0x0B7285)
    static let aviso = Color(hex: 0xC2410C)
    static let neutro = Color(hex: 0x495057)
}

/// Un acceso del mosaico: siempre abre algo que ya existe en la app.
struct AccesoRapido: Identifiable {
    let titulo: String
    let icono: String
    let color: Color
    var globo = 0
    let accion: () -> Void
    var id: String { titulo }
}

/// Algo con fecha en «Lo que sigue».
struct Hito: Identifiable {
    let cuando: Date
    let titulo: String
    let detalle: String
    let color: Color
    var id: String { titulo }
}

/// Cuánto falta, en días de calendario de la sede: «mañana» es mañana aunque falten 10 horas.
enum Falta {
    private static var calendario: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.locale = Locale(identifier: "es_MX")
        c.timeZone = Formato.zonaSede
        return c
    }

    static func dias(_ fecha: Date, desde ahora: Date = .now) -> Int {
        let c = calendario
        return max(0, c.dateComponents([.day], from: c.startOfDay(for: ahora), to: c.startOfDay(for: fecha)).day ?? 0)
    }

    static func texto(_ fecha: Date, desde ahora: Date = .now) -> String {
        let d = dias(fecha, desde: ahora)
        if d > 1 { return "en \(d) días" }
        if d == 1 { return "mañana" }
        let min = Int(fecha.timeIntervalSince(ahora) / 60)
        if min <= 0 { return "ahora" }
        return min < 60 ? "en \(min) min" : "hoy"
    }

    static func variosDias(_ inicio: Date, _ fin: Date) -> Bool {
        // Un evento que cierra de madrugada sigue siendo del mismo día.
        dias(fin.addingTimeInterval(-6 * 3600), desde: inicio) > 0
    }

    static func hoja(_ fecha: Date) -> (mes: String, dia: String) {
        let c = calendario
        let mes = c.shortMonthSymbols[c.component(.month, from: fecha) - 1].replacingOccurrences(of: ".", with: "")
        return (String(mes.prefix(3)).uppercased(), "\(c.component(.day, from: fecha))")
    }

    static var saludo: String {
        switch Calendar.current.component(.hour, from: .now) {
        case 5...11: "Buenos días"
        case 12...18: "Buenas tardes"
        default: "Buenas noches"
        }
    }

    static var hoyLargo: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "es_MX")
        f.dateFormat = "EEEE d 'de' MMMM"
        let s = f.string(from: .now)
        return s.prefix(1).uppercased() + s.dropFirst()
    }
}

/// Fecha, saludo y lo que está pendiente en una línea; a la derecha, la cuenta.
struct CabeceraInicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let resumen: String

    var body: some View {
        let nombre = modelo.cuenta?.nombre.split(separator: " ").first.map(String.init)
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: Medida.s) {
                Image("ebt_marca").resizable().scaledToFit().frame(width: 24, height: 24).accessibilityHidden(true)
                Text(Falta.hoyLargo).font(Tipo.secundario()).foregroundStyle(p.apagado)
                Spacer(minLength: 0)
                Button { modelo.cuentaAbierta = true } label: {
                    ZStack {
                        Circle().fill(nombre == nil ? p.superficie : ColorModulo.persona)
                        if let nombre {
                            Text(String(nombre.prefix(1)).uppercased()).font(Tipo.renglon()).foregroundStyle(.white)
                        } else {
                            Image(systemName: "person").font(.system(size: 18, weight: .semibold)).foregroundStyle(p.texto)
                        }
                    }
                    .frame(width: 40, height: 40)
                    .dynamicTypeSize(...DynamicTypeSize.large)
                    .frame(width: Medida.toque, height: Medida.toque)
                    .contentShape(Circle())
                }
                .buttonStyle(Presionable())
                .accessibilityLabel(nombre == nil ? "Entrar a tu cuenta" : "Tu cuenta")
            }
            Text(nombre.map { "\(Falta.saludo), \($0)" } ?? Falta.saludo)
                .font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(p.texto)
                .lineLimit(2).minimumScaleFactor(0.7)
                .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                .accessibilityAddTraits(.isHeader)
            Text(resumen).font(Tipo.cuerpo()).foregroundStyle(p.apagado)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Días que faltan dentro de un anillo que se va llenando conforme se acerca la fecha.
struct AnilloDias: View {
    @Environment(\.paleta) private var p
    let cuando: Date

    var body: some View {
        let dias = Falta.dias(cuando)
        // Se llena a lo largo de 180 días: lejos, apenas un arco; el día del evento, completo.
        let avance = min(1, max(0.06, 1 - Double(dias) / 180))
        ZStack {
            Circle().stroke(p.superficie2, lineWidth: 6)
            Circle().trim(from: 0, to: avance)
                .stroke(p.acento, style: StrokeStyle(lineWidth: 6, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if dias == 0 {
                Text("Hoy").font(Tipo.renglon()).foregroundStyle(p.texto)
            } else {
                VStack(spacing: -2) {
                    Text("\(dias)").font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(p.texto)
                    Text(dias == 1 ? "día" : "días").font(Tipo.nota()).foregroundStyle(p.apagado)
                }
            }
        }
        .padding(3)
        .frame(width: 68, height: 68)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .accessibilityHidden(true)
    }
}

/// Contador rojo de pendientes, el mismo en el mosaico y en la barra.
struct Globo: View {
    @Environment(\.paleta) private var p
    let n: Int
    var body: some View {
        Text(n > 9 ? "9+" : "\(n)").font(Tipo.etiqueta()).foregroundStyle(.white)
            .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
            .background(Capsule().fill(Color(hex: 0xD6223B)))
            .padding(2).background(Capsule().fill(p.superficie))
            .dynamicTypeSize(...DynamicTypeSize.large)
            .accessibilityHidden(true)
    }
}

/// Mosaico de accesos con color por tema. Con letra grande baja a 3 o 2 columnas para que nada se corte.
struct MosaicoAccesos: View {
    @Environment(\.paleta) private var p
    @Environment(\.dynamicTypeSize) private var letra
    let accesos: [AccesoRapido]

    var body: some View {
        let columnas = letra.isAccessibilitySize ? 2 : (letra > .large ? 3 : 4)
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 2, alignment: .top), count: columnas), spacing: Medida.xs) {
            ForEach(accesos) { a in
                Button(action: a.accion) {
                    VStack(spacing: 6) {
                        Image(systemName: a.icono).font(.system(size: 22, weight: .semibold)).foregroundStyle(.white)
                            .frame(width: 52, height: 52)
                            .background {
                                RoundedRectangle(cornerRadius: 17, style: .continuous).fill(a.color)
                                    .overlay {
                                        RoundedRectangle(cornerRadius: 17, style: .continuous)
                                            .fill(LinearGradient(colors: [.white.opacity(0.12), .clear], startPoint: .topLeading, endPoint: .bottomTrailing))
                                    }
                            }
                            .overlay(alignment: .topTrailing) {
                                if a.globo > 0 { Globo(n: a.globo).offset(x: 9, y: -7) }
                            }
                        Text(a.titulo).font(Tipo.nota()).foregroundStyle(p.texto)
                            .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.85)
                    }
                    .padding(.vertical, Medida.s)
                    .frame(maxWidth: .infinity, minHeight: 88, alignment: .top)
                    .contentShape(Rectangle())
                }
                .buttonStyle(Presionable())
                .accessibilityLabel(a.globo > 0 ? "\(a.titulo), \(a.globo) por ver" : a.titulo)
            }
        }
        .padding(.horizontal, Medida.s).padding(.vertical, Medida.m)
        .tarjeta(radio: Medida.radioPase)
    }
}

/// «Lo que sigue»: cada fecha importante con su hoja de calendario.
struct LoQueSigue: View {
    @Environment(\.paleta) private var p
    let hitos: [Hito]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(hitos) { h in
                let hoja = Falta.hoja(h.cuando)
                HStack(spacing: Medida.m) {
                    VStack(spacing: 0) {
                        Text(hoja.mes).font(Tipo.etiqueta()).foregroundStyle(.white)
                            .frame(maxWidth: .infinity).padding(.vertical, 2).background(h.color)
                        Text(hoja.dia).font(Tipo.dato(22, relativeTo: .title2)).foregroundStyle(p.texto).padding(.vertical, 2)
                    }
                    .frame(width: 52)
                    .background(p.superficie2)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .dynamicTypeSize(...DynamicTypeSize.large)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(h.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                        Text(h.detalle).font(Tipo.secundario()).foregroundStyle(p.apagado)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, Medida.l).padding(.vertical, Medida.s)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.vertical, Medida.s)
        .tarjeta(radio: Medida.radioPase)
    }
}

/// La sede con su mapa real. Sin coordenadas en la API las busca Apple Mapas; si no las halla, queda solo el texto.
struct TarjetaSede: View {
    @Environment(\.paleta) private var p
    let sede: String
    let direccion: String?
    let consulta: String
    /// Coordenadas de la API, si el evento las trae.
    let punto: CLLocationCoordinate2D?
    let abrir: () -> Void
    @State private var hallado: CLLocationCoordinate2D?

    var body: some View {
        Button(action: abrir) {
            VStack(alignment: .leading, spacing: 0) {
                if let c = punto ?? hallado {
                    Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 900, longitudinalMeters: 900)), interactionModes: []) {
                        Marker(sede, coordinate: c).tint(ColorModulo.lugar)
                    }
                    .frame(height: 150)
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                }
                FilaGrupo(icono: "mappin.and.ellipse", titulo: sede, detalle: direccion?.isEmpty == false ? direccion : "Abrir en Mapas", accesorio: .externo)
            }
            .tarjeta(radio: Medida.radioPase)
        }
        .buttonStyle(Presionable())
        .accessibilityHint("Abre Mapas con la ruta")
        .task(id: consulta) {
            guard punto == nil, !consulta.isEmpty else { return }
            let pedido = MKLocalSearch.Request()
            pedido.naturalLanguageQuery = consulta
            hallado = try? await MKLocalSearch(request: pedido).start().mapItems.first?.placemark.coordinate
        }
    }
}
