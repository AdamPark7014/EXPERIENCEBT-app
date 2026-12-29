import SwiftUI

private struct EsCelda: LayoutValueKey { static let defaultValue = false }

extension View {
    /// En un `EbtTablero` de dos columnas, esta tarjeta cabe en media pantalla.
    /// Va como último modificador. Lo que no la lleva ocupa todo el renglón.
    func celda() -> some View { layoutValue(key: EsCelda.self, value: true) }
}

/// Tablero de tarjetas: una columna en teléfono, dos en iPad horizontal (o
/// desde iPad vertical con `desdeTableta`).
struct EbtTablero<Content: View>: View {
    @Environment(\.ancho) private var ancho

    private let espacio: CGFloat
    private let separacion: CGFloat
    private let desdeTableta: Bool
    private let content: Content

    /// `separacion`: entre columnas, para tarjetas que no traen su propio margen.
    init(espacio: CGFloat = 0, separacion: CGFloat = 0, desdeTableta: Bool = false, @ViewBuilder content: () -> Content) {
        self.espacio = espacio
        self.separacion = separacion
        self.desdeTableta = desdeTableta
        self.content = content()
    }

    var body: some View {
        if ancho.doble || (desdeTableta && ancho.grande) {
            DosColumnas(espacio: espacio, separacion: separacion) { content }
        } else {
            LazyVStack(alignment: .leading, spacing: espacio) { content }
        }
    }
}

/// Cada celda va a la columna más corta, así no quedan huecos entre una tarjeta
/// alta y una baja. Una celda sola entre dos renglones completos se estira.
private struct DosColumnas: Layout {
    let espacio: CGFloat
    let separacion: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let ancho = proposal.replacingUnspecifiedDimensions().width
        return CGSize(width: ancho, height: acomodar(ancho, subviews).alto)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (vista, marco) in zip(subviews, acomodar(bounds.width, subviews).marcos) {
            vista.place(
                at: CGPoint(x: bounds.minX + marco.minX, y: bounds.minY + marco.minY),
                proposal: ProposedViewSize(width: marco.width, height: nil)
            )
        }
    }

    private func acomodar(_ ancho: CGFloat, _ subviews: Subviews) -> (marcos: [CGRect], alto: CGFloat) {
        let media = max(0, (ancho - separacion) / 2)
        let esCelda = subviews.map { $0[EsCelda.self] }
        var marcos: [CGRect] = []
        var fin: [CGFloat] = [0, 0] // dónde termina cada columna, con su espacio

        for (indice, vista) in subviews.enumerated() {
            let sola = (indice == 0 || !esCelda[indice - 1])
                && (indice == subviews.count - 1 || !esCelda[indice + 1])
            let enColumna = esCelda[indice] && !sola
            let w = enColumna ? media : ancho
            let h = vista.sizeThatFits(ProposedViewSize(width: w, height: nil)).height
            if enColumna {
                let columna = fin[0] <= fin[1] ? 0 : 1
                marcos.append(CGRect(x: CGFloat(columna) * (media + separacion), y: fin[columna], width: w, height: h))
                if h > 0 { fin[columna] += h + espacio }
            } else {
                let y = max(fin[0], fin[1])
                marcos.append(CGRect(x: 0, y: y, width: w, height: h))
                let siguiente = h > 0 ? y + h + espacio : y
                fin = [siguiente, siguiente]
            }
        }
        return (marcos, max(0, max(fin[0], fin[1]) - espacio))
    }
}

/// Rejilla de cifras: tantas por renglón como quepan sin apretar el número.
struct RejillaCifras: Layout {
    var espacio: CGFloat = EbtDimens.gap

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let ancho = proposal.replacingUnspecifiedDimensions().width
        let altos = renglones(ancho, subviews).altos
        return CGSize(width: ancho, height: altos.reduce(0, +) + espacio * CGFloat(max(0, altos.count - 1)))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let (columnas, altos) = renglones(bounds.width, subviews)
        var y = bounds.minY
        for (renglon, alto) in altos.enumerated() {
            // El último renglón llena el ancho.
            let quedan = min(columnas, subviews.count - renglon * columnas)
            let w = (bounds.width - espacio * CGFloat(quedan - 1)) / CGFloat(quedan)
            for columna in 0..<quedan {
                let indice = renglon * columnas + columna
                subviews[indice].place(
                    at: CGPoint(x: bounds.minX + CGFloat(columna) * (w + espacio), y: y),
                    proposal: ProposedViewSize(width: w, height: alto)
                )
            }
            y += alto + espacio
        }
    }

    private func renglones(_ ancho: CGFloat, _ subviews: Subviews) -> (columnas: Int, altos: [CGFloat]) {
        let n = subviews.count
        let columnas: Int
        if ancho < 560 {
            columnas = 2
        } else if n == 3 || n == 5 || n == 6 {
            columnas = 3
        } else {
            columnas = min(4, max(2, n))
        }
        let w = max(0, (ancho - espacio * CGFloat(columnas - 1)) / CGFloat(columnas))
        let altos = stride(from: 0, to: n, by: columnas).map { inicio in
            subviews[inicio..<min(inicio + columnas, n)]
                .map { $0.sizeThatFits(ProposedViewSize(width: w, height: nil)).height }
                .max() ?? 0
        }
        return (columnas, altos)
    }
}

/// Pantalla de trabajo en dos paneles: a la izquierda se elige, a la derecha se
/// confirma. El `pie` nunca se va al bajar: el total y el botón de cobrar. En
/// iPhone y iPad vertical los paneles van uno debajo del otro.
struct EbtPaneles<Izquierda: View, Derecha: View, Pie: View>: View {
    @Environment(\.ancho) private var ancho

    @ViewBuilder let izquierda: Izquierda
    @ViewBuilder let derecha: Derecha
    @ViewBuilder let pie: Pie

    var body: some View {
        if ancho.doble {
            HStack(spacing: 0) {
                panel { izquierda }
                Rectangle().fill(EbtColors.border).frame(width: 1)
                VStack(spacing: 0) {
                    panel { derecha }
                    barraPie
                }
                .frame(width: 392)
                .background(EbtColors.inkSoft)
            }
        } else {
            VStack(spacing: 0) {
                ScrollView {
                    VStack(alignment: .leading, spacing: EbtDimens.gap) {
                        izquierda
                        derecha
                    }
                    .padding(EbtDimens.gutter)
                    .columna()
                }
                .scrollDismissesKeyboard(.interactively)
                barraPie
            }
        }
    }

    @ViewBuilder
    private var barraPie: some View {
        if Pie.self != EmptyView.self {
            EbtDivider()
            VStack(spacing: EbtDimens.gapSmall) { pie }
                .padding(.horizontal, EbtDimens.gutter)
                .padding(.vertical, EbtDimens.gap)
                .columna()
                .background(EbtColors.inkSoft)
        }
    }

    private func panel<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: EbtDimens.gap) { content() }
                .padding(EbtDimens.gutter)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}

extension EbtPaneles where Pie == EmptyView {
    init(@ViewBuilder izquierda: () -> Izquierda, @ViewBuilder derecha: () -> Derecha) {
        self.init(izquierda: izquierda, derecha: derecha, pie: { EmptyView() })
    }
}
