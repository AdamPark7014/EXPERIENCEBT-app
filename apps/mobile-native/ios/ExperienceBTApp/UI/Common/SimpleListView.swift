import SwiftUI

/// Fila generica de lista.
struct SimpleRow: Identifiable, Hashable, Sendable {
    var id: String
    var title: String
    var subtitle: String?
    var trailing: String?
    var meta: String?
    var tone: EbtTone?

    init(
        id: String,
        title: String,
        subtitle: String? = nil,
        trailing: String? = nil,
        meta: String? = nil,
        tone: EbtTone? = nil
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.trailing = trailing
        self.meta = meta
        self.tone = tone
    }
}

/// Lista con los cinco estados resueltos de una vez: cargando, error con
/// reintento, sin permiso, sin conexion y vacio. Cualquier pantalla que solo
/// tenga que enseñar filas la usa y no repite esa logica.
struct SimpleListView: View {

    private let rows: [SimpleRow]
    private let isLoading: Bool
    private let errorMessage: String?
    private let isForbidden: Bool
    private let forbiddenWhat: String
    private let isOffline: Bool
    private let pendingCount: Int
    private let emptyTitle: String
    private let emptyBody: String?
    private let searchPlaceholder: String?
    private let onRetry: () -> Void
    private let onSelect: ((SimpleRow) -> Void)?

    @State private var query = ""

    init(
        rows: [SimpleRow],
        isLoading: Bool = false,
        errorMessage: String? = nil,
        isForbidden: Bool = false,
        forbiddenWhat: String = "esta sección",
        isOffline: Bool = false,
        pendingCount: Int = 0,
        emptyTitle: String = "Sin registros",
        emptyBody: String? = nil,
        searchPlaceholder: String? = nil,
        onRetry: @escaping () -> Void,
        onSelect: ((SimpleRow) -> Void)? = nil
    ) {
        self.rows = rows
        self.isLoading = isLoading
        self.errorMessage = errorMessage
        self.isForbidden = isForbidden
        self.forbiddenWhat = forbiddenWhat
        self.isOffline = isOffline
        self.pendingCount = pendingCount
        self.emptyTitle = emptyTitle
        self.emptyBody = emptyBody
        self.searchPlaceholder = searchPlaceholder
        self.onRetry = onRetry
        self.onSelect = onSelect
    }

    private var filtered: [SimpleRow] {
        let clean = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !clean.isEmpty else { return rows }
        return rows.filter { row in
            [row.title, row.subtitle, row.meta, row.trailing]
                .compactMap { $0 }
                .joined(separator: " ")
                .lowercased()
                .contains(clean)
        }
    }

    var body: some View {
        EbtScreen {
            // El orden importa: sin permiso manda sobre error, y sin conexion
            // sobre vacio. Enseñar "no hay registros" cuando lo que pasa es que
            // no hay red es mentirle al operador.
            if isForbidden {
                EbtForbidden(forbiddenWhat)
            } else if isLoading && rows.isEmpty {
                EbtLoading()
            } else if let errorMessage, rows.isEmpty {
                EbtError(errorMessage, onRetry: onRetry)
            } else if isOffline && rows.isEmpty {
                EbtOffline(pending: pendingCount, onRetry: onRetry)
            } else if rows.isEmpty {
                EbtEmpty(emptyTitle, body: emptyBody, actionLabel: "Reintentar", onAction: onRetry)
            } else {
                list
            }
        }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                if let searchPlaceholder {
                    searchField(placeholder: searchPlaceholder)
                }
                if filtered.isEmpty {
                    EbtEmpty("Sin resultados", body: "Ningún registro coincide con «\(query)».")
                } else {
                    ForEach(filtered) { row in
                        rowView(row)
                        EbtDivider().padding(.leading, EbtDimens.gutter)
                    }
                }
            }
            .padding(.bottom, 24)
        }
        .refreshable { onRetry() }
    }

    private func rowView(_ row: SimpleRow) -> some View {
        // El toque solo existe si hay a donde ir: una fila que se hunde y no
        // lleva a ningún sitio es peor que una fila que no responde.
        let tap: (() -> Void)? = onSelect.map { handler in { handler(row) } }
        return EbtRow(
            title: row.title,
            subtitle: row.subtitle,
            meta: row.meta,
            action: tap,
            showsChevron: tap != nil
        ) {
            if let trailing = row.trailing, !trailing.isEmpty {
                EbtChip(trailing, tone: row.tone ?? .neutral)
            }
        }
    }

    private func searchField(placeholder: String) -> some View {
        HStack(spacing: EbtDimens.gapSmall) {
            Image(systemName: "magnifyingglass")
                .foregroundStyle(EbtColors.faint)
            TextField(placeholder, text: $query)
                .font(.body)
                .foregroundStyle(EbtColors.paper)
                .autocorrectionDisabled()
                .textInputAutocapitalization(.never)
            if !query.isEmpty {
                Button {
                    query = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(EbtColors.faint)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Limpiar búsqueda")
            }
        }
        .padding(.horizontal, 12)
        .frame(minHeight: EbtDimens.touch)
        .background(EbtColors.inkSoft)
        .clipShape(RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous))
        .padding(.horizontal, EbtDimens.gutter)
        .padding(.vertical, EbtDimens.gapSmall)
    }
}
