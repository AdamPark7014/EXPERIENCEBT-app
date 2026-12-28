import Combine
import SwiftUI

struct BoletoNuevo {
    var nombre = ""
    var precio = ""
    var cupo = ""
}

/// Evento ya creado. `ids`: uno por función.
struct EventoCreado: Sendable {
    let orgId: String
    let titulo: String
    let ids: [String]
    let pasos: [PasoAlta]
}

/// «Nuevo evento» de un cliente, con el mismo recorrido y las mismas llamadas
/// que `clients/[orgId]/evento` del panel y que `PlatformNewEventScreen.kt`.
@MainActor
final class NuevoEventoViewModel: ObservableObject {

    static let maxFunciones = 12
    static let maxBoletos = 8
    static let categorias: [(clave: String, nombre: String)] = [
        ("FAMILY", "Familiar / infantil"), ("MUSIC", "Concierto"), ("FESTIVAL", "Feria o festival"), ("THEATER", "Teatro"),
        ("STANDUP", "Comedia"), ("SPORTS", "Deportes"), ("WORKSHOP", "Taller o cata"), ("CONFERENCE", "Conferencia"), ("OTHER", "Otro")
    ]
    /// Colores con los que nace un cliente sin arte: todavía no tiene marca propia.
    private static let sinMarca: Set<String> = ["#0a0a0a", "#171717"]

    @Published var form = FormularioIa([
        "title": "", "category": "FAMILY", "description": "", "date": "", "times": "", "duration": "60", "venueName": "",
        "address": "", "city": "Puebla", "state": "Puebla", "mapsUrl": "", "tickets": "General\t\t"
    ])
    @Published private(set) var clientes: [PlatformClient] = []
    @Published private(set) var orgId: String?
    @Published private(set) var recintos: [VenueSuggestion] = []
    @Published private(set) var catalogo: [VenueSuggestion] = []
    @Published private var elegido: VenueSuggestion?
    /// nil: la persona no ha elegido; se propone según si el cliente ya tiene marca.
    @Published private var conMarca: Bool?

    @Published private(set) var intentado = false
    @Published private(set) var creando = false
    @Published private(set) var falla: String?
    @Published private(set) var creado: EventoCreado?

    let arte = ArteIa()
    private let repo = PlatformRepository()
    private var avisoDeArte: AnyCancellable?
    private var yaGuardado: Set<UUID> = []
    private var iniciado = false
    private var busqueda: Task<Void, Never>?

    init() {
        avisoDeArte = arte.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
        arte.nombre = { [weak self] in self?.form["title"] ?? "" }
        arte.alLeer = { [weak self] in self?.aplicar($0) }
    }

    var cliente: PlatformClient? { clientes.first { $0.id == orgId } }

    /// Los boletos y las horas viven en el formulario como texto: así la IA los
    /// llena y se deshacen igual que lo demás.
    var boletos: [BoletoNuevo] {
        get {
            form["tickets"].components(separatedBy: "\n").map { linea in
                let p = linea.components(separatedBy: "\t")
                return BoletoNuevo(nombre: p[0], precio: p.count > 1 ? p[1] : "", cupo: p.count > 2 ? p[2] : "")
            }
        }
        set { form["tickets"] = Self.texto(newValue) }
    }

    private static func texto(_ boletos: [BoletoNuevo]) -> String {
        boletos.map { b in
            [b.nombre, b.precio, b.cupo]
                .map { $0.replacingOccurrences(of: "\t", with: " ").replacingOccurrences(of: "\n", with: " ") }
                .joined(separator: "\t")
        }.joined(separator: "\n")
    }

    var funciones: [String] {
        get { form["times"].split(separator: ",").map(String.init) }
        set { form["times"] = Array(Set(newValue)).sorted().joined(separator: ",") }
    }

    /// Con plano: el recinto es del catálogo y nadie le cambió el nombre.
    var conPlano: Bool { elegido.map { $0.delCatalogo && $0.name == form.limpio("venueName") } ?? false }
    var ofrecerMarca: Bool { !arte.artes.isEmpty && arte.lectura?.colores != nil && yaGuardado.isEmpty && cliente != nil }
    var usarMarca: Bool {
        get { ofrecerMarca && (conMarca ?? Self.sinMarca.contains(cliente?.primaryColor?.lowercased() ?? "")) }
        set { conMarca = newValue }
    }

    func iniciar(_ org: String?) async {
        guard !iniciado else { return }
        iniciado = true
        if let org {
            elegirCliente(org)
            if ArtePendiente.orgId == org {
                yaGuardado = Set(ArtePendiente.artes.map(\.id))
                arte.retomar(ArtePendiente.artes, ArtePendiente.lectura)
            }
        }
        do { clientes = try await repo.clients() } catch {
            falla = error.toUserMessage(fallback: "No se pudo cargar la lista de clientes.")
        }
    }

    func elegirCliente(_ id: String) {
        orgId = id
        recintos = []
        Task {
            if let lista = try? await repo.recintosDeCliente(id), orgId == id { recintos = lista }
        }
    }

    func escribirRecinto(_ v: String) {
        guard v != form["venueName"] else { return }
        form["venueName"] = v
        buscar(v)
    }

    private func buscar(_ texto: String) {
        busqueda?.cancel()
        let q = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        guard q.count >= 2 else { catalogo = []; return }
        busqueda = Task {
            try? await Task.sleep(nanoseconds: 300_000_000)
            guard !Task.isCancelled, let lista = try? await repo.buscarRecintos(q), !Task.isCancelled else { return }
            catalogo = Array(lista.prefix(5))
        }
    }

    func elegirRecinto(_ v: VenueSuggestion) {
        busqueda?.cancel()
        catalogo = []
        elegido = v
        form["venueName"] = v.name
        form["address"] = v.address
        if !v.city.isEmpty { form["city"] = v.city }
        if !v.state.isEmpty { form["state"] = v.state }
        if !v.mapsUrl.isEmpty { form["mapsUrl"] = v.mapsUrl }
    }

    private func aplicar(_ l: LecturaArte) {
        form.poner("title", l.titulo.map { String($0.prefix(140)) }, "nombre")
        if let c = l.categoria, c != "OTHER", Self.categorias.contains(where: { $0.clave == c }) { form.poner("category", c, "tipo de evento") }
        form.poner("description", l.descripcion.map { String($0.prefix(2000)) }, "descripción")
        if let f = l.fecha, FechaAlta.dia(f) != nil { form.poner("date", f, "día") }
        let horas = Set(l.funciones.filter { $0.contains(":") }.map { $0.count == 4 ? "0\($0)" : $0 }).sorted()
        form.poner("times", horas.prefix(Self.maxFunciones).joined(separator: ","), "funciones")
        form.poner("duration", l.duracion.map { String($0) }, "duración")
        let recinto = l.recinto.map { String($0.prefix(140)) }
        if form.poner("venueName", recinto, "recinto") {
            form.poner("address", l.direccion)
            // Ciudad y estado van juntos: «Mérida, Puebla» es peor que un estado vacío.
            if let ciudad = l.ciudad, let estado = l.estado, form.libre("city"), form.libre("state") {
                form.poner("city", ciudad)
                form.poner("state", estado)
            }
            // Si está en el catálogo, sale abajo con su plano listo para elegir.
            buscar(recinto ?? "")
        }
        // El cupo nunca lo inventa la IA: queda vacío y se pide.
        if !l.boletos.isEmpty {
            let leidos = l.boletos.prefix(Self.maxBoletos).map { BoletoNuevo(nombre: String($0.nombre.prefix(60)), precio: $0.precio) }
            form.poner("tickets", Self.texto(leidos), "boletos y precios")
        }
    }

    func deshacer() {
        form.deshacer()
        catalogo = []
    }

    var errores: [String: String] {
        var e: [String: String] = [:]
        if orgId == nil { e["cliente"] = "Elige de qué cliente es." }
        if form.limpio("title").count < 2 { e["title"] = "Escribe el nombre del evento." }
        if FechaAlta.dia(form["date"]) == nil {
            e["date"] = "Elige el día."
        } else if form["date"] < FechaAlta.texto(Date()) {
            e["date"] = "Ese día ya pasó."
        }
        if funciones.isEmpty { e["times"] = "Agrega al menos una función." }
        if form.limpio("venueName").count < 2 { e["venueName"] = "Escribe el nombre del recinto." }
        let mapa = form.limpio("mapsUrl")
        if !mapa.isEmpty && !VenueSuggestion.esMapa(mapa) { e["mapsUrl"] = "Pega el link de Google Maps del recinto." }
        var vistos: Set<String> = []
        for (i, b) in boletos.enumerated() {
            if b.nombre.trimmingCharacters(in: .whitespaces).isEmpty {
                e["nombre\(i)"] = "Ponle nombre al boleto."
            } else if !vistos.insert(AltaTexto.subdominio(b.nombre)).inserted {
                e["nombre\(i)"] = "Ya hay un boleto con ese nombre."
            }
            let precio = Double(b.precio) ?? -1
            if precio < 0 || precio > 999_999 { e["precio\(i)"] = "Precio, 0 si es gratis." }
            let cupo = Int(b.cupo) ?? -1
            if cupo < 0 || cupo > 200_000 { e["cupo\(i)"] = "Cuántos por función." }
        }
        return e
    }

    func crear() async {
        intentado = true
        guard !creando, let org = orgId, errores.isEmpty else { return }
        creando = true
        falla = nil
        defer { creando = false }

        let titulo = form.limpio("title")
        let tickets = boletos.map { b -> AnyJSON in
            .object([
                "name": .string(b.nombre.trimmingCharacters(in: .whitespaces)),
                "price": .number(Double(b.precio) ?? 0), "quantity": .number(Double(Int(b.cupo) ?? 0))
            ])
        }
        var cuerpo: JsonObject = [
            "title": .string(titulo), "category": .string(form["category"]), "date": .string(form["date"]),
            "showtimes": .array(funciones.map { .string($0) }), "venueName": .string(form.limpio("venueName")), "tickets": .array(tickets)
        ]
        if let minutos = Int(form["duration"]), (5...1440).contains(minutos) { cuerpo["durationMinutes"] = .number(Double(minutos)) }
        for k in ["description", "address", "city", "state", "mapsUrl"] where !form.limpio(k).isEmpty { cuerpo[k] = .string(form.limpio(k)) }
        if conPlano, let elegido { cuerpo["catalogVenueId"] = .string(elegido.id) }

        let ids: [String]
        do {
            ids = JsonMaps.list(try await repo.crearEvento(org, cuerpo), "events").compactMap { JsonMaps.optionalStr($0, "id") }
        } catch {
            falla = error.toUserMessage(fallback: "No se pudo crear el evento.")
            return
        }
        guard !ids.isEmpty else {
            falla = "El servidor no confirmó el evento. Revisa la lista antes de repetirlo."
            return
        }

        // El evento ya existe: lo que falle de aquí en adelante se dice, pero no se repite el alta.
        var pasos = [PasoAlta(
            nombre: ids.count > 1 ? "\(ids.count) funciones creadas" : "Evento creado", bien: true, detalle: "En borrador, todavía no se vende"
        )]
        let repo = self.repo
        let colores = usarMarca ? arte.lectura?.colores : nil
        if let p = arte.portada {
            pasos.append(await PasoAlta.intentar("Arte del evento") {
                try await repo.arteDeEvento(ids, dataUrl: p.dataUrl, tipo: p.tipo == .cartel ? "cartel" : "foto")
            })
        }
        // También van a la ficha del cliente: de ahí sale el arte de su página.
        let fotos = arte.artes.filter { $0.tipo != .logo && !yaGuardado.contains($0.id) }
        if !fotos.isEmpty {
            pasos.append(await PasoAlta.intentar("Fotos para su página") {
                for f in fotos { try await repo.fotoDeCliente(org, dataUrl: f.dataUrl) }
            })
        }
        if let c = colores {
            pasos.append(await PasoAlta.intentar("Colores de la marca") {
                try await repo.cambiarCliente(org, ["primaryColor": .string(c[0]), "secondaryColor": .string(c[1]), "accentColor": .string(c[2])])
            })
            if let logo = arte.logo {
                pasos.append(await PasoAlta.intentar("Logotipo") { try await repo.imagenDeCliente(org, kind: "logo", dataUrl: logo.logoUrl) })
            }
        }
        ArtePendiente.olvidar()
        // Para que el evento ya salga en Eventos y se pueda abrir.
        _ = try? await AuthRepository.shared.loadBootstrap()
        creado = EventoCreado(orgId: org, titulo: titulo, ids: ids, pasos: pasos)
    }
}

/// Días y horas del recinto, siempre en hora de Ciudad de México.
enum FechaAlta {
    private static func formato(_ patron: String, _ locale: Locale) -> DateFormatter {
        let f = DateFormatter()
        f.locale = locale
        f.timeZone = EbtFormat.timeZone
        f.dateFormat = patron
        return f
    }

    private static let iso = formato("yyyy-MM-dd", Locale(identifier: "en_US_POSIX"))
    private static let hora24 = formato("HH:mm", Locale(identifier: "en_US_POSIX"))
    private static let largo = formato("EEEE d 'de' MMMM 'de' yyyy", EbtFormat.locale)

    static func dia(_ s: String) -> Date? { iso.date(from: s) }
    static func texto(_ d: Date) -> String { iso.string(from: d) }
    static func hora(_ d: Date) -> String { hora24.string(from: d) }
    static var sieteDeLaNoche: Date { hora24.date(from: "19:00") ?? Date() }

    static func legible(_ d: Date) -> String {
        let t = largo.string(from: d)
        return t.prefix(1).uppercased() + t.dropFirst()
    }

    /// «8:30 p. m.»
    static func horaLegible(_ t: String) -> String {
        let p = t.split(separator: ":").compactMap { Int($0) }
        guard p.count >= 2 else { return t }
        let doce = p[0] % 12 == 0 ? 12 : p[0] % 12
        return "\(doce):\(String(format: "%02d", p[1])) \(p[0] < 12 ? "a. m." : "p. m.")"
    }
}

struct PlatformNewEventScreen: View {

    let organizationId: String?
    let onOpenEvent: (String) -> Void
    let onOpenClient: (String) -> Void

    @StateObject private var vm = NuevoEventoViewModel()
    @State private var eligiendoDia = false
    @State private var eligiendoHora = false
    @State private var dia = Date()
    @State private var hora = FechaAlta.sieteDeLaNoche

    private var errores: [String: String] { vm.intentado ? vm.errores : [:] }

    private func campo(_ k: String, _ tope: Int) -> Binding<String> {
        Binding(get: { vm.form[k] }, set: { vm.form[k] = String($0.prefix(tope)) })
    }

    var body: some View {
        ScrollView {
            VStack(spacing: EbtDimens.gap) {
                if let creado = vm.creado { resultado(creado) } else { formulario }
            }
            .padding(.horizontal, EbtDimens.gutter)
            .padding(.top, EbtDimens.gapSmall)
            .padding(.bottom, 32)
            .columna()
        }
        .scrollDismissesKeyboard(.interactively)
        .id(vm.creado == nil)
        .task { await vm.iniciar(organizationId) }
        .sheet(isPresented: $eligiendoDia) {
            hoja("Día del evento", boton: "Usar este día", altura: 520) {
                DatePicker("Día del evento", selection: $dia, in: Date()..., displayedComponents: .date)
                    .datePickerStyle(.graphical)
            } usar: {
                vm.form["date"] = FechaAlta.texto(dia)
                eligiendoDia = false
            } cancelar: { eligiendoDia = false }
        }
        .sheet(isPresented: $eligiendoHora) {
            hoja("Hora de la función", boton: "Agregar", altura: 380) {
                DatePicker("Hora de la función", selection: $hora, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel)
            } usar: {
                vm.funciones += [FechaAlta.hora(hora)]
                eligiendoHora = false
            } cancelar: { eligiendoHora = false }
        }
    }

    private func hoja<C: View>(
        _ titulo: String, boton: String, altura: CGFloat,
        @ViewBuilder contenido: () -> C, usar: @escaping () -> Void, cancelar: @escaping () -> Void
    ) -> some View {
        let dentro = contenido()
        return NavigationStack {
            dentro
                .labelsHidden()
                .environment(\.locale, EbtFormat.locale)
                .environment(\.timeZone, EbtFormat.timeZone)
                .tint(EbtColors.cta)
                .padding(EbtDimens.gutter)
                .navigationTitle(titulo)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancelar", action: cancelar) }
                    ToolbarItem(placement: .confirmationAction) { Button(boton, action: usar) }
                }
        }
        .presentationDetents([.height(altura), .large])
    }

    @ViewBuilder
    private var formulario: some View {
        ArteConIa(
            arte: vm.arte, titulo: "Empieza con el arte del evento",
            ayuda: "Sube el cartel, fotos o el logo. La IA llena nombre, fecha, recinto y precios con lo que diga el arte.",
            llenado: vm.form.llenado, conFechas: true, activo: !vm.creando, onDeshacer: vm.deshacer
        )
        if vm.ofrecerMarca { marca }
        if organizationId == nil {
            SeccionAlta("Cliente") {
                ElegirAlta(
                    etiqueta: "De quién es el evento", opciones: vm.clientes.map { (clave: $0.id, nombre: $0.name) },
                    elegido: vm.orgId, onPick: vm.elegirCliente
                )
                error("cliente")
            }
        }
        SeccionAlta("Evento") {
            EbtTextField("Nombre", text: campo("title", 140), error: errores["title"])
            ElegirAlta(etiqueta: "Tipo de evento", opciones: NuevoEventoViewModel.categorias, elegido: vm.form["category"]) {
                vm.form["category"] = $0
            }
            TextoAlta(etiqueta: "Descripción (opcional)", texto: campo("description", 2000))
        }
        cuando
        donde
        boletos
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            AvisoAlta(falla: vm.falla, errores: errores)
            EbtPrimaryButton(
                vm.creando ? "Creando…" : vm.funciones.count > 1 ? "Crear \(vm.funciones.count) funciones" : "Crear evento",
                isEnabled: !vm.arte.ocupado, isLoading: vm.creando
            ) {
                Task { await vm.crear() }
            }
        }
    }

    @ViewBuilder
    private func error(_ k: String) -> some View {
        if let texto = errores[k] {
            Text(texto).font(.footnote).foregroundStyle(EbtColors.danger)
        }
    }

    private var marca: some View {
        EbtCard {
            Toggle(isOn: Binding(get: { vm.usarMarca }, set: { vm.usarMarca = $0 })) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Usar estos colores\(vm.arte.logo != nil ? " y este logotipo" : "") en la marca de \(vm.cliente?.name ?? "")")
                        .font(.body)
                        .foregroundStyle(EbtColors.paper)
                    Text("Cambia su panel y la página de todos sus eventos.")
                        .font(.footnote)
                        .foregroundStyle(EbtColors.muted)
                    HStack(spacing: 6) {
                        ForEach(Array((vm.arte.lectura?.colores ?? []).enumerated()), id: \.offset) { _, c in
                            Circle()
                                .fill(ColorAlta.color(c))
                                .overlay(Circle().strokeBorder(EbtColors.borderStrong, lineWidth: 1))
                                .frame(width: 24, height: 24)
                                .accessibilityHidden(true)
                        }
                    }
                }
            }
            .tint(EbtColors.cta)
            .disabled(vm.creando)
        }
    }

    private var cuando: some View {
        SeccionAlta("Cuándo") {
            EbtSecondaryButton(FechaAlta.dia(vm.form["date"]).map(FechaAlta.legible) ?? "Elegir el día", icon: "mod-calendario") {
                dia = max(FechaAlta.dia(vm.form["date"]) ?? Date(), Date())
                eligiendoDia = true
            }
            error("date")
            ForEach(vm.funciones, id: \.self) { t in
                HStack {
                    Text(FechaAlta.horaLegible(t)).font(.headline).foregroundStyle(EbtColors.paper)
                    Spacer()
                    quitar("Quitar la función de \(FechaAlta.horaLegible(t))") { vm.funciones = vm.funciones.filter { $0 != t } }
                }
            }
            if vm.funciones.count < NuevoEventoViewModel.maxFunciones {
                EbtSecondaryButton(vm.funciones.isEmpty ? "Agregar la hora" : "Agregar otra función") { eligiendoHora = true }
            }
            error("times")
            EbtTextField(
                "Duración en minutos",
                text: Binding(get: { vm.form["duration"] }, set: { vm.form["duration"] = String($0.filter(\.isNumber).prefix(4)) }),
                keyboard: .numberPad
            )
        }
    }

    private var donde: some View {
        SeccionAlta("Dónde", ayuda: "Escribe el nombre; si está en el catálogo, trae su plano") {
            if !vm.recintos.isEmpty && vm.form["venueName"].isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: EbtDimens.gapSmall) {
                        ForEach(vm.recintos) { r in EbtFilterChip(r.name, isSelected: false) { vm.elegirRecinto(r) } }
                    }
                }
            }
            EbtTextField(
                "Recinto", text: Binding(get: { vm.form["venueName"] }, set: { vm.escribirRecinto(String($0.prefix(140))) }),
                error: errores["venueName"], hint: vm.conPlano ? "Con el plano y las zonas del catálogo." : nil
            )
            ForEach(vm.catalogo) { r in
                EbtSecondaryButton([r.name, r.city].filter { !$0.isEmpty }.joined(separator: ", "), icon: "mod-llegar") {
                    vm.elegirRecinto(r)
                }
            }
            EbtTextField("Dirección", text: campo("address", 240))
            HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                EbtTextField("Ciudad", text: campo("city", 80))
                EbtTextField("Estado", text: campo("state", 80))
            }
            EbtTextField("Link de Google Maps (opcional)", text: campo("mapsUrl", 600), error: errores["mapsUrl"], keyboard: .URL)
        }
    }

    private func boleto(_ i: Int, _ k: WritableKeyPath<BoletoNuevo, String>, _ limpiar: @escaping (String) -> String) -> Binding<String> {
        Binding(
            get: { i < vm.boletos.count ? vm.boletos[i][keyPath: k] : "" },
            set: { v in
                guard i < vm.boletos.count else { return }
                vm.boletos[i][keyPath: k] = limpiar(v)
            }
        )
    }

    private var boletos: some View {
        SeccionAlta("Boletos", ayuda: "El cupo es por cada función") {
            ForEach(Array(vm.boletos.indices), id: \.self) { i in
                if i > 0 { EbtDivider() }
                HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                    EbtTextField("Boleto", text: boleto(i, \.nombre) { String($0.prefix(60)) }, error: errores["nombre\(i)"])
                    if vm.boletos.count > 1 {
                        quitar("Quitar \(vm.boletos[i].nombre.isEmpty ? "boleto" : vm.boletos[i].nombre)") { vm.boletos.remove(at: i) }
                            .padding(.top, 22)
                    }
                }
                HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
                    EbtTextField(
                        "Precio en pesos",
                        text: boleto(i, \.precio) { v in
                            String(v.replacingOccurrences(of: ",", with: ".").filter { $0.isNumber || $0 == "." }.prefix(9))
                        },
                        error: errores["precio\(i)"], keyboard: .decimalPad
                    )
                    EbtTextField(
                        "Cupo", text: boleto(i, \.cupo) { String($0.filter(\.isNumber).prefix(6)) },
                        error: errores["cupo\(i)"], keyboard: .numberPad
                    )
                }
            }
            if vm.boletos.count < NuevoEventoViewModel.maxBoletos {
                EbtSecondaryButton("Agregar otro boleto") { vm.boletos += [BoletoNuevo()] }
            }
            if let total {
                Text(total).font(.subheadline).foregroundStyle(EbtColors.muted)
            }
        }
    }

    private var total: String? {
        let porFuncion = vm.boletos.reduce(0) { $0 + (Int($1.cupo) ?? 0) }
        guard porFuncion > 0 else { return nil }
        let n = max(vm.funciones.count, 1)
        let pesos = vm.boletos.reduce(0.0) { $0 + Double(Int($1.cupo) ?? 0) * (Double($1.precio) ?? 0) } * Double(n)
        let cuantos = (porFuncion * n).formatted(.number.locale(EbtFormat.locale))
        let dinero = pesos.formatted(.currency(code: "MXN").locale(EbtFormat.locale).precision(.fractionLength(0)))
        return "\(cuantos) boletos en total. Si se venden todos: \(dinero)."
    }

    private func quitar(_ que: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: "xmark")
                .foregroundStyle(EbtColors.muted)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(que)
    }

    private func resultado(_ c: EventoCreado) -> some View {
        VStack(spacing: EbtDimens.gap) {
            EbtTalon {
                Text("Ya quedó").font(.subheadline).opacity(0.82)
                Text(c.titulo).font(EbtTipo.pantalla).padding(.top, 28)
            } pie: {
                Text(c.ids.count == 1 ? "1 función" : "\(c.ids.count) funciones").font(.subheadline.weight(.semibold))
            }
            siguiente(c)
        }
    }

    private func siguiente(_ c: EventoCreado) -> some View {
        EbtCard {
            EbtSectionHeader("Falta ponerlo a la venta", subtitle: "Ábrelo, revísalo y abre la venta de sus boletos.")
            PasosAlta(pasos: c.pasos)
            VStack(spacing: EbtDimens.gapSmall) {
                EbtPrimaryButton("Abrir el evento") { onOpenEvent(c.ids[0]) }
                EbtSecondaryButton("Ver cliente") { onOpenClient(c.orgId) }
            }
            .padding(.top, EbtDimens.gap)
        }
    }
}
