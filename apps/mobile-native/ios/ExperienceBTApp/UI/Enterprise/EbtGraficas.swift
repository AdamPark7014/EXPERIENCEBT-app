import SwiftUI

/*
 * Lo que se mira antes de leerse: la cifra principal, las graficas y la foto del
 * evento. Un solo violeta para los datos; los colores de estado solo dicen estado.
 * Espejo de `EbtGraficas.kt`.
 */

struct EbtDato: Identifiable, Equatable {
    let nombre: String
    let cifra: String
    var id: String { nombre }

    init(_ nombre: String, _ cifra: String) {
        self.nombre = nombre
        self.cifra = cifra
    }
}

/// La cifra por la que se abre la pantalla. Una por pantalla. `datos`: lo que la explica, a lo mas tres.
struct EbtCifraPrincipal: View {
    let label: String
    let value: String
    var detalle: String?
    /// Un `nil` es un dato que no llego: se omite.
    var datos: [EbtDato?] = []

    private var presentes: [EbtDato] { datos.compactMap { $0 } }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.subheadline.weight(.semibold))
            Text(value)
                .font(EbtTipo.heroe)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            if let detalle, !detalle.isEmpty {
                Text(detalle).font(.footnote).opacity(0.92)
            }
            if !presentes.isEmpty {
                Rectangle().fill(Color.white.opacity(0.24)).frame(height: 1)
                    .padding(.top, 14)
                    .padding(.bottom, 10)
                HStack(alignment: .top, spacing: EbtDimens.gap) {
                    ForEach(presentes) { dato in
                        VStack(alignment: .leading, spacing: 1) {
                            Text(dato.cifra).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                            Text(dato.nombre).font(.footnote).opacity(0.92)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
        .foregroundStyle(Color.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(EbtColors.principal)
        .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Un dia de una grafica: `eje` va abajo, `texto` es el valor escrito completo.
struct EbtPunto: Equatable {
    let eje: String
    let valor: Double
    let texto: String
}

/// Barras por dia. Tocar o arrastrar sobre una dice su dia y su valor; al llegar
/// se ve el dia mas alto. `corto`: como se escribe una cifra en el eje.
struct EbtBarrasPorDia: View {
    let puntos: [EbtPunto]
    let corto: (Double) -> String
    var alto: CGFloat = 176

    @State private var tocado: Int?

    private var masAlto: Int { puntos.indices.max { puntos[$0].valor < puntos[$1].valor } ?? 0 }

    private var tope: Double {
        let maximo = puntos.map(\.valor).max() ?? 0
        guard maximo > 0 else { return 1 }
        // 63,509 → 80,000: el eje termina en un numero que se lee de un vistazo.
        let base = pow(10, floor(log10(maximo)))
        return ([1, 2, 4, 5, 8, 10].first { $0 * base >= maximo } ?? 10) * base
    }

    var body: some View {
        if !puntos.isEmpty {
            let elegido = min(tocado ?? masAlto, puntos.count - 1)
            VStack(alignment: .leading, spacing: 0) {
                Text(puntos[elegido].texto)
                    .font(EbtTipo.cifra)
                    .foregroundStyle(EbtColors.paper)
                Text(elegido == masAlto ? "\(puntos[elegido].eje), el día más alto" : puntos[elegido].eje)
                    .font(.footnote)
                    .foregroundStyle(EbtColors.muted)
                HStack(alignment: .top, spacing: 8) {
                    barras(elegido)
                    VStack(alignment: .trailing) {
                        Text(corto(tope))
                        Spacer(minLength: 0)
                        Text(corto(tope / 2))
                        Spacer(minLength: 0)
                        Text(corto(0))
                    }
                    .font(.caption2)
                    .foregroundStyle(EbtColors.faint)
                }
                .frame(height: alto)
                .padding(.top, 14)
                HStack {
                    Text(puntos[0].eje)
                    if puntos.count > 2 {
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count / 2].eje)
                    }
                    if puntos.count > 1 {
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count - 1].eje)
                    }
                }
                .font(.caption2)
                .foregroundStyle(EbtColors.faint)
                .padding(.top, 6)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(puntos.map { "\($0.eje): \($0.texto)" }.joined(separator: ". "))
        }
    }

    private func barras(_ elegido: Int) -> some View {
        GeometryReader { geo in
            let paso = geo.size.width / CGFloat(puntos.count)
            let ancho = min(paso * 0.62, 28)
            ZStack(alignment: .bottomLeading) {
                VStack(spacing: 0) {
                    linea
                    Spacer(minLength: 0)
                    linea
                    Spacer(minLength: 0)
                    linea
                }
                ForEach(puntos.indices, id: \.self) { i in
                    let h = puntos[i].valor > 0 ? max(2, CGFloat(puntos[i].valor / tope) * geo.size.height) : 0
                    UnevenRoundedRectangle(topLeadingRadius: min(6, ancho / 2, h), topTrailingRadius: min(6, ancho / 2, h))
                        .fill(i == elegido ? EbtColors.grafica : EbtColors.graficaSuave)
                        .frame(width: ancho, height: h)
                        .offset(x: paso * CGFloat(i) + (paso - ancho) / 2)
                }
            }
            .contentShape(Rectangle())
            .onTapGesture { punto in
                tocado = min(max(Int(punto.x / paso), 0), puntos.count - 1)
            }
        }
    }

    private var linea: some View { Rectangle().fill(EbtColors.border).frame(height: 1) }
}

/// Que tan lleno va algo.
struct EbtAvance: View {
    let ratio: Double
    var color: Color = EbtColors.grafica
    var alto: CGFloat = 10

    var body: some View {
        GeometryReader { geo in
            Capsule().fill(EbtColors.surfaceHigh)
                .overlay(alignment: .leading) {
                    Capsule().fill(color).frame(width: geo.size.width * CGFloat(min(max(ratio, 0), 1)))
                }
                .clipShape(Capsule())
        }
        .frame(height: alto)
        .accessibilityHidden(true)
    }
}

/// Ocupacion en anillo, con el porcentaje al centro.
struct EbtAnillo: View {
    let ratio: Double
    let texto: String
    var lado: CGFloat = 116

    var body: some View {
        ZStack {
            Circle().stroke(EbtColors.surfaceHigh, lineWidth: 13)
            Circle().trim(from: 0, to: min(max(ratio, 0), 1))
                .stroke(EbtColors.grafica, style: StrokeStyle(lineWidth: 13, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text(texto)
                .font(EbtTipo.cifra)
                .foregroundStyle(EbtColors.paper)
                .minimumScaleFactor(0.7)
                .lineLimit(1)
                .padding(18)
        }
        .padding(6.5)
        .frame(width: lado, height: lado)
    }
}

/// Renglon con barra: nombre, valor y su parte del total. Para canales, zonas y comparaciones.
struct EbtBarra: View {
    let nombre: String
    let valor: String
    let ratio: Double
    var detalle: String?
    var color: Color = EbtColors.grafica

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack(spacing: EbtDimens.gapSmall) {
                Text(nombre)
                Spacer(minLength: 0)
                Text(valor)
            }
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(EbtColors.paper)
            EbtAvance(ratio: ratio, color: color)
            if let detalle, !detalle.isEmpty {
                Text(detalle).font(.footnote).foregroundStyle(EbtColors.muted)
            }
        }
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }
}

/// Verde con lugar, ambar desde 85 %, rojo lleno.
func tonoDeAforo(_ ratio: Double) -> EbtTone {
    if ratio >= 1 { return .danger }
    return ratio >= 0.85 ? .warning : .success
}

/// Dato con su punto de color: nunca el color solo.
struct EbtLeyenda: View {
    let nombre: String
    let valor: String
    let color: Color

    var body: some View {
        HStack(spacing: 8) {
            Circle().fill(color).frame(width: 10, height: 10)
            Text(nombre).font(.subheadline).foregroundStyle(EbtColors.muted)
            Spacer(minLength: 0)
            Text(valor).font(.subheadline.weight(.semibold)).foregroundStyle(EbtColors.paper)
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

/// Tarjeta de aforo: anillo y su explicacion. La usan Resumen y Canales.
struct EbtTarjetaAforo: View {
    let titulo: String
    let linea: String?
    let inventario: JsonObject

    var body: some View {
        let ocupacion = JsonMaps.num(inventario, "occupancyPercent")
        EbtCard {
            EbtSectionHeader(titulo, subtitle: linea)
            HStack(spacing: 20) {
                EbtAnillo(ratio: (ocupacion ?? 0) / 100, texto: ocupacion.map { EbtFormat.percent($0 / 100) } ?? "—")
                VStack(spacing: 2) {
                    EbtLeyenda(nombre: "Vendidos", valor: EbtFormat.int(JsonMaps.int(inventario, "sold")), color: EbtColors.grafica)
                    EbtLeyenda(nombre: "Apartados", valor: EbtFormat.int(JsonMaps.int(inventario, "held")), color: EbtColors.warning)
                    EbtLeyenda(nombre: "Disponibles", valor: EbtFormat.int(JsonMaps.int(inventario, "available")), color: EbtColors.borderStrong)
                }
            }
            .padding(.top, 4)
        }
    }
}

// MARK: - Foto

/// Foto del evento. Sin foto (o mientras carga) queda el degradado de la marca, nunca un hueco gris.
struct EbtFotoEvento: View {
    let url: String?

    var body: some View {
        // El degradado manda en el tamano: una foto con `scaledToFill` empujaria a sus vecinos.
        EbtColors.principal
            .overlay {
                if let ruta = ApiUrls.imageURL(url) {
                    AsyncImage(url: ruta, transaction: Transaction(animation: .easeOut(duration: 0.2))) { fase in
                        if let imagen = fase.image { imagen.resizable().scaledToFill() }
                    }
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

/// Portada: la foto del evento con su nombre encima.
struct EbtPortada: View {
    let url: String?
    let titulo: String
    let linea: String?
    var estado: String?
    var tono: EbtTone = .neutral

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(titulo)
                .font(EbtTipo.pantalla)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
            if let linea, !linea.isEmpty { Text(linea).font(.subheadline) }
        }
        .foregroundStyle(Color.white)
        .multilineTextAlignment(.leading)
        .padding(.horizontal, 18)
        .padding(.top, 56)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, minHeight: 196, alignment: .bottomLeading)
        .background {
            ZStack {
                EbtFotoEvento(url: url)
                LinearGradient(
                    stops: [
                        .init(color: .black.opacity(0.10), location: 0),
                        .init(color: .black.opacity(0.25), location: 0.35),
                        .init(color: .black.opacity(0.86), location: 1)
                    ],
                    startPoint: .top, endPoint: .bottom
                )
            }
        }
        .overlay(alignment: .topLeading) {
            if let estado { EbtEstadoSobreFoto(texto: estado, tono: tono).padding(14) }
        }
        .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: EbtDimens.radius, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([titulo, linea, estado].joinedNonEmpty() ?? titulo)
    }
}

/// Estado encima de una foto: placa solida para que se lea sobre cualquier imagen.
struct EbtEstadoSobreFoto: View {
    let texto: String
    let tono: EbtTone

    var body: some View {
        HStack(spacing: 6) {
            EbtStatusDot(tono)
            Text(texto)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(tono == .neutral ? EbtColors.paper : tono.fg)
        }
        .padding(.horizontal, 11)
        .padding(.vertical, 5)
        .background(Capsule().fill(EbtColors.surface))
    }
}
