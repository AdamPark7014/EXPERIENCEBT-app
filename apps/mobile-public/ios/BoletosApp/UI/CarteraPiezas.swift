import SwiftUI
import UIKit

// Piezas de «Mis boletos» (lista, boleto abierto y detalle de la compra). Todas llevan el prefijo `Cartera` para no
// chocar con otros tipos del módulo.

// MARK: - Datos del lugar (solo lo que traen los pases)

/// Una columna de datos: «Zona · VIP».
struct CarteraDato: Identifiable, Equatable {
    let etiqueta: String
    let valor: String
    var id: String { etiqueta }
}

/// Zona, fila y lugares tal cual los guarda cada pase. Si un pase no trae el dato (entrada general), esa columna no
/// existe: nada se inventa ni se parte un texto libre.
enum CarteraLugares {
    /// Columnas de una orden o de un solo acceso. [sinLugar] es lo que se muestra cuando ningún pase trae zona, fila ni
    /// lugar (por ejemplo «Boletos · 2»); `nil` = nada.
    static func columnas(de pases: [Pase], sinLugar: CarteraDato?) -> [CarteraDato] {
        let zonas = unicos(pases.compactMap { $0.section })
        let filas = unicos(pases.compactMap { $0.row })
        var asientos: [(fila: String?, numero: String)] = []
        for pase in pases {
            guard let n = pase.seatNumber?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty else { continue }
            asientos.append((fila: pase.row?.trimmingCharacters(in: .whitespacesAndNewlines), numero: n))
        }
        var salida: [CarteraDato] = []
        if !zonas.isEmpty { salida.append(CarteraDato(etiqueta: "Zona", valor: lista(zonas))) }
        if !filas.isEmpty { salida.append(CarteraDato(etiqueta: filas.count > 1 ? "Filas" : "Fila", valor: lista(filas))) }
        if !asientos.isEmpty {
            let valor: String
            if asientos.count > 6 {
                valor = "\(asientos.count) lugares"
            } else {
                // Con varias filas, cada lugar lleva la suya («C-7, D-3»); con una sola, basta el número.
                let nombres = asientos.map { a -> String in
                    if filas.count > 1, let f = a.fila, !f.isEmpty { return "\(f)-\(a.numero)" }
                    return a.numero
                }
                valor = lista(nombres)
            }
            salida.append(CarteraDato(etiqueta: asientos.count == 1 ? "Lugar" : "Lugares", valor: valor))
        }
        if salida.isEmpty, let sinLugar { salida.append(sinLugar) }
        return salida
    }

    /// Sin repetidos, sin vacíos y en el mismo orden.
    static func unicos(_ valores: [String]) -> [String] {
        var vistos = Set<String>()
        return valores.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && vistos.insert($0).inserted }
    }

    /// «7 y 8», «7, 8 y 9».
    static func lista(_ elementos: [String]) -> String {
        let f = ListFormatter()
        f.locale = Locale(identifier: "es_MX")
        return f.string(from: elementos) ?? elementos.joined(separator: ", ")
    }
}

/// «Faltan 89 días» solo con una fecha real del evento.
enum CarteraTiempo {
    static func etiqueta(_ orden: OrdenGuardada, ahora: Date = .now) -> String? {
        etiqueta(inicio: orden.iniciaEvento, fin: orden.terminaEvento, ahora: ahora, en: orden.zonaEvento)
    }

    static func etiqueta(inicio: Date?, fin: Date?, ahora: Date = .now, en zona: String? = nil) -> String? {
        guard let inicio else { return nil }
        if inicio <= ahora {
            guard let fin, fin > ahora else { return nil }
            return "En curso"
        }
        switch Falta.dias(inicio, desde: ahora, en: zona) {
        case 0: return "Es hoy"
        case 1: return "Es mañana"
        case let d: return "Faltan \(d) días"
        }
    }
}

// MARK: - Botones redondos

/// Círculo de 44 con su ícono (zona táctil de 48). Con [vidrio], sobre fotos.
struct CarteraCirculoIcono: View {
    @Environment(\.paleta) private var p
    let icono: String
    var vidrio = false

    var body: some View {
        Image(systemName: icono)
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(vidrio ? Color.white : p.texto)
            .frame(width: 44, height: 44)
            .background { fondo }
            .frame(width: Medida.toque, height: Medida.toque)
            .contentShape(Circle())
    }

    @ViewBuilder private var fondo: some View {
        if vidrio {
            Circle().fill(.ultraThinMaterial).environment(\.colorScheme, .dark)
        } else {
            Circle().fill(p.superficie2)
        }
    }
}

struct CarteraCirculoBoton: View {
    let icono: String
    let etiqueta: String
    var vidrio = false
    let accion: () -> Void

    var body: some View {
        Button(action: accion) { CarteraCirculoIcono(icono: icono, vidrio: vidrio) }
            .buttonStyle(Presionable())
            .accessibilityLabel(etiqueta)
    }
}

// MARK: - Segmentos «Próximos · 2 | Pasados»

struct CarteraSegmentos: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let titulos: [String]
    @Binding var seleccion: Int

    var body: some View {
        HStack(spacing: 0) {
            ForEach(titulos.indices, id: \.self) { i in
                let activo = i == seleccion
                Button {
                    withAnimation(Movimiento.corto(quieto)) { seleccion = i }
                } label: {
                    Text(titulos[i]).font(Tipo.renglon())
                        .foregroundStyle(activo ? p.texto : p.apagado)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background { if activo { Capsule().fill(p.superficie) } }
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(activo ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(4)
        .background(Capsule().fill(p.superficie2))
        .sensoryFeedback(.selection, trigger: seleccion)
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

// MARK: - Foto del evento

/// El cartel de la orden recortado a un alto; sin cartel, la superficie fuerte de la marca de la orden (o del cliente).
struct CarteraFoto: View {
    @Environment(Modelo.self) private var modelo
    let orden: OrdenGuardada
    var alto: CGFloat
    /// Lleva el nombre del evento encima.
    var conTexto = false

    var body: some View {
        Color.clear.frame(maxWidth: .infinity).frame(height: alto)
            .overlay { contenido }
            .clipped()
            .accessibilityHidden(true)
    }

    @ViewBuilder private var contenido: some View {
        if let ref = modelo.imagenPase(orden) {
            ImagenCliente(ref: ref, ambiente: conTexto)
        } else {
            (orden.marca.map { Color(hexTexto: $0.profundo) } ?? modelo.profundo(de: modelo.clienteDe(orden.host)))
        }
    }
}

/// Columnas de datos («Zona · VIP»): etiqueta chica arriba y el valor debajo, repartidas a lo ancho.
struct CarteraColumnas: View {
    @Environment(\.paleta) private var p
    let datos: [CarteraDato]
    var fuenteValor: Font = Tipo.renglon()
    var tinta: Color?
    var tintaApagada: Color?

    var body: some View {
        HStack(alignment: .top, spacing: Medida.l) {
            ForEach(datos) { d in
                VStack(alignment: .leading, spacing: 2) {
                    Text(d.etiqueta).font(Tipo.nota()).foregroundStyle(tintaApagada ?? p.apagado)
                    Text(d.valor).font(fuenteValor).foregroundStyle(tinta ?? p.texto)
                        .lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.leading)
                }
                .accessibilityElement(children: .combine)
                if d.id != datos.last?.id { Spacer(minLength: 0) }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Boleto recibido

/// «Te enviaron 1 boleto … Aceptar»: un envío pendiente de otra persona a la cuenta de este teléfono.
struct CarteraAvisoRecibido: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let transferencia: Transferencia
    @State private var trabajando = false

    private var detalle: String {
        var partes = [transferencia.evento]
        if let l = transferencia.lugar, !l.isEmpty { partes.append(l) }
        if let v = transferencia.vence { partes.append("vence \(Falta.texto(v))") }
        return partes.joined(separator: " · ")
    }

    var body: some View {
        HStack(spacing: Medida.m) {
            IconoFila(sistema: "gift")
            VStack(alignment: .leading, spacing: 2) {
                Text("Te enviaron 1 boleto").font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                Text(detalle).font(Tipo.nota()).foregroundStyle(p.apagado).lineLimit(6).multilineTextAlignment(.leading)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: Medida.s)
            BotonCompacto(texto: "Aceptar", cargando: trabajando, accion: aceptar)
            .accessibilityLabel("Aceptar el boleto de \(transferencia.evento)")
        }
        .padding(.horizontal, Medida.l).padding(.vertical, Medida.m)
        .tarjeta()
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private func aceptar() {
        guard let codigo = transferencia.codigo, !trabajando else { return }
        trabajando = true
        Task {
            let fallo = await modelo.aceptarTransferencia(codigo)
            trabajando = false
            modelo.aviso = fallo ?? "Boleto agregado a Mis boletos"
        }
    }
}

// MARK: - Opciones de una orden (menú «…» y menú contextual)

struct CarteraBotonesOrden: View {
    @Environment(Modelo.self) private var modelo
    let orden: OrdenGuardada
    let pedirQuitar: () -> Void

    var body: some View {
        if !orden.recibida {
            Button("Detalle de la compra", systemImage: "doc.text.magnifyingglass") { modelo.detalleAbierto = orden.publicId }
            Button("Copiar folio", systemImage: "doc.on.doc") {
                UIPasteboard.general.string = orden.publicId
                modelo.aviso = "Folio copiado"
            }
            Divider()
        }
        Button("Quitar de este equipo", systemImage: "trash", role: .destructive, action: pedirQuitar)
    }
}

/// «…» de una orden: detalle de la compra, copiar folio y quitar (con confirmación).
struct CarteraMenuOrden: View {
    let orden: OrdenGuardada
    var vidrio = false
    @State private var confirmar = false

    var body: some View {
        Menu {
            CarteraBotonesOrden(orden: orden) { confirmar = true }
        } label: {
            CarteraCirculoIcono(icono: "ellipsis", vidrio: vidrio)
        }
        .accessibilityLabel("Más opciones de la compra \(orden.publicId)")
        .carteraConfirmaQuitar($confirmar, orden: orden)
    }
}

private struct CarteraConfirmaQuitar: ViewModifier {
    @Environment(Modelo.self) private var modelo
    @Binding var presentado: Bool
    let orden: OrdenGuardada

    func body(content: Content) -> some View {
        content.confirmationDialog("¿Quitar de este equipo?", isPresented: $presentado, titleVisibility: .visible) {
            Button("Quitar", role: .destructive) { modelo.quitar(orden.publicId) }
        } message: {
            Text(orden.recibida
                 ? "El boleto sigue siendo tuyo: vuelve a aparecer al actualizar tu cuenta."
                 : "La compra sigue siendo tuya: puedes volver a agregarla con el enlace del correo.")
        }
    }
}

extension View {
    func carteraConfirmaQuitar(_ presentado: Binding<Bool>, orden: OrdenGuardada) -> some View {
        modifier(CarteraConfirmaQuitar(presentado: presentado, orden: orden))
    }
}

// MARK: - El próximo boleto, con su QR a la vista

/// El boleto del próximo evento tal cual, sin abrir nada; con varios accesos se desliza. Tocarlo lo abre con todo el brillo.
struct CarteraBoletoVivo: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada
    let datos: PasesGuardados
    @State private var cache = CacheQr()
    @State private var pagina: Int? = 0
    @State private var transferir = false

    var body: some View {
        let total = datos.pases.count
        VStack(spacing: Medida.s) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 0) {
                    ForEach(datos.pases.indices, id: \.self) { i in
                        Button { modelo.boletoAbierto = orden.publicId } label: {
                            CarteraPaseBoleto(orden: orden, pase: datos.pases[i], n: i + 1, total: total, datos: datos, cache: cache)
                        }
                        .buttonStyle(Presionable())
                        .accessibilityHint("Abre el boleto con el brillo al máximo")
                        .padding(.horizontal, Medida.margen).padding(.top, Medida.xs).padding(.bottom, Medida.l)
                        .containerRelativeFrame(.horizontal)
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.paging)
            .scrollPosition(id: $pagina)
            .padding(.horizontal, -Medida.margen)
            if total > 1 { PuntosPagina(total: total, activa: pagina ?? 0) }
            AccionesBoleto(orden: orden, enviar: { transferir = true }, compra: { modelo.detalleAbierto = orden.publicId })
        }
        .sheet(isPresented: $transferir) {
            HojaTransferir(publicId: orden.publicId).environment(\.paleta, p).presentationDragIndicator(.visible)
        }
    }
}

/// Puntos de página: el activo es una píldora.
struct PuntosPagina: View {
    @Environment(\.paleta) private var p
    @Environment(\.accessibilityReduceMotion) private var quieto
    let total: Int
    let activa: Int

    var body: some View {
        HStack(spacing: 7) {
            ForEach(0..<total, id: \.self) { i in
                Capsule().fill(p.texto.opacity(i == activa ? 1 : 0.3)).frame(width: i == activa ? 22 : 7, height: 7)
            }
        }
        .frame(maxWidth: .infinity)
        .animation(Movimiento.corto(quieto), value: activa)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Boleto \(activa + 1) de \(total). Desliza para ver los demás.")
    }
}

/// El próximo boleto en una franja: qué es, en cuánto y su QR a un toque.
struct FranjaBoleto: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada

    var body: some View {
        let cuando = orden.iniciaEvento.flatMap { $0 > .now ? Falta.texto($0, en: orden.zonaEvento) : nil }
        Button { modelo.boletoAbierto = orden.publicId } label: {
            HStack(spacing: Medida.m) {
                CarteraFoto(orden: orden, alto: 52).frame(width: 52)
                    .clipShape(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(["Tu próximo boleto", cuando].compactMap { $0 }.joined(separator: " · "))
                        .font(Tipo.nota()).foregroundStyle(Color.white.opacity(0.75)).lineLimit(1).minimumScaleFactor(0.85)
                    Text(orden.titulo).font(Tipo.renglon()).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
                Image(systemName: orden.qrListo ? "qrcode" : "ticket").font(.system(size: 22, weight: .semibold)).foregroundStyle(p.sobreCromo)
                    .frame(width: 48, height: 48)
                    .background(Cromo.pastilla, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .padding(10)
            .background(p.oscuro ? p.superficie2 : Color(hex: 0x0B0D10), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable())
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Abre el código QR")
    }
}

// MARK: - Fila compacta (los demás boletos)

struct CarteraFilaCompacta: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let orden: OrdenGuardada
    var atenuada = false
    @State private var confirmar = false

    private var conQr: Bool { orden.pagada && orden.qrListo }

    private var subtitulo: String {
        let n = orden.accesos
        let boletos: String? = n > 0 ? (n == 1 ? "1 boleto" : "\(n) boletos") : nil
        // En dos renglones: juntos no caben y el punto separador quedaba suelto al final del primero.
        return [modelo.fechas(de: orden), boletos].compactMap { $0 }.joined(separator: "\n")
    }

    /// El chip solo aparece si algo pide atención: pago por confirmar, enlace vencido, QR sin descargar…
    private var conChip: Bool { !(orden.situacion() == .pagada && orden.qrListo && !orden.vencida && !orden.cambioDeFecha) }

    var body: some View {
        HStack(spacing: 0) {
            Button { modelo.boletoAbierto = orden.publicId } label: { contenido }
                .buttonStyle(Presionable())
                .accessibilityHint(orden.pagada ? "Abre el código QR" : "Abre el estado de la compra")
            if !conQr { CarteraMenuOrden(orden: orden) }
        }
        .padding(.vertical, Medida.m)
        .opacity(atenuada ? 0.85 : 1)
        .contextMenu { CarteraBotonesOrden(orden: orden) { confirmar = true } }
        .carteraConfirmaQuitar($confirmar, orden: orden)
        .accessibilityAction(named: "Detalle de la compra") {
            if !orden.recibida { modelo.detalleAbierto = orden.publicId }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }

    private var contenido: some View {
        HStack(spacing: Medida.m) {
            CarteraFoto(orden: orden, alto: 58).frame(width: 58)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text(orden.titulo).font(Tipo.renglon()).foregroundStyle(p.texto)
                    .lineLimit(2).multilineTextAlignment(.leading)
                if !subtitulo.isEmpty {
                    Text(subtitulo).font(Tipo.nota()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                }
                if conChip {
                    ChipEstado(orden: orden, enCurso: modelo.pasesEnCurso.contains(orden.publicId)).padding(.top, 2)
                }
            }
            Spacer(minLength: Medida.s)
            if conQr {
                Image(systemName: "qrcode").font(.system(size: 17, weight: .semibold)).foregroundStyle(p.texto)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(p.superficie2))
                    .accessibilityHidden(true)
            }
        }
        .contentShape(Rectangle())
    }
}

// MARK: - Fila de la compra

/// Fila plana: ícono de línea, título, detalle y algo a la derecha.
struct CarteraFilaCompra<Derecha: View>: View {
    @Environment(\.paleta) private var p
    let icono: String
    let titulo: String
    var detalle: String?
    @ViewBuilder let derecha: Derecha

    var body: some View {
        HStack(spacing: Medida.m) {
            IconoFila(sistema: icono)
            VStack(alignment: .leading, spacing: 2) {
                Text(titulo).font(Tipo.fila()).foregroundStyle(p.texto).multilineTextAlignment(.leading)
                if let detalle {
                    Text(detalle).font(Tipo.secundario()).foregroundStyle(p.apagado).multilineTextAlignment(.leading)
                }
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: Medida.s)
            derecha
        }
        .padding(.vertical, Medida.m)
        .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
        .contentShape(Rectangle())
    }
}
