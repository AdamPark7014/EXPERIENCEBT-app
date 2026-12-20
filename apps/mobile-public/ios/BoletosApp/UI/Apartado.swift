import SwiftUI

/// «Tus boletos están apartados · 14:32» arriba de la hoja de datos (ronda 9, Ola 2 §2.3). Cuenta en mono desde el
/// `expiresAt` del apartado; con 2 minutos o menos cambia a «Te quedan 1:59» en el color de aviso.
struct BarraApartado: View {
    @Environment(\.paleta) private var p
    let vence: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let faltan: Int = max(0, Int(vence.timeIntervalSince(ctx.date).rounded(.down)))
            let poco: Bool = faltan <= 120
            HStack(spacing: Medida.s) {
                Image(systemName: poco ? "exclamationmark.circle.fill" : "lock.circle")
                    .foregroundStyle(poco ? p.aviso : p.texto)
                    .accessibilityHidden(true)
                Text(poco ? "Te quedan" : "Tus boletos están apartados ·")
                    .font(Tipo.nota()).foregroundStyle(p.texto)
                Text(Formato.minutosSegundos(faltan))
                    .font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(poco ? p.aviso : p.texto)
                    .monospacedDigit()
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Medida.m).padding(.vertical, Medida.s)
            .frame(minHeight: 44)
            .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.superficie2))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Self.lectura(faltan))
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    static func lectura(_ faltan: Int) -> String {
        let m = faltan / 60
        let s = faltan % 60
        let tiempo = m > 0 ? "\(m) minutos y \(s) segundos" : "\(s) segundos"
        return faltan <= 120 ? "Te quedan \(tiempo) para pagar" : "Tus boletos están apartados. Quedan \(tiempo)."
    }
}

/// El apartado venció con la hoja abierta: «Se liberaron tus boletos» + «Volver a intentarlo».
struct ApartadoLiberado: View {
    @Environment(\.paleta) private var p
    let cargando: Bool
    let error: String?
    let reintentar: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: "clock.badge.xmark").font(.system(size: 30, weight: .semibold)).foregroundStyle(p.texto)
                .frame(width: 64, height: 64).background(Circle().fill(p.superficie2))
                .accessibilityHidden(true)
            Text("Se liberaron tus boletos").font(Tipo.seccion()).tracking(Tipo.apretado(22)).foregroundStyle(p.texto)
                .multilineTextAlignment(.center).padding(.top, Medida.l)
                .accessibilityAddTraits(.isHeader)
            Text("Pasó el tiempo para pagar y otras personas ya pueden comprarlos. Si siguen disponibles, te los apartamos otra vez.")
                .font(Tipo.cuerpo()).foregroundStyle(p.apagado).multilineTextAlignment(.center).padding(.top, Medida.s)
                .fixedSize(horizontal: false, vertical: true)
            if let error {
                Text(error).font(Tipo.nota()).foregroundStyle(p.error).multilineTextAlignment(.center).padding(.top, Medida.m)
            }
            BotonPrimario(texto: "Volver a intentarlo", icono: "arrow.clockwise", cargando: cargando, accion: reintentar)
                .padding(.top, Medida.xl)
        }
        .padding(.horizontal, Medida.margen).padding(.vertical, Medida.xxl)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(p.superficie)
    }
}

/// Código de preventa o de promoción (ronda 9, Ola 2 §2.4).
/// - `preventa`: la venta lo pide; es el primer paso y viaja como `saleCode` al apartar.
/// - Si no: «¿Tienes un código?» plegable; «Aplicar» recalcula el total con `promotionCode`.
struct SeccionCodigo: View {
    @Environment(Modelo.self) private var modelo
    @Environment(\.paleta) private var p
    let evento: Evento
    let seleccion: Seleccion
    let preventa: Bool
    @State private var abierto = false
    @State private var texto = ""
    @State private var aplicando = false

    var body: some View {
        if preventa {
            preventaVista
        } else {
            promoVista
        }
    }

    private var preventaVista: some View {
        let m = modelo
        return VStack(alignment: .leading, spacing: Medida.s) {
            HStack(spacing: Medida.m) {
                IconoFila(sistema: "key")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Esta preventa necesita un código").font(Tipo.renglon()).foregroundStyle(p.texto)
                        .accessibilityAddTraits(.isHeader)
                    Text("Escríbelo tal como te llegó. Lo revisamos al apartar tus boletos.")
                        .font(Tipo.secundario()).foregroundStyle(p.apagado)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            campo(texto: Binding(get: { m.codigoPreventa },
                                 set: { m.codigoPreventa = String($0.uppercased().prefix(64)); m.errorCodigo = nil }))
            if let e = modelo.errorCodigo {
                Text(e).font(Tipo.nota()).foregroundStyle(p.error)
            }
        }
        .padding(Medida.l)
        .tarjeta(radio: Medida.radioFila)
    }

    @ViewBuilder private var promoVista: some View {
        if !modelo.codigoPromo.isEmpty {
            HStack(spacing: Medida.m) {
                IconoFila(sistema: "tag")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Código aplicado").font(Tipo.fila()).foregroundStyle(p.texto)
                    Text(modelo.codigoPromo).font(Tipo.dato(14, relativeTo: .footnote)).foregroundStyle(p.apagado)
                }
                Spacer(minLength: Medida.s)
                if let d = modelo.totalExacto(seleccion)?.descuento, d > 0.004 {
                    Text("−" + Formato.pesos(d)).font(Tipo.dato(15)).foregroundStyle(p.exito)
                }
                BotonTexto(texto: "Quitar") { modelo.quitarPromo() }
            }
            .padding(.leading, Medida.l).padding(.vertical, Medida.xs)
            .tarjeta(radio: Medida.radioFila)
            .accessibilityElement(children: .contain)
        } else {
            VStack(alignment: .leading, spacing: Medida.s) {
                Button {
                    withAnimation(.snappy(duration: 0.2)) { abierto.toggle() }
                } label: {
                    HStack(spacing: Medida.s) {
                        Image(systemName: "tag").accessibilityHidden(true)
                        Text("¿Tienes un código?").font(Tipo.fila())
                        Spacer(minLength: 0)
                        Image(systemName: abierto ? "chevron.up" : "chevron.down").font(.footnote.weight(.semibold))
                            .foregroundStyle(p.apagado).accessibilityHidden(true)
                    }
                    .foregroundStyle(p.texto)
                    .frame(minHeight: Medida.toque)
                    .contentShape(Rectangle())
                }
                .buttonStyle(Presionable())
                .accessibilityValue(estadoPlegable)
                if abierto {
                    HStack(spacing: Medida.s) {
                        campo(texto: Binding(get: { texto }, set: { texto = String($0.uppercased().prefix(64)); modelo.errorCodigo = nil }))
                        BotonTonal(texto: aplicando ? "…" : "Aplicar", completo: false) { aplicar() }
                            .disabled(aplicando || texto.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    if let e = modelo.errorCodigo {
                        Text(e).font(Tipo.nota()).foregroundStyle(p.error)
                    }
                }
            }
            .padding(.horizontal, Medida.l).padding(.vertical, Medida.xs)
            .tarjeta(radio: Medida.radioFila)
        }
    }

    private var estadoPlegable: String { abierto ? "Abierto" : "Cerrado" }

    private func aplicar() {
        guard !aplicando else { return }
        aplicando = true
        Task {
            await modelo.aplicarPromo(texto, seleccion: seleccion)
            aplicando = false
            if !modelo.codigoPromo.isEmpty { texto = "" }
        }
    }

    private func campo(texto: Binding<String>) -> some View {
        TextField("Código", text: texto)
            .font(Tipo.dato(16, relativeTo: .body)).foregroundStyle(p.texto)
            .textInputAutocapitalization(.characters)
            .autocorrectionDisabled()
            .submitLabel(.done)
            .padding(.horizontal, Medida.l).frame(minHeight: Medida.boton)
            .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
            .overlay {
                if modelo.errorCodigo != nil {
                    RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).strokeBorder(p.error, lineWidth: 1.5)
                }
            }
            .accessibilityLabel("Código")
    }
}

/// Los lugares numerados que tocaron con «Mejores lugares disponibles» (ronda 9, Ola 2 §2.2):
/// «Sección B · Fila 4 · Asientos 11–12» con «Buscar otros». Aceptar es seguir con la compra.
struct TusLugares: View {
    @Environment(\.paleta) private var p
    let resumen: String
    let buscando: Bool
    let error: String?
    let buscarOtros: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Medida.xs) {
            HStack(alignment: .center, spacing: Medida.m) {
                IconoFila(sistema: "chair")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Tus lugares").font(Tipo.nota()).foregroundStyle(p.apagado)
                    Text(resumen).font(Tipo.dato(15)).foregroundStyle(p.texto)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: Medida.s)
                if buscando {
                    ProgressView().frame(width: Medida.toque, height: Medida.toque)
                } else {
                    BotonTexto(texto: "Buscar otros", accion: buscarOtros)
                }
            }
            if let error {
                Text(error).font(Tipo.nota()).foregroundStyle(p.aviso)
            }
        }
        .padding(.leading, Medida.m).padding(.vertical, Medida.s)
        .background(RoundedRectangle(cornerRadius: Medida.radioFila, style: .continuous).fill(p.fondo))
        .accessibilityElement(children: .combine)
    }
}
