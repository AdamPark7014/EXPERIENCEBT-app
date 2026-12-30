import SwiftUI

/*
 * Las órdenes, igual en la consola y dentro de un evento: cuánto se cobró, cómo
 * terminaron y, por día, quién compró.
 */

/// Cómo terminó: palomita, reloj o cruz en su color.
struct SelloCierre: View {
    let cierre: CierreCompra
    var lado: CGFloat = 20
    /// Se cobró y se devolvió: cuenta con las pagadas, pero su sello no puede ser una palomita verde.
    var devuelta = false

    var body: some View {
        Image(systemName: devuelta ? "arrow.uturn.backward" : cierre.icono)
            .font(.system(size: lado / 2, weight: .heavy))
            .foregroundStyle(cierre == .sinTerminar ? Color.black : Color.white)
            .frame(width: lado, height: lado)
            .background(devuelta ? Color(ebtHex: 0x6B7280) : cierre.color, in: Circle())
    }
}

/// Lo primero de una orden: de qué evento es, cómo quedó y cuánto fue.
struct CabeceraOrden: View {
    let foto: String?
    let evento: String
    let folio: String
    let status: String?
    let createdAt: String?
    let total: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                SelloCierre(cierre: CierreCompra(status), lado: 26, devuelta: status?.uppercased() == "REFUNDED")
                Text(CierreCompra.frase(status: status, createdAt: createdAt, veces: 1)).font(.subheadline.weight(.semibold))
            }
            Text(total).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.5)
            Text(evento).font(.headline)
            Text("Folio \(EbtFormat.folio(folio))").font(.footnote).opacity(0.9)
        }
        .foregroundStyle(.white)
        .padding(18)
        .padding(.top, 70)
        .frame(maxWidth: .infinity, minHeight: 250, alignment: .bottomLeading)
        .background {
            ZStack {
                EbtFotoEvento(url: foto, nombre: evento, letra: 96)
                LinearGradient(
                    stops: [.init(color: .black.opacity(0.08), location: 0), .init(color: .black.opacity(0.5), location: 0.42), .init(color: .black.opacity(0.86), location: 1)],
                    startPoint: .top, endPoint: .bottom
                )
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct ListaOrdenes<Pie: View>: View {

    let filas: [OrderRowView]
    /// Quedan órdenes sin traer: la suma es solo de las que se ven.
    let hayMas: Bool
    var fotos: [String: String?] = [:]
    /// Dentro de un evento, su nombre sobra en cada renglón.
    var conEvento = true
    /// Busca en todas las compras, también las que no se han traído.
    let buscarEnTodas: (String) async throws -> [OrderRowView]
    let abrir: (String) -> Void
    @ViewBuilder let pie: () -> Pie

    @State private var query = ""
    @State private var filtro: CierreCompra?
    @State private var abiertos: Set<String> = []
    @State private var halladas: Halladas?

    /// Lo que encontró el servidor para un texto.
    private struct Halladas: Equatable {
        let texto: String
        var filas: [OrderRowView] = []
        var fallo = false
    }

    private var aguja: String { query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
    private var deTodas: Halladas? { halladas?.texto == aguja ? halladas : nil }
    private var buscando: Bool { aguja.count >= 3 && deTodas == nil }

    // MARK: Agrupar

    /// Los intentos seguidos de la misma persona, en el mismo evento y con el mismo final, son un renglón.
    private struct Grupo: Identifiable {
        var filas: [OrderRowView]
        var id: String { filas[0].id }
        var primera: OrderRowView { filas[0] }
    }

    private struct Dia: Identifiable {
        let id: String
        let titulo: String
        var cobrado = 0.0
        var grupos: [Grupo] = []
    }

    private func dias(_ filas: [OrderRowView]) -> [Dia] {
        var dias: [Dia] = []
        for fila in filas {
            let titulo = EbtFormat.parseDate(fila.createdAt).map { EbtFormat.diaRelativo($0) } ?? "Sin fecha"
            if dias.last?.titulo != titulo { dias.append(Dia(id: "\(titulo)-\(fila.id)", titulo: titulo)) }
            let ultimo = dias.count - 1
            if fila.status?.uppercased() == "COMPLETED" { dias[ultimo].cobrado += fila.total ?? 0 }
            if let previo = dias[ultimo].grupos.last?.primera, CierreCompra(fila.status) != .pagada, previo.status == fila.status,
               previo.eventId == fila.eventId, comprador(previo) == comprador(fila) {
                dias[ultimo].grupos[dias[ultimo].grupos.count - 1].filas.append(fila)
            } else {
                dias[ultimo].grupos.append(Grupo(filas: [fila]))
            }
        }
        return dias
    }

    private func comprador(_ fila: OrderRowView) -> String {
        fila.buyerName ?? fila.buyerEmail ?? "Sin datos del comprador"
    }

    private func matches(_ row: OrderRowView) -> Bool {
        let needle = aguja
        guard !needle.isEmpty else { return true }
        let fields: [String?] = [row.publicId, row.buyerName, row.buyerEmail, row.eventTitle]
        return fields.contains { $0?.lowercased().contains(needle) == true }
    }

    /// Lo que coincide aquí y lo que halló el servidor, de la más nueva a la más vieja.
    private var visibles: [OrderRowView] {
        var juntas = filas.filter { matches($0) }
        if let deTodas {
            let aqui = Set(juntas.map(\.id))
            juntas += deTodas.filas.filter { !aqui.contains($0.id) }
            juntas.sort { (EbtFormat.parseDate($0.createdAt) ?? .distantPast) > (EbtFormat.parseDate($1.createdAt) ?? .distantPast) }
        }
        guard let filtro else { return juntas }
        return juntas.filter { CierreCompra($0.status) == filtro }
    }

    @MainActor
    private func buscar() async {
        let texto = aguja
        guard texto.count >= 3 else { return }
        try? await Task.sleep(nanoseconds: 350_000_000)
        guard !Task.isCancelled else { return }
        do {
            let filas = try await buscarEnTodas(texto)
            if !Task.isCancelled { halladas = Halladas(texto: texto, filas: filas) }
        } catch {
            if !Task.isCancelled { halladas = Halladas(texto: texto, fallo: true) }
        }
    }

    // MARK: Lista

    var body: some View {
        lista.task(id: aguja) { await buscar() }.onAppear {
            // Lo que se buscó desde «Módulos» llega ya escrito.
            guard conEvento, let buscada = PlatformScope.shared.ventaBuscada else { return }
            PlatformScope.shared.ventaBuscada = nil
            query = buscada
        }
    }

    private var lista: some View {
        let visibles = self.visibles
        var resumen = ResumenCompras()
        filas.forEach { resumen.sumar($0.status) }
        return ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                cabecera(resumen).padding(.horizontal, EbtDimens.gutter)
                filtros(resumen).padding(.top, 14)
                EbtBuscador(conEvento ? "Buscar por comprador, evento o folio" : "Buscar por comprador, correo o folio", text: $query)
                    .padding(.horizontal, EbtDimens.gutter)
                    .padding(.top, EbtDimens.gap)
                if buscando || deTodas?.fallo == true {
                    Text(buscando ? "Buscando en todas las compras…" : "Solo se buscó entre las que ya se ven: no hubo conexión con el resto.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                        .padding(.horizontal, EbtDimens.gutter)
                        .padding(.top, EbtDimens.gapSmall)
                }
                if visibles.isEmpty, !buscando {
                    EbtEmpty(
                        "Sin resultados",
                        body: query.isEmpty ? "No hay compras así entre las que se ven." : "Ninguna orden coincide con «\(query)».",
                        actionLabel: "Ver todas",
                        onAction: { query = ""; filtro = nil }
                    )
                }
                ForEach(dias(visibles)) { dia in
                    encabezado(dia)
                    ForEach(dia.grupos) { grupo in
                        renglon(grupo, foto: grupo.primera.eventId.flatMap { fotos[$0] ?? nil })
                        if grupo.filas.count > 1, abiertos.contains(grupo.id) {
                            ForEach(grupo.filas) { intento($0) }
                        }
                    }
                }
                if aguja.isEmpty { pie() }
            }
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
            .columna()
        }
    }

    /// Suma lo que está en la lista; si hay más páginas, lo dice.
    private func cabecera(_ resumen: ResumenCompras) -> some View {
        let cobrado = filas.reduce(0.0) { $0 + ($1.status?.uppercased() == "COMPLETED" ? $1.total ?? 0 : 0) }
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(hayMas ? "Cobrado en las últimas \(filas.count)" : "Cobrado").font(.footnote).opacity(0.75)
                    Text(EbtFormat.moneyCorto(cobrado)).font(EbtTipo.heroe).lineLimit(1).minimumScaleFactor(0.5)
                }
                Spacer(minLength: EbtDimens.gap)
                VStack(alignment: .trailing, spacing: 2) {
                    Text("Se pagaron").font(.footnote).opacity(0.75)
                    Text("\(EbtFormat.int(resumen.pagadas)) de \(EbtFormat.int(resumen.total))").font(.headline)
                }
            }
            BarraCompras(resumen: resumen, alto: 10)
        }
        .tarjetaEbt(oscura: true)
        .accessibilityElement(children: .combine)
    }

    private func filtros(_ resumen: ResumenCompras) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: EbtDimens.gapSmall) {
                EbtFilterChip("Todas \(EbtFormat.int(resumen.total))", isSelected: filtro == nil) { filtro = nil }
                ForEach(CierreCompra.allCases.filter { resumen.cuenta($0) > 0 }, id: \.self) { cierre in
                    EbtFilterChip("\(cierre.filtro) \(EbtFormat.int(resumen.cuenta(cierre)))", isSelected: filtro == cierre) { filtro = cierre }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
        }
    }

    private func encabezado(_ dia: Dia) -> some View {
        VStack(spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(dia.titulo).font(EbtTipo.modulo).foregroundStyle(EbtColors.paper)
                Spacer(minLength: EbtDimens.gap)
                Text(dia.cobrado > 0 ? "\(EbtFormat.moneyCorto(dia.cobrado)) cobrado" : "Nada cobrado")
                    .font(.footnote.weight(dia.cobrado > 0 ? .semibold : .regular))
                    .foregroundStyle(dia.cobrado > 0 ? EbtColors.success : EbtColors.muted)
            }
            EbtDivider()
        }
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.top, 20)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func renglon(_ grupo: Grupo, foto: String?) -> some View {
        let fila = grupo.primera
        let cierre = CierreCompra(fila.status)
        let varias = grupo.filas.count > 1
        let hora = varias ? nil : EbtFormat.time(fila.createdAt)
        return Button {
            if !varias { abrir(fila.id); return }
            withAnimation(.easeOut(duration: 0.18)) {
                if abiertos.remove(grupo.id) == nil { abiertos.insert(grupo.id) }
            }
        } label: {
            HStack(spacing: EbtDimens.gap) {
                EbtFotoEvento(url: foto, nombre: fila.eventTitle ?? "")
                    .frame(width: 52, height: 52)
                    .clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                    .saturation(cierre == .pagada ? 1 : 0)
                    .opacity(cierre == .pagada ? 1 : 0.7)
                    .overlay(alignment: .bottomTrailing) {
                        SelloCierre(cierre: cierre, devuelta: fila.status?.uppercased() == "REFUNDED")
                            .accessibilityLabel(varias ? "" : "Folio \(EbtFormat.folio(fila.publicId))")
                            .overlay { Circle().strokeBorder(EbtColors.ink, lineWidth: 2).padding(-2) }
                            .offset(x: 6, y: 5)
                    }
                VStack(alignment: .leading, spacing: 3) {
                    Text(comprador(fila)).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper).lineLimit(1)
                    Text([CierreCompra.frase(status: fila.status, createdAt: fila.createdAt, veces: grupo.filas.count), hora].joinedNonEmpty() ?? "")
                        .font(.footnote).foregroundStyle(EbtColors.muted).lineLimit(2)
                    if conEvento, let evento = fila.eventTitle { Text(evento).font(.footnote).foregroundStyle(EbtColors.faint).lineLimit(1) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(EbtFormat.moneyCorto(fila.total, currency: fila.currency))
                        .font(cierre == .pagada ? .headline : .subheadline)
                        .foregroundStyle(cierre == .pagada ? EbtColors.paper : EbtColors.muted)
                    if varias {
                        Image(systemName: abiertos.contains(grupo.id) ? "chevron.up" : "chevron.down")
                            .font(.caption.weight(.semibold)).foregroundStyle(EbtColors.faint)
                    } else {
                        Text(platformChannelLabel(fila.channel)).font(.caption).foregroundStyle(EbtColors.muted)
                    }
                }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.vertical, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint(varias ? "Toca para ver cada intento" : "")
    }

    private func intento(_ fila: OrderRowView) -> some View {
        Button { abrir(fila.id) } label: {
            HStack {
                Text([EbtFormat.time(fila.createdAt), EbtFormat.folio(fila.publicId)].joinedNonEmpty() ?? "").foregroundStyle(EbtColors.paper)
                Spacer(minLength: EbtDimens.gap)
                Text(EbtFormat.moneyCorto(fila.total, currency: fila.currency)).foregroundStyle(EbtColors.muted)
                Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(EbtColors.faint)
            }
            .font(.subheadline)
            .padding(.leading, EbtDimens.gutter + 64)
            .padding(.trailing, EbtDimens.gutter)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
