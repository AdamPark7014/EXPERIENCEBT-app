import SwiftUI

/// Lo que cada quien puso primero, por cuenta y por lugar. Vive en el teléfono. Espejo de `Favoritos.kt`.
enum Favoritos {
    static let maximo = 6

    private static func llave(_ usuario: String?, _ ambito: String) -> String { "ebt.favoritos.\(ambito).\(usuario ?? "")" }

    static func leer(_ usuario: String?, _ ambito: String) -> [String]? {
        UserDefaults.standard.stringArray(forKey: llave(usuario, ambito)).flatMap { $0.isEmpty ? nil : $0 }
    }

    static func guardar(_ claves: [String], _ usuario: String?, _ ambito: String) {
        UserDefaults.standard.set(claves, forKey: llave(usuario, ambito))
    }
}

/// La cuadrícula de íconos de un perfil.
struct RejillaModulos: View {
    let modulos: [ModuleDef]
    var globos: [String: Int] = [:]
    let onAbrir: (String) -> Void

    @Environment(\.dynamicTypeSize) private var letra

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4, alignment: .top), count: letra.isAccessibilitySize ? 2 : 4), spacing: 14) {
            ForEach(modulos) { modulo in
                EbtLanzador(nombre: modulo.label, icono: modulo.icon, globo: globos[modulo.key] ?? 0) { onAbrir(modulo.key) }
            }
        }
        .padding(.horizontal, EbtDimens.gapSmall)
    }
}

/// Los favoritos como fichas. Con tres o más, `alta` ocupa dos lugares (los eventos que siguen); uno suelto al
/// final ocupa todo el ancho.
struct MosaicoFavoritos<Tarjeta: View>: View {
    let claves: [String]
    let alta: String?
    @ViewBuilder let ficha: (String) -> Tarjeta

    private var alto = AltoFicha()

    init(claves: [String], alta: String?, @ViewBuilder ficha: @escaping (String) -> Tarjeta) {
        self.claves = claves
        self.alta = alta
        self.ficha = ficha
    }

    private var conAlta: String? { alta.flatMap { claves.contains($0) && claves.count >= 3 ? $0 : nil } }

    var body: some View {
        let otros = claves.filter { $0 != conAlta }
        let resto = conAlta == nil ? otros : Array(otros.dropFirst(2))
        VStack(spacing: 10) {
            if let conAlta {
                HStack(spacing: 10) {
                    ficha(conAlta).frame(height: alto.valor * 2 + 10)
                    VStack(spacing: 10) {
                        ForEach(Array(otros.prefix(2)), id: \.self) { ficha($0) }
                    }
                }
            }
            ForEach(Array(stride(from: 0, to: resto.count, by: 2)), id: \.self) { i in
                HStack(spacing: 10) {
                    ForEach(Array(resto[i..<min(i + 2, resto.count)]), id: \.self) { clave in
                        ficha(clave).frame(height: clave == alta ? alto.valor * 2 + 10 : alto.valor)
                    }
                }
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
    }
}

/// Elegir qué va primero. El número es el lugar que ocupa.
struct HojaFavoritos: View {
    let modulos: [ModuleDef]
    let onGuardar: ([String]) -> Void
    let onCerrar: () -> Void

    @State private var lista: [String]

    init(modulos: [ModuleDef], elegidos: [String], onGuardar: @escaping ([String]) -> Void, onCerrar: @escaping () -> Void) {
        self.modulos = modulos
        self.onGuardar = onGuardar
        self.onCerrar = onCerrar
        _lista = State(initialValue: elegidos)
    }

    var body: some View {
        EbtHoja(titulo: "Tus favoritos", accion: "Guardar", activa: !lista.isEmpty, onAccion: { onGuardar(lista) }, onCerrar: onCerrar) {
            VStack(alignment: .leading, spacing: 0) {
                Text("Elige hasta \(Favoritos.maximo). Salen primero, en el orden en que los tocas.")
                    .font(.body)
                    .foregroundStyle(EbtColors.muted)
                    .padding(.bottom, 6)
                ForEach(modulos) { modulo in renglon(modulo) }
            }
        }
    }

    private func renglon(_ modulo: ModuleDef) -> some View {
        let lugar = lista.firstIndex(of: modulo.key)
        return Button {
            if let lugar { lista.remove(at: lugar) } else { lista.append(modulo.key) }
        } label: {
            HStack(spacing: 14) {
                EbtIcono3D(modulo.icon, size: 46)
                VStack(alignment: .leading, spacing: 2) {
                    Text(modulo.label).font(.body.weight(.semibold)).foregroundStyle(EbtColors.paper)
                    if !modulo.blurb.isEmpty { Text(modulo.blurb).font(.footnote).foregroundStyle(EbtColors.muted) }
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                ZStack {
                    if let lugar {
                        Circle().fill(EbtColors.cta)
                        Text("\(lugar + 1)").font(.system(size: 15, weight: .bold)).foregroundStyle(.white)
                    } else {
                        Circle().fill(EbtColors.surfaceHigh)
                    }
                }
                .frame(width: 30, height: 30)
            }
            .padding(.vertical, 7)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(lugar == nil && lista.count >= Favoritos.maximo)
        .accessibilityAddTraits(lugar == nil ? [] : [.isSelected])
    }
}
