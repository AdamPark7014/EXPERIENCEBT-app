import SwiftUI

/// Quién hizo qué, por día, con las mismas palabras que el panel. Igual en la consola y dentro de un evento.
/// Espejo de `ListaAuditoria.kt`.
struct ListaAuditoria<Cabecera: View>: View {

    let filas: [AuditEntry]
    let hayMas: Bool
    var cargando = false
    var error: String?
    var vacio = "Aquí verás quién hizo cada cambio y cuándo."
    let onMas: () -> Void
    @ViewBuilder let cabecera: () -> Cabecera

    @State private var filtro = FiltroAuditoria.todo

    /// Lo mismo, hecho seguido por la misma persona, es un renglón.
    private struct Movimiento: Identifiable {
        let primera: AuditEntry
        let accion: AccionAuditada
        var veces = 1
        var id: String { primera.id }
    }

    private struct Dia: Identifiable {
        let id: String
        let titulo: String
        var movimientos: [Movimiento] = []
    }

    private func dias() -> [Dia] {
        var dias: [Dia] = []
        for fila in filas {
            let accion = AccionAuditada.de(fila.action)
            guard accion.tema != .sistema, filtro.deja(accion) else { continue }
            let titulo = EbtFormat.parseDate(fila.createdAt).map { EbtFormat.diaRelativo($0) } ?? "Sin fecha"
            if dias.last?.titulo != titulo { dias.append(Dia(id: "\(titulo)-\(fila.id)", titulo: titulo)) }
            let d = dias.count - 1
            if let previo = dias[d].movimientos.last, previo.accion.texto == accion.texto, previo.primera.userName == fila.userName {
                dias[d].movimientos[dias[d].movimientos.count - 1].veces += 1
            } else {
                dias[d].movimientos.append(Movimiento(primera: fila, accion: accion))
            }
        }
        return dias
    }

    var body: some View {
        let dias = self.dias()
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                cabecera()
                if !filas.isEmpty { filtros }
                if dias.isEmpty {
                    EbtEmpty("Sin acciones", body: filtro == .todo ? vacio : "No hay acciones así entre las que se ven.")
                }
                ForEach(dias) { dia in
                    Text(dia.titulo)
                        .font(EbtTipo.modulo)
                        .foregroundStyle(EbtColors.paper)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.top, 20)
                        .padding(.bottom, 2)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(dia.movimientos) { renglon($0) }
                }
                PlatformMoreFooter(hasMore: hayMas, loading: cargando, error: error, onMore: onMas)
            }
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
            .columna()
        }
    }

    private var filtros: some View {
        let acciones = filas.map { AccionAuditada.de($0.action) }.filter { $0.tema != .sistema }
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                ForEach(FiltroAuditoria.allCases, id: \.self) { f in
                    let cuantas = acciones.filter { f.deja($0) }.count
                    if cuantas > 0 || f == .todo || f == filtro {
                        EbtFilterChip("\(f.rawValue) \(EbtFormat.int(cuantas))", isSelected: f == filtro) { filtro = f }
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    @ViewBuilder
    private func renglon(_ m: Movimiento) -> some View {
        let quien = m.primera.userName
        EbtRow(
            title: m.accion.texto,
            subtitle: (quien ?? "Automático") + (m.veces > 1 ? " · \(m.veces) veces" : ""),
            avatar: quien ?? "ExperienceBT"
        ) {
            Text(EbtFormat.time(m.primera.createdAt) ?? "")
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
        }
        EbtRowDivider()
    }
}

extension AccionAuditada {
    static func de(_ action: String) -> AccionAuditada {
        todas[action.uppercased()] ?? AccionAuditada("Otro cambio", .eventos)
    }
}

enum FiltroAuditoria: String, CaseIterable {
    case todo = "Todo", revisar = "Por revisar", dinero = "Ventas y dinero", eventos = "Eventos"
    case puerta = "Puerta y boletos", cuentas = "Cuentas"

    func deja(_ accion: AccionAuditada) -> Bool {
        switch self {
        case .todo: return true
        case .revisar: return accion.revisar
        case .dinero: return accion.tema == .dinero
        case .eventos: return accion.tema == .eventos
        case .puerta: return accion.tema == .puerta
        case .cuentas: return accion.tema == .cuentas
        }
    }
}
