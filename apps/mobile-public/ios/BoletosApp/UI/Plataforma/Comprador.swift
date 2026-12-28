import SwiftUI

/// La foto de arriba de Inicio: a quién saluda, su cuenta y el buscador. La hoja del contenido se monta encima.
struct PortadaInicio: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let titulo: String
    /// Lo que ocupa la hora.
    let arriba: CGFloat

    private var nombre: String? { modelo.cuenta.map { $0.nombre.isEmpty ? $0.correo : $0.nombre } }

    var body: some View {
        VStack(spacing: Medida.l) {
            HStack(spacing: Medida.m) {
                Text(titulo).font(Tipo.titulo()).tracking(Tipo.apretado(34)).foregroundStyle(.white)
                    .lineLimit(2).minimumScaleFactor(0.7)
                    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                Button { modelo.pestana = .cuenta } label: {
                    Group {
                        if let nombre { Text(AvatarIniciales.letras(nombre)).font(Tipo.enlace()) } else { Image(systemName: "person").font(.system(size: 18, weight: .semibold)) }
                    }
                    .foregroundStyle(p.sobreCromo)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(Cromo.pastilla))
                    .frame(width: Medida.toque, height: Medida.toque)
                    .contentShape(Circle())
                    .dynamicTypeSize(...DynamicTypeSize.large)
                }
                .buttonStyle(Presionable())
                .accessibilityLabel(nombre == nil ? "Entrar a tu cuenta" : "Tu cuenta")
            }
            Button { modelo.buscar(nil) } label: {
                HStack(spacing: Medida.m) {
                    Image(systemName: "magnifyingglass").font(.system(size: 18, weight: .semibold))
                    Text("Evento, lugar o ciudad").font(Tipo.cuerpo()).lineLimit(1).minimumScaleFactor(0.8)
                    Spacer(minLength: 0)
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 18).frame(minHeight: 50)
                .background(Capsule().fill(.white.opacity(0.22)))
                .overlay { Capsule().strokeBorder(.white.opacity(0.35), lineWidth: 1) }
                .contentShape(Capsule())
            }
            .buttonStyle(Presionable())
            .accessibilityLabel("Buscar eventos")
        }
        .padding(.horizontal, Medida.margen)
        .padding(.top, arriba + Medida.s)
        .padding(.bottom, Medida.l + 28)
        .background {
            Color(hex: 0x14171C)
                .overlay(alignment: .top) { Image("foto_ebt").resizable().scaledToFill() }
                .overlay {
                    LinearGradient(stops: [.init(color: .black.opacity(0.6), location: 0), .init(color: .black.opacity(0.38), location: 0.5),
                                           .init(color: .black.opacity(0.66), location: 1)], startPoint: .top, endPoint: .bottom)
                }
                .clipped()
                .accessibilityHidden(true)
        }
    }
}

/// El boleto que sigue, con la foto y el color de su cliente: qué es, cuándo, dónde se sienta y su QR a un toque.
struct PaseProximo: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada

    private var datos: [(String, String)] {
        var r: [(String, String)] = []
        if let i = orden.iniciaEvento, let f = orden.terminaEvento, f > i, Falta.variosDias(i, f, en: orden.zonaEvento) {
            // La hora en que abre el primer día no dice nada de un evento de varios.
            r.append(("Fechas", String(Formato.rangoFechas(i, f, en: orden.zonaEvento).dropLast(5))))
        } else if let i = orden.iniciaEvento {
            let dia = Formato.diaCorto(i, en: orden.zonaEvento)
            r.append(("Día", dia.prefix(1).uppercased() + dia.dropFirst()))
            r.append(("Hora", Formato.horaSede(i, en: orden.zonaEvento)))
        }
        if orden.accesos <= 1, let lugar = orden.pases?.pases.first?.lugar { r.append(("Lugar", lugar)) } else { r.append(("Boletos", "\(max(1, orden.accesos))")) }
        return r
    }

    var body: some View {
        let oscuro = orden.marca.map { Color(hexTexto: $0.profundo) } ?? modelo.profundo(de: modelo.clienteDe(orden.host))
        let vivo = orden.marca.map { Color(hexTexto: $0.acento ?? $0.primario) } ?? Color(hex: 0x1D4ED8)
        let falta = orden.iniciaEvento.flatMap { $0 > .now ? Falta.texto($0, en: orden.zonaEvento) : nil }
        Button { modelo.boletoAbierto = orden.publicId } label: {
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(["Tu próximo evento", falta].compactMap { $0 }.joined(separator: ", "))
                        .font(Tipo.secundario()).foregroundStyle(.white.opacity(0.85)).lineLimit(2)
                    Text(orden.titulo).font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                    Spacer(minLength: 14)
                    HStack(alignment: .top, spacing: 14) {
                        ForEach(Array(datos.enumerated()), id: \.offset) { _, d in
                            VStack(alignment: .leading, spacing: 1) {
                                Text(d.0).font(Tipo.nota()).foregroundStyle(.white.opacity(0.78)).lineLimit(1)
                                Text(d.1).font(Tipo.enlace()).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.8)
                            }
                        }
                    }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.leading, 18).padding(.trailing, 14).padding(.vertical, Medida.l)
                // La línea por donde se corta el talón.
                Rectangle().fill(.clear).frame(width: 1)
                    .overlay {
                        GeometryReader { geo in
                            Path { t in t.move(to: .zero); t.addLine(to: CGPoint(x: 0, y: geo.size.height)) }
                                .stroke(.white.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [5, 5]))
                        }
                    }
                    .padding(.vertical, Medida.l)
                VStack(spacing: Medida.s) {
                    Image(systemName: orden.qrListo ? "qrcode" : "ticket").font(.system(size: 28, weight: .semibold)).foregroundStyle(p.sobreCromo)
                        .frame(width: 56, height: 56)
                        .background(Cromo.pastilla, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    Text("Abrir").font(Tipo.enlace()).foregroundStyle(.white)
                }
                .frame(width: 92)
            }
            .frame(minHeight: 156)
            .background {
                oscuro
                    .overlay { if let ref = modelo.imagenPase(orden) { ImagenCliente(ref: ref, ambiente: true) } }
                    .overlay {
                        LinearGradient(stops: [.init(color: oscuro.opacity(0.96), location: 0), .init(color: oscuro.opacity(0.82), location: 0.55),
                                               .init(color: vivo.opacity(0.78), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    }
                    .clipped()
            }
            .clipShape(RoundedRectangle(cornerRadius: Medida.radioPase, style: .continuous))
            // Las muescas del boleto, del color de la hoja.
            .overlay(alignment: .topTrailing) { muesca.offset(x: -83, y: -9) }
            .overlay(alignment: .bottomTrailing) { muesca.offset(x: -83, y: 9) }
            .clipShape(Rectangle())
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Abre el código QR")
    }

    private var muesca: some View { Circle().fill(p.fondo).frame(width: 18, height: 18) }
}

/// Los dos cuadros grandes: lo que guardó, con la foto del más próximo, y recibir un boleto con su código.
struct CuadrosComprador: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.dynamicTypeSize) private var letra
    let guardados: [Evento]
    let conCodigo: () -> Void

    var body: some View {
        let pila = letra.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: Medida.m)) : AnyLayout(HStackLayout(spacing: Medida.m))
        let primero = guardados.first { $0.imagenRef(host: modelo.hostDe($0)) != nil }
        pila {
            CuadroComprador(titulo: "Guardados", detalle: detalle, foto: primero.flatMap { $0.imagenRef(host: modelo.hostDe($0)) }, modulo: "corazon") {
                modelo.buscar(Modelo.guardados)
            }
            CuadroComprador(titulo: "Tengo un código", detalle: "Recibe un boleto", foto: nil, modulo: "regalo", accion: conCodigo)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var detalle: String {
        switch guardados.count {
        case 0: "Toca el corazón de un evento"
        case 1: guardados[0].title
        default: "\(guardados.count) eventos"
        }
    }
}

private struct CuadroComprador: View {
    @Environment(\.paleta) private var p
    let titulo: String
    let detalle: String
    let foto: String?
    let modulo: String
    let accion: () -> Void

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: 20, style: .continuous)
        Button(action: accion) {
            VStack(alignment: .leading, spacing: 1) {
                Text(titulo).font(Tipo.renglon()).foregroundStyle(foto == nil ? p.texto : .white).lineLimit(2)
                Text(detalle).font(Tipo.secundario()).foregroundStyle(foto == nil ? p.apagado : .white.opacity(0.88)).lineLimit(2)
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 14).padding(.top, 62).padding(.bottom, Medida.m)
            .frame(maxWidth: .infinity, minHeight: 128, maxHeight: .infinity, alignment: .bottomLeading)
            .background {
                if let foto {
                    Color(hex: 0x14171C)
                        .overlay { ImagenCliente(ref: foto, ambiente: true) }
                        .overlay { LinearGradient(colors: [.black.opacity(0.12), .black.opacity(0.82)], startPoint: .top, endPoint: .bottom) }
                        .clipped()
                } else {
                    p.superficie2.overlay(alignment: .topTrailing) { Icono3D(modulo: modulo, lado: 72).offset(x: 10, y: -8) }
                }
            }
            .clipShape(forma)
            .contentShape(forma)
        }
        .buttonStyle(Presionable())
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
}
