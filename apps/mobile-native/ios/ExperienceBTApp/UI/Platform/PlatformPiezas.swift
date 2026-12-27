import SwiftUI

/*
 * La composición de la consola: qué viene, qué se cobró y qué falta. Espejo de
 * `PlatformPiezas.kt`. Tiene que verse bien también con una sola venta en el mes.
 */

// MARK: - Lo que viene

/// Lo próximo que le pasa a un evento: abre su venta o se celebra.
struct HitoEvento: Identifiable {
    let evento: EventCard
    let fecha: Date
    let abreVenta: Bool

    var id: String { evento.id }
    var dias: Int { EbtFormat.diasHasta(fecha) }

    init?(_ evento: EventCard, ahora: Date = Date()) {
        guard let empieza = EbtFormat.parseDate(evento.startsAt), empieza >= ahora else { return nil }
        self.evento = evento
        if evento.sale?.state.uppercased() == "ANNOUNCED", let venta = EbtFormat.parseDate(evento.salesStartAt), venta > ahora {
            fecha = venta
            abreVenta = true
        } else {
            fecha = empieza
            abreVenta = false
        }
    }

    /// Junto al número grande. Hoy no hay número.
    var rotulo: String {
        let dia = dias == 1 ? "día" : "días"
        return abreVenta ? "\(dia) para abrir\nla venta" : "\(dia) para\nel evento"
    }

    var hoy: String { abreVenta ? "Hoy abre\nla venta" : "Hoy es\nel evento" }

    static func proximos(_ eventos: [EventCard], organizationId: String?) -> [HitoEvento] {
        eventos
            .filter { organizationId == nil || $0.organization.id == organizationId }
            .filter { !["DRAFT", "CANCELLED", "CANCELED", "COMPLETED"].contains($0.status.uppercased()) }
            .compactMap { HitoEvento($0) }
            .sorted { $0.fecha < $1.fecha }
    }
}

/// El evento que sigue, con su arte a sangre y los días que faltan.
struct PortadaHito: View {
    let hito: HitoEvento
    /// Espacio para los controles de arriba.
    var arriba: CGFloat = 150
    let abrir: () -> Void

    var body: some View {
        Button(action: abrir) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .bottom, spacing: 12) {
                    if hito.dias > 0 {
                        Text("\(hito.dias)")
                            .font(.custom("InterTight-ExtraBold", size: 84, relativeTo: .largeTitle))
                            .lineLimit(1)
                            .minimumScaleFactor(0.6)
                            .padding(.vertical, -14)
                        Text(hito.rotulo).font(.subheadline.weight(.semibold)).fixedSize()
                    } else {
                        Text(hito.hoy).font(EbtTipo.heroe)
                    }
                }
                .dynamicTypeSize(...DynamicTypeSize.xLarge)
                HStack(spacing: EbtDimens.gap) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(hito.evento.title).font(EbtTipo.cifra).lineLimit(2)
                        Text([EbtFormat.fechaLarga(hito.fecha), hito.abreVenta ? nil : hito.evento.venue?.name].joinedNonEmpty() ?? "")
                            .font(.footnote)
                            .opacity(0.9)
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right")
                        .font(.body.weight(.semibold))
                        .foregroundStyle(Color.black)
                        .frame(width: 44, height: 44)
                        .background(Color.white, in: Circle())
                }
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 20)
            .padding(.top, arriba)
            .padding(.bottom, 42)
            .frame(maxWidth: .infinity, minHeight: 400, alignment: .bottomLeading)
            .background {
                ZStack {
                    EbtFotoEvento(url: hito.evento.image, nombre: hito.evento.title, letra: 150)
                    LinearGradient(
                        stops: [
                            .init(color: .black.opacity(0.42), location: 0),
                            .init(color: .black.opacity(0.02), location: 0.28),
                            .init(color: .black.opacity(0.10), location: 0.42),
                            .init(color: .black.opacity(0.84), location: 0.9)
                        ],
                        startPoint: .top, endPoint: .bottom
                    )
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([hito.evento.title, hito.dias > 0 ? "\(hito.dias) \(hito.rotulo)" : hito.hoy].joinedNonEmpty() ?? "")
        .accessibilityAddTraits(.isButton)
    }
}

/// Un evento en una lista corta: su foto y la cifra que hoy importa de él.
struct RenglonHito: View {
    let foto: String?
    let titulo: String
    let linea: String?
    let cifra: String
    let pie: String
    var color: Color = EbtColors.paper
    let abrir: () -> Void

    var body: some View {
        Button(action: abrir) {
            HStack(spacing: EbtDimens.gap) {
                EbtFotoEvento(url: foto, nombre: titulo)
                    .frame(width: 62, height: 62)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(titulo).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper).lineLimit(2)
                    if let linea, !linea.isEmpty { Text(linea).font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 1) {
                    Text(cifra).font(EbtTipo.modulo).foregroundStyle(color).lineLimit(1)
                    Text(pie).font(.caption).foregroundStyle(EbtColors.muted)
                }
                .fixedSize()
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 7)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Lo que se cobró

/// La cifra del periodo con su gráfica por día. Es la única superficie con color de la pantalla.
struct TarjetaVenta: View {
    let titulo: String
    let cifra: String
    /// A la derecha del número: la línea fuerte y la que la acompaña.
    var fuerte: String?
    var suave: String?
    let puntos: [EbtPunto]
    var alto: CGFloat = 40
    var conEjes = false
    var datos: [EbtDato] = []

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: EbtDimens.gap) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(titulo).font(.footnote).opacity(0.88)
                    Text(cifra).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.5)
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 3) {
                    if let fuerte { Text(fuerte).font(.subheadline.weight(.semibold)) }
                    if let suave { Text(suave).font(.footnote).opacity(0.88) }
                }
                .padding(.top, 2)
            }
            if puntos.count > 1 {
                barras.padding(.top, 8)
                if conEjes {
                    HStack {
                        Text(puntos[0].eje)
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count / 2].eje)
                        Spacer(minLength: 4)
                        Text(puntos[puntos.count - 1].eje)
                    }
                    .font(.caption)
                    .opacity(0.85)
                    .padding(.top, 7)
                }
            }
            if !datos.isEmpty {
                Rectangle().fill(.white.opacity(0.22)).frame(height: 1).padding(.vertical, 12)
                HStack(alignment: .top) {
                    ForEach(datos) { dato in
                        VStack(alignment: .leading, spacing: 1) {
                            Text(dato.cifra).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
                            Text(dato.nombre).font(.caption).opacity(0.88)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
            }
        }
        .foregroundStyle(.white)
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(EbtColors.cta, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Un día sin venta deja su marca: se ve el mes entero aunque solo haya vendido uno.
    private var barras: some View {
        let tope = max(puntos.map(\.valor).max() ?? 0, 0.01)
        return HStack(alignment: .bottom, spacing: puntos.count > 40 ? 1.5 : 4) {
            ForEach(puntos.indices, id: \.self) { i in
                let parte = CGFloat(max(puntos[i].valor, 0) / tope)
                Capsule()
                    .fill(.white.opacity(parte > 0 ? 1 : 0.28))
                    .frame(maxWidth: .infinity)
                    .frame(height: parte > 0 ? max(6, alto * parte) : 3)
            }
        }
        .frame(height: alto, alignment: .bottom)
        .accessibilityHidden(true)
    }
}

// MARK: - Cómo terminan las compras

/// En qué quedó una compra. La API deja «pendiente» para siempre la que nadie terminó de pagar.
enum CierreCompra: CaseIterable {
    case pagada, sinTerminar, rechazada

    /// El cobro se confirma dentro de estas horas; después ya nadie va a pagarla.
    static let plazo: TimeInterval = 6 * 60 * 60

    init(_ status: String?) {
        switch (status ?? "").uppercased() {
        case "COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED": self = .pagada
        case "FAILED", "CANCELLED", "CANCELED": self = .rechazada
        default: self = .sinTerminar
        }
    }

    var filtro: String {
        switch self {
        case .pagada: return "Pagadas"
        case .sinTerminar: return "Sin terminar"
        case .rechazada: return "Rechazadas"
        }
    }

    var color: Color {
        switch self {
        case .pagada: return Color(claro: 0x0B8A54, oscuro: 0x2FCB86)
        case .sinTerminar: return Color(ebtHex: 0xF2B33D)
        case .rechazada: return Color(claro: 0xE5484D, oscuro: 0xF0565B)
        }
    }

    var icono: String {
        switch self {
        case .pagada: return "checkmark"
        case .sinTerminar: return "clock"
        case .rechazada: return "xmark"
        }
    }

    /// Lo que se dice de una orden en su renglón.
    static func frase(status: String?, createdAt: String?, veces: Int) -> String {
        switch (status ?? "").uppercased() {
        case "COMPLETED": return "Pagada"
        case "REFUNDED": return "Reembolsada"
        case "PARTIALLY_REFUNDED": return "Reembolso parcial"
        case "CANCELLED", "CANCELED": return veces > 1 ? "\(veces) canceladas" : "Cancelada"
        case "FAILED": return veces > 1 ? "\(veces) intentos rechazados" : "Pago rechazado"
        case "PENDING":
            if let fecha = EbtFormat.parseDate(createdAt), Date().timeIntervalSince(fecha) < plazo { return "Esperando el pago" }
            return veces > 1 ? "\(veces) sin terminar de pagar" : "No terminó de pagar"
        default: return EbtFormat.statusLabel(status)
        }
    }
}

struct ResumenCompras: Equatable, Sendable {
    var pagadas = 0
    var sinTerminar = 0
    var rechazadas = 0

    var total: Int { pagadas + sinTerminar + rechazadas }

    func cuenta(_ cierre: CierreCompra) -> Int {
        switch cierre {
        case .pagada: return pagadas
        case .sinTerminar: return sinTerminar
        case .rechazada: return rechazadas
        }
    }

    mutating func sumar(_ status: String?, _ n: Int = 1) {
        switch CierreCompra(status) {
        case .pagada: pagadas += n
        case .sinTerminar: sinTerminar += n
        case .rechazada: rechazadas += n
        }
    }

    mutating func sumar(_ otro: ResumenCompras) {
        pagadas += otro.pagadas
        sinTerminar += otro.sinTerminar
        rechazadas += otro.rechazadas
    }
}

/// Barra partida en pagadas, sin terminar y rechazadas.
struct BarraCompras: View {
    let resumen: ResumenCompras
    var alto: CGFloat = 12

    var body: some View {
        let partes = CierreCompra.allCases.filter { resumen.cuenta($0) > 0 }
        GeometryReader { geo in
            let libre = geo.size.width - CGFloat(max(partes.count - 1, 0)) * 3
            // Lo poco también se ve: ninguna parte mide menos que su redondeo.
            let anchos = partes.map { max(alto, libre * CGFloat(resumen.cuenta($0)) / CGFloat(max(resumen.total, 1))) }
            let ajuste = libre / max(anchos.reduce(0, +), 1)
            HStack(spacing: 3) {
                ForEach(Array(partes.enumerated()), id: \.offset) { i, parte in
                    Rectangle().fill(parte.color).frame(width: anchos[i] * ajuste)
                }
            }
        }
        .frame(height: alto)
        .clipShape(Capsule())
        .accessibilityHidden(true)
    }
}

// MARK: - Cliente

/// De qué cliente es lo que se ve. Un botón y no una fila de filtros: casi siempre son «Todos».
struct PildoraCliente: View {
    var sobreFoto = false

    @ObservedObject private var scope = PlatformScope.shared

    var body: some View {
        if scope.orgs.count > 1 || scope.selected != nil {
            Menu {
                opcion("Todos los clientes", nil)
                ForEach(scope.orgs) { opcion($0.name, $0.id) }
            } label: {
                HStack(spacing: 6) {
                    Text(scope.name(of: scope.selected) ?? (sobreFoto ? "Todos los clientes" : "Todos")).lineLimit(1)
                    Image(systemName: "chevron.down").font(.caption.weight(.bold))
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(sobreFoto ? Color.white : EbtColors.paper)
                .padding(.horizontal, 14)
                .frame(height: 40)
                .background(sobreFoto ? Color.black.opacity(0.5) : EbtColors.surfaceHigh, in: Capsule())
                .frame(maxWidth: sobreFoto ? 230 : 150, minHeight: 44, alignment: sobreFoto ? .leading : .trailing)
                .contentShape(Rectangle())
            }
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
            .accessibilityLabel("Cliente: \(scope.name(of: scope.selected) ?? "todos")")
        }
    }

    private func opcion(_ nombre: String, _ id: String?) -> some View {
        Button { scope.select(id) } label: {
            if scope.selected == id { Label(nombre, systemImage: "checkmark") } else { Text(nombre) }
        }
    }
}

/// Periodos o modos, uno elegido: todos a la vista, sin deslizar.
struct EbtSegmentos<Valor: Hashable>: View {
    let opciones: [(valor: Valor, nombre: String)]
    @Binding var elegida: Valor

    var body: some View {
        HStack(spacing: 0) {
            ForEach(opciones.indices, id: \.self) { i in
                let opcion = opciones[i]
                let puesta = opcion.valor == elegida
                Button { elegida = opcion.valor } label: {
                    Text(opcion.nombre)
                        .font(.footnote.weight(.semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(puesta ? EbtColors.ink : EbtColors.paper)
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .background(puesta ? EbtColors.paper : Color.clear, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(puesta ? .isSelected : [])
            }
        }
        .padding(3)
        .background(EbtColors.surfaceHigh, in: RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
    }
}
