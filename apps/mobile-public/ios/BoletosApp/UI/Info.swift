import CoreLocation
import MapKit
import SwiftUI

/// Tu día (pestaña Info): dónde es y cómo llegar → Llegar / Estacionar / Comer / Acceso → las horas → qué puedes llevar,
/// preguntas y asistente → cuenta, apariencia y ayuda. Solo se pinta lo que el evento publicó.
struct Info: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    @AppStorage("apariencia") private var apariencia: Apariencia = .claro
    @State private var hoja: HojaDelDia?
    #if DEBUG
    /// Capturas: `-pantalla asistente` abre la charla al entrar y `-pantalla dia-llevar`, las reglas.
    @State private var asistente = UserDefaults.standard.string(forKey: "pantalla") == "asistente"
    #else
    @State private var asistente = false
    #endif

    var body: some View {
        let dia = modelo.dia
        let momentos = dia.momentos
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                TituloPantalla("Tu día", subtitulo: dia.subtitulo) {
                    if let cuenta = dia.cuenta {
                        Text(cuenta).font(Tipo.renglon()).foregroundStyle(dia.cancelado ? p.error : p.tintaAcento)
                            .fixedSize()
                    }
                }

                if let sede = dia.pr.sede, !sede.isEmpty {
                    LugarDelDia(sede: sede, pr: dia.pr, punto: dia.punto)
                }

                let atajos = accesos(dia)
                if atajos.count > 1 { MosaicoAccesos(accesos: atajos) }

                if !momentos.isEmpty { LineaDelDia(momentos: momentos, activo: dia.siguiente(momentos)) }
                if dia.variosDias || momentos.isEmpty, !dia.pr.filasHorario.isEmpty {
                    Grupo(titulo: "Fechas y horario") {
                        ForEach(Array(dia.pr.filasHorario.enumerated()), id: \.element.id) { i, f in
                            if i > 0 { DivisorFila() }
                            FilaGrupo(icono: IconoAuto.sistema(f.icono), titulo: f.titulo, valor: f.valor)
                        }
                    }
                }

                VStack(spacing: 0) {
                    if let reglas = reglas(dia) {
                        fila("escudo", "Qué puedes llevar") { hoja = reglas }
                        DivisorFila(sangria: carteraSangriaFila)
                    }
                    if !dia.pr.preguntas.isEmpty {
                        fila("preguntas", "Preguntas frecuentes") {
                            hoja = HojaDelDia(modulo: "preguntas", titulo: "Preguntas frecuentes", preguntas: dia.pr.preguntas)
                        }
                        DivisorFila(sangria: carteraSangriaFila)
                    }
                    fila("asistente", "Pregúntale al asistente") { asistente = true }
                }
                .tarjeta(radio: Medida.radioPase)

                // En la app ExperienceBT esto es «Tu día» de un evento: lo de la cuenta está en su pestaña.
                if !modelo.plataforma {
                    ajustes.padding(.top, Medida.s)
                    PieVersion()
                }
            }
            .padding(.horizontal, Medida.margen).padding(.bottom, Medida.xl)
            .columna(760)
        }
        .background(p.fondo)
        .sheet(item: $hoja) { h in
            HojaDetalleDia(hoja: h)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
                .environment(\.paleta, p)
        }
        .sheet(isPresented: $asistente) {
            HojaAsistente().presentationDragIndicator(.visible).environment(\.paleta, p)
        }
        #if DEBUG
        .onAppear {
            if UserDefaults.standard.string(forKey: "pantalla") == "dia-llevar", hoja == nil { hoja = reglas(modelo.dia) }
        }
        #endif
    }

    private func reglas(_ dia: DiaEvento) -> HojaDelDia? {
        guard let r = dia.info?.rules, !r.isEmpty else { return nil }
        return HojaDelDia(modulo: "escudo", titulo: "Qué puedes llevar", puntos: r.map { .init(titulo: $0, detalle: nil) })
    }

    private func fila(_ modulo: String, _ titulo: String, _ accion: @escaping () -> Void) -> some View {
        Button(action: accion) { CarteraFilaCompra(modulo: modulo, titulo: titulo) { FlechaFila() } }
            .buttonStyle(PresionFila())
    }

    /// Llegar, Estacionar, Comer y Acceso, cada uno solo si el evento lo publicó; si faltan, los demás servicios.
    private func accesos(_ dia: DiaEvento) -> [AccesoRapido] {
        var r: [AccesoRapido] = []
        func poner(_ titulo: String, _ modulo: String, _ largo: String, _ puntos: [DiaEvento.Punto]) {
            guard !puntos.isEmpty, r.count < 4 else { return }
            r.append(AccesoRapido(titulo: titulo, modulo: modulo) { hoja = HojaDelDia(modulo: modulo, titulo: largo, puntos: puntos) })
        }
        if !dia.llegar.isEmpty {
            r.append(AccesoRapido(titulo: "Llegar", modulo: "llegar") {
                hoja = HojaDelDia(modulo: "llegar", titulo: "Cómo llegar", puntos: dia.llegar, mapa: dia.pr.mapa)
            })
        } else if let mapa = dia.pr.mapa {
            r.append(AccesoRapido(titulo: "Llegar", modulo: "llegar") { abrir(mapa) })
        }
        poner("Estacionar", "estaciona", "Dónde estacionarte", dia.estacionar)
        poner("Comer", "comida", "Comer y beber", dia.comer)
        poner("Acceso", "accesible", "Accesibilidad", dia.acceso)
        poner("Servicios", "info", "Servicios de la sede", dia.otros)
        return r
    }

    /// Cuenta, apariencia y ayuda: lo que no es del día, al final.
    @ViewBuilder private var ajustes: some View {
        Grupo(titulo: "Tu cuenta y apariencia") {
            Button { modelo.cuentaAbierta = true } label: {
                CarteraFilaCompra(modulo: "cuenta",
                                  titulo: modelo.cuenta.map { $0.nombre.isEmpty ? "Tu cuenta" : $0.nombre } ?? "Entra o crea tu cuenta",
                                  detalle: modelo.cuenta?.correo ?? "Tus boletos en cualquier teléfono") { FlechaFila() }
            }
            .buttonStyle(PresionFila())
            SelectorApariencia(seleccion: $apariencia)
                .padding(.horizontal, Medida.m).padding(.bottom, Medida.m)
        }
        // Contacto: WhatsApp y correo salen solos cuando `Contacto` (o el cliente) tenga el dato oficial.
        Grupo(titulo: "Ayuda", pie: Contacto.horario.map { "Horario de atención: \($0)" }) {
            FilasContacto(folio: modelo.pagadas.first?.publicId)
            DivisorFila()
            EnlacesCliente(presentacion: modelo.presentacion)
        }
    }
}

// MARK: - Dónde es

/// El mapa real de la sede, su dirección y «Cómo llegar». Sin coordenadas las busca Apple Mapas; si no la halla (o no
/// hay señal), queda la foto del evento, y sin foto, solo la dirección.
private struct LugarDelDia: View {
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let sede: String
    let pr: Presentacion
    let punto: CLLocationCoordinate2D?
    @State private var hallado: CLLocationCoordinate2D?
    @State private var buscando = true

    private var consulta: String {
        pr.mapsQuery ?? [sede, pr.direccion].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ")
    }

    var body: some View {
        VStack(spacing: 0) {
            arriba
            HStack(spacing: Medida.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(sede).font(Tipo.renglon()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                    if let d = pr.direccion, !d.isEmpty {
                        Text(d).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityElement(children: .combine)
                Spacer(minLength: Medida.s)
                if let mapa = pr.mapa {
                    BotonCompacto(texto: "Cómo llegar") { abrir(mapa) }
                        .accessibilityHint("Abre Mapas con la sede")
                }
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        }
        .tarjeta(radio: Medida.radioPase)
        .task(id: consulta) {
            guard punto == nil, !consulta.isEmpty else { buscando = false; return }
            let pedido = MKLocalSearch.Request()
            pedido.naturalLanguageQuery = consulta
            hallado = try? await MKLocalSearch(request: pedido).start().mapItems.first?.placemark.coordinate
            buscando = false
        }
    }

    @ViewBuilder private var arriba: some View {
        if let c = punto ?? hallado {
            Map(initialPosition: .region(MKCoordinateRegion(center: c, latitudinalMeters: 900, longitudinalMeters: 900)), interactionModes: []) {
                Marker(sede, coordinate: c).tint(p.acento)
            }
            .frame(height: 168)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        } else if buscando {
            p.superficie2.frame(maxWidth: .infinity).frame(height: 168).accessibilityHidden(true)
        } else if let portada = pr.portada, !portada.isEmpty {
            PortadaCliente(ref: portada, alto: 168, velo: false)
        }
    }
}

// MARK: - Las horas

/// Las horas del día en orden: la que sigue lleva el punto con el color del cliente.
private struct LineaDelDia: View {
    @Environment(\.paleta) private var p
    @ScaledMetric(relativeTo: .headline) private var escala: CGFloat = 1
    let momentos: [DiaEvento.Momento]
    let activo: Int

    var body: some View {
        let conHora = momentos.contains { !$0.hora.isEmpty }
        VStack(alignment: .leading, spacing: Medida.l) {
            ForEach(Array(momentos.enumerated()), id: \.offset) { i, m in
                HStack(alignment: .firstTextBaseline, spacing: Medida.m) {
                    if conHora {
                        Text(m.hora).font(Tipo.dato(17, relativeTo: .headline)).foregroundStyle(p.texto)
                            .minimumScaleFactor(0.8)
                            .frame(width: 54 * escala, alignment: .leading)
                    }
                    Circle().fill(i == activo ? p.acento : p.superficie2)
                        .overlay { if i != activo { Circle().strokeBorder(p.apagado.opacity(0.35), lineWidth: 1) } }
                        .frame(width: 12, height: 12)
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                        if let d = m.detalle { Text(d).font(Tipo.secundario()).foregroundStyle(p.apagado) }
                    }
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(Medida.l)
        .tarjeta(radio: Medida.radioPase)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}

// MARK: - Hoja con el detalle

/// Lo que abre un acceso o una fila: datos publicados o preguntas.
private struct HojaDelDia: Identifiable {
    let modulo: String
    let titulo: String
    var puntos: [DiaEvento.Punto] = []
    var preguntas: [PaginaIA.Pregunta] = []
    var mapa: URL?
    var id: String { titulo }
}

private struct HojaDetalleDia: View {
    @Environment(\.paleta) private var p
    @Environment(\.openURL) private var abrir
    let hoja: HojaDelDia

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Medida.l) {
                HStack(spacing: Medida.m) {
                    Icono3D(modulo: hoja.modulo, lado: 52)
                    TituloBloque(texto: hoja.titulo)
                }
                Grupo {
                    if !hoja.preguntas.isEmpty {
                        ListaPreguntas(preguntas: hoja.preguntas)
                    } else {
                        ForEach(Array(hoja.puntos.enumerated()), id: \.offset) { i, x in
                            if i > 0 { DivisorFila(sangria: Medida.l) }
                            FilaGrupo(titulo: x.titulo, detalle: x.detalle)
                        }
                    }
                }
                if let mapa = hoja.mapa { BotonPrimario(texto: "Abrir en Mapas") { abrir(mapa) } }
            }
            .padding(.horizontal, Medida.margen).padding(.top, Medida.xxl).padding(.bottom, Medida.xl)
        }
        .background(p.fondo)
    }
}

/// Compartir la tienda, términos y privacidad del cliente (su host).
private struct EnlacesCliente: View {
    @Environment(Modelo.self) private var modelo
    let presentacion: Presentacion

    var body: some View {
        let web = modelo.cliente.web
        let compartir = modelo.cliente.editorial?.compartir ?? "Comparte \(modelo.cliente.nombre)"
        let mensaje = [presentacion.titulo, presentacion.fechas].compactMap { $0 }.joined(separator: " · ") + ". Boletos oficiales:"
        ShareLink(item: web, message: Text(mensaje)) {
            FilaGrupo(icono: "square.and.arrow.up", titulo: compartir)
        }
        .buttonStyle(PresionFila())
        DivisorFila()
        Link(destination: web.appendingPathComponent("terminos")) {
            FilaGrupo(icono: "doc.text", titulo: "Términos y condiciones", accesorio: .externo)
        }
        .buttonStyle(PresionFila())
        DivisorFila()
        Link(destination: web.appendingPathComponent("privacidad")) {
            FilaGrupo(icono: "hand.raised", titulo: "Aviso de privacidad", accesorio: .externo)
        }
        .buttonStyle(PresionFila())
    }
}

/// Sello, «{Cliente} · Boletos con ExperienceBT» (marca blanca) y versión.
private struct PieVersion: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p

    var body: some View {
        VStack(spacing: 0) {
            SelloEbt()
            if modelo.cliente.editorial == nil {
                Text("\(modelo.cliente.nombre) · Boletos con ExperienceBT")
                    .font(Tipo.nota()).foregroundStyle(p.apagado)
                    .multilineTextAlignment(.center)
                    .padding(.bottom, Medida.xs)
            }
            Text("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                .font(Tipo.dato(13, relativeTo: .footnote)).foregroundStyle(p.apagado)
        }
        .frame(maxWidth: .infinity)
    }
}

/// Control segmentado propio: cada segmento mide ≥ 44 pt (el `Picker` segmentado del sistema se queda en ~32 pt).
/// Neutro, sin rosa: el activo es tinta sobre superficie, encima de un riel `superficie2`.
struct SelectorApariencia: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    @Binding var seleccion: Apariencia
    @Namespace private var espacio

    var body: some View {
        HStack(spacing: 2) {
            ForEach(Apariencia.allCases) { opcion in
                let activa = opcion == seleccion
                Button {
                    withAnimation(Movimiento.corto(quieto)) { seleccion = opcion }
                } label: {
                    Text(opcion.titulo)
                        .font(activa ? Tipo.renglon() : Tipo.fila())
                        .foregroundStyle(activa ? p.texto : p.apagado)
                        .lineLimit(1).minimumScaleFactor(0.85)
                        .padding(.horizontal, Medida.s)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background {
                            if activa {
                                RoundedRectangle(cornerRadius: Medida.radioFila - 3, style: .continuous)
                                    .fill(p.superficie)
                                    .shadow(color: .black.opacity(p.oscuro ? 0 : 0.08), radius: 3, y: 1)
                                    .overlay(RoundedRectangle(cornerRadius: Medida.radioFila - 3, style: .continuous)
                                        .strokeBorder(p.linea, lineWidth: p.oscuro ? 1 : 0))
                                    .matchedGeometryEffect(id: "activa", in: espacio)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(activa ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(3)
        .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.superficie2))
        .sensoryFeedback(.selection, trigger: seleccion)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Apariencia")
    }
}
