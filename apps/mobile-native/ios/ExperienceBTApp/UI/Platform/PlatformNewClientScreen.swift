import Combine
import SwiftUI

/// Lo que quedó del alta y a dónde seguir.
struct ClienteCreado: Sendable {
    let id: String
    let nombre: String
    let pasos: [PasoAlta]
    let ligaPromotor: String?
    let pagina: String
    let color: Color
}

/// Alta de un cliente desde el teléfono (Adam, 25-12-2026): adjuntar su arte y
/// que la IA arme la marca. Mismo recorrido y mismas llamadas que
/// `clients/nuevo` del panel y que `PlatformNewClientScreen.kt`.
@MainActor
final class NuevoClienteViewModel: ObservableObject {

    static let colores = ["primaryColor", "secondaryColor", "accentColor"]

    // Negro y plata de la casa mientras el cliente no tenga colores propios.
    @Published var form = FormularioIa([
        "name": "", "slug": "", "email": "", "primaryColor": "#0a0a0a", "secondaryColor": "#f5f5f5", "accentColor": "#c7ccd4",
        "wordmark": "", "tagline": "", "promoterEmail": "", "promoterName": ""
    ])
    @Published private var receta: JsonObject?
    @Published private(set) var intentado = false
    @Published private(set) var creando = false
    @Published private(set) var falla: String?
    @Published private(set) var creado: ClienteCreado?

    let arte = ArteIa()
    private let repo = PlatformRepository()
    private var avisoDeArte: AnyCancellable?

    var logoDeIa: Bool { receta != nil }

    init() {
        avisoDeArte = arte.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
        arte.nombre = { [weak self] in self?.form["name"] ?? "" }
        arte.alLeer = { [weak self] in self?.aplicar($0) }
    }

    func nombrar(_ v: String) {
        // El subdominio sigue al nombre hasta que alguien lo cambie a mano.
        let sigue = form["slug"] == AltaTexto.subdominio(form["name"])
        form["name"] = v
        if sigue { form["slug"] = AltaTexto.subdominio(v) }
    }

    private func aplicar(_ l: LecturaArte) {
        let nombre = l.organizador ?? (l.conIa ? l.nombreMarca : nil) ?? l.titulo
        if form.poner("name", nombre.map { String($0.prefix(120)) }, "nombre") {
            form.poner("slug", AltaTexto.subdominio(nombre ?? ""), "subdominio")
        }
        form.poner("email", l.correo, "correo")
        if let c = l.colores, Self.colores.allSatisfy(form.libre) {
            for (campo, color) in zip(Self.colores, c) { form.poner(campo, color, "colores") }
        }
        if l.conIa {
            form.poner("wordmark", l.wordmark, "nombre en pantalla")
            form.poner("tagline", l.frase, "frase")
        }
        if let logotipo = l.logotipo {
            receta = logotipo
            form.decir("logotipo")
        }
    }

    func deshacer() {
        form.deshacer()
        receta = nil
    }

    var errores: [String: String] {
        var e: [String: String] = [:]
        let maloCorreo = "Revisa el correo, por ejemplo nombre@dominio.com."
        if form.limpio("name").count < 2 { e["name"] = "Escribe el nombre del cliente." }
        if AltaTexto.subdominio(form["slug"]).isEmpty { e["slug"] = "Escribe el subdominio." }
        let correo = form.limpio("email")
        if correo.isEmpty { e["email"] = "Escribe el correo de contacto." } else if !AltaTexto.correoValido(correo) { e["email"] = maloCorreo }
        for k in Self.colores where !ColorAlta.valido(form.limpio(k)) { e[k] = "Va como #0A0A0A." }
        let promotor = form.limpio("promoterEmail")
        if !promotor.isEmpty && !AltaTexto.correoValido(promotor) { e["promoterEmail"] = maloCorreo }
        return e
    }

    func crear() async {
        intentado = true
        guard !creando, errores.isEmpty else { return }
        creando = true
        falla = nil
        defer { creando = false }

        let nombre = form.limpio("name")
        let slug = AltaTexto.subdominio(form["slug"])
        let correo = form.limpio("email").lowercased()
        let promotor = form.limpio("promoterEmail").lowercased()
        let marca = form.limpio("wordmark")
        var cuerpo: JsonObject = [
            "name": .string(nombre), "slug": .string(slug), "email": .string(correo), "country": .string("MX"),
            "rootDomain": .string(AltaTexto.dominio), "wordmark": .string((marca.isEmpty ? nombre : marca).uppercased()),
            "supportEmail": .string(correo), "adminSubtitle": .string("Panel del promotor"), "heroMode": .string("immersive"),
            "createEventShell": .bool(true), "createVenue": .bool(true), "createCashierStubs": .bool(!promotor.isEmpty)
        ]
        for k in Self.colores { cuerpo[k] = .string(form.limpio(k)) }
        if !form.limpio("tagline").isEmpty { cuerpo["description"] = .string(String(form.limpio("tagline").prefix(280))) }
        if !promotor.isEmpty {
            let partes = form.limpio("promoterName").split(separator: " ", maxSplits: 1).map(String.init)
            cuerpo["invite"] = .object([
                "email": .string(promotor), "firstName": .string(partes.first ?? "Promotor"),
                "lastName": .string(partes.count > 1 ? partes[1] : String(nombre.prefix(40)))
            ])
        }

        let respuesta: JsonObject
        do { respuesta = try await repo.crearCliente(cuerpo) } catch {
            falla = error.toUserMessage(fallback: "No se pudo dar de alta al cliente.")
            return
        }
        guard let id = JsonMaps.optionalStr(JsonMaps.object(respuesta, "organization"), "id") else {
            falla = "El servidor no confirmó el alta. Revisa la lista de clientes antes de repetirla."
            return
        }

        // El cliente ya existe: lo que falle de aquí en adelante se dice, pero no se repite el alta.
        var pasos = [PasoAlta(nombre: "Cliente y marca", bien: true)]
        if !promotor.isEmpty { pasos.append(PasoAlta(nombre: "Cuenta del promotor", bien: true, detalle: promotor)) }
        let repo = self.repo, receta = self.receta
        let logo = arte.logo, portada = arte.portada
        pasos.append(await PasoAlta.intentar("Logotipo") {
            if let logo { try await repo.imagenDeCliente(id, kind: "logo", dataUrl: logo.logoUrl) } else { try await repo.ponerLogotipo(id, receta: receta) }
        })
        if let portada {
            pasos.append(await PasoAlta.intentar("Portada") { try await repo.imagenDeCliente(id, kind: "cover", dataUrl: portada.dataUrl) })
        }
        let fotos = arte.artes.filter { $0.tipo != .logo && $0.id != portada?.id }
        for (i, foto) in fotos.enumerated() {
            pasos.append(await PasoAlta.intentar(fotos.count > 1 ? "Foto \(i + 1)" : "Foto") { try await repo.fotoDeCliente(id, dataUrl: foto.dataUrl) })
        }
        pasos.append(await PasoAlta.intentar("Página \(slug).\(AltaTexto.dominio)") { try await repo.abrirDominio(id) })

        ArtePendiente.dejar(id, arte.artes, arte.lectura)
        PlatformScope.shared.merge([ScopeOrg(id: id, name: nombre)])
        let liga = JsonMaps.optionalStr(JsonMaps.object(respuesta, "invite"), "resetPath").map { "https://admin.\(AltaTexto.dominio)\($0)" }
        creado = ClienteCreado(
            id: id, nombre: nombre, pasos: pasos, ligaPromotor: liga,
            pagina: "\(slug).\(AltaTexto.dominio)", color: ColorDeCliente.de(form["primaryColor"], form["accentColor"])
        )
    }
}

extension PasoAlta {
    static func intentar(_ que: String, _ tarea: @Sendable () async throws -> Void) async -> PasoAlta {
        do {
            try await tarea()
            return PasoAlta(nombre: que, bien: true)
        } catch {
            return PasoAlta(nombre: que, bien: false, detalle: error.toUserMessage(fallback: "No se guardó."))
        }
    }
}

struct PlatformNewClientScreen: View {

    let onNewEvent: (String) -> Void
    let onOpenClient: (String) -> Void

    @StateObject private var vm = NuevoClienteViewModel()

    private var errores: [String: String] { vm.intentado ? vm.errores : [:] }

    private func campo(_ k: String) -> Binding<String> {
        Binding(get: { vm.form[k] }, set: { vm.form[k] = $0 })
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
    }

    @ViewBuilder
    private var formulario: some View {
        ArteConIa(
            arte: vm.arte, titulo: "Empieza con su arte",
            ayuda: "Sube carteles, fotos o el logo. La IA llena el nombre, los colores y el logotipo.",
            llenado: vm.form.llenado, conFechas: false, activo: !vm.creando, onDeshacer: vm.deshacer
        )
        SeccionAlta("Cliente") {
            EbtTextField("Nombre", text: Binding(get: { vm.form["name"] }, set: vm.nombrar), error: errores["name"])
            EbtTextField(
                "Subdominio",
                text: Binding(get: { vm.form["slug"] }, set: { vm.form["slug"] = AltaTexto.subdominio($0, escribiendo: true) }),
                error: errores["slug"], hint: "\(paginaWeb). No se puede cambiar después.", keyboard: .URL
            )
            EbtTextField("Correo de contacto", text: campo("email"), error: errores["email"], keyboard: .emailAddress)
        }
        SeccionAlta("Marca", ayuda: "Así se verán su página y sus boletos") {
            color("Color de fondo", "primaryColor")
            color("Color del texto", "secondaryColor")
            color("Color de acento", "accentColor")
            EbtTextField("Nombre en pantalla", text: campo("wordmark"), hint: "Vacío: el nombre del cliente en mayúsculas.")
            TextoAlta(etiqueta: "Frase", texto: campo("tagline"))
            Text(logotipo)
                .font(.footnote)
                .foregroundStyle(EbtColors.muted)
        }
        SeccionAlta("Cuenta del promotor", ayuda: "Opcional. Podrá ver sus ventas desde el panel y la app.") {
            EbtTextField("Correo del promotor", text: campo("promoterEmail"), error: errores["promoterEmail"], keyboard: .emailAddress)
            EbtTextField("Nombre y apellido", text: campo("promoterName"), submitLabel: .done)
        }
        VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
            AvisoAlta(falla: vm.falla, errores: errores)
            EbtPrimaryButton(vm.creando ? "Dando de alta…" : "Dar de alta", isEnabled: !vm.arte.ocupado, isLoading: vm.creando) {
                Task { await vm.crear() }
            }
        }
    }

    private var paginaWeb: String {
        let s = AltaTexto.subdominio(vm.form["slug"])
        return "\(s.isEmpty ? "cliente" : s).\(AltaTexto.dominio)"
    }

    private var logotipo: String {
        if vm.arte.logo != nil { return "Logotipo: el que adjuntaste." }
        if vm.logoDeIa { return "Logotipo: lo arma la IA con lo que leyó de su arte." }
        return "Logotipo: se arma uno con su nombre. Si tiene el suyo, adjúntalo arriba y márcalo como Logotipo."
    }

    private func color(_ nombre: String, _ k: String) -> some View {
        ColorPicker(
            selection: Binding(get: { ColorAlta.color(vm.form[k]) }, set: { vm.form[k] = ColorAlta.texto($0) }), supportsOpacity: false
        ) {
            Text(nombre).font(.body).foregroundStyle(EbtColors.paper)
        }
        .frame(minHeight: 44)
    }

    private func resultado(_ c: ClienteCreado) -> some View {
        VStack(spacing: EbtDimens.gap) {
            EbtTalon(fondo: c.color) {
                Text("Ya quedó").font(.subheadline).opacity(0.82)
                Text(c.nombre).font(EbtTipo.pantalla).padding(.top, 28)
            } pie: {
                Text(c.pagina).font(.subheadline.weight(.semibold))
            }
            siguiente(c)
        }
    }

    private func siguiente(_ c: ClienteCreado) -> some View {
        EbtCard {
            EbtSectionHeader("Sigue su evento", subtitle: "Sin evento todavía no puede vender.")
            PasosAlta(pasos: c.pasos)
            VStack(spacing: EbtDimens.gapSmall) {
                EbtPrimaryButton("Dar de alta su evento") { onNewEvent(c.id) }
                if let liga = c.ligaPromotor {
                    ShareLink(item: "Tu cuenta de ExperienceBT está lista. Crea tu contraseña aquí: \(liga)") {
                        Text("Compartir acceso al promotor")
                            .font(.body.weight(.semibold))
                            .foregroundStyle(EbtColors.paper)
                            .frame(maxWidth: .infinity, minHeight: EbtDimens.touch)
                            .overlay(Capsule().strokeBorder(EbtColors.borderStrong, lineWidth: 1))
                    }
                }
                EbtSecondaryButton("Ver cliente") { onOpenClient(c.id) }
            }
            .padding(.top, EbtDimens.gap)
        }
    }
}

/// Lo que falta o lo que falló, junto al botón.
struct AvisoAlta: View {
    let falla: String?
    let errores: [String: String]

    private var texto: String? {
        if let falla { return falla }
        if errores.isEmpty { return nil }
        return errores.count == 1 ? errores.values.first : "Faltan \(errores.count) datos marcados en rojo."
    }

    var body: some View {
        if let texto {
            Text(texto)
                .font(.subheadline)
                .foregroundStyle(EbtColors.danger)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
