import SwiftUI

/*
 * Piezas compartidas por los módulos de la consola de evento. Espejo de
 * `EventConsoleUi.kt`. Ninguna pantalla de esta carpeta declara colores ni
 * repite el árbol de estados: todas pasan por `ConsoleStateHost`, así que
 * cargando / vacío / error / 403 / sin conexión se ven igual en los quince
 * módulos.
 */

// MARK: - Estado

/// Estado de una carga. Se separan 403 y «sin red» del resto porque cada uno
/// tiene su pantalla: pedir permiso no es lo mismo que reintentar.
struct LoadState: Equatable, Sendable {
    var loading = true
    var refreshing = false
    var error: String?
    var forbidden = false
    var offline = false

    static let idle = LoadState(loading: false)

    init(loading: Bool = true, refreshing: Bool = false, error: String? = nil, forbidden: Bool = false, offline: Bool = false) {
        self.loading = loading
        self.refreshing = refreshing
        self.error = error
        self.forbidden = forbidden
        self.offline = offline
    }

    /// Traduce un fallo al estado que le toca.
    init(_ error: Error) {
        if error.isForbidden {
            self.init(loading: false, forbidden: true)
        } else if error.isOffline {
            self.init(loading: false, offline: true)
        } else {
            self.init(loading: false, error: error.toUserMessage())
        }
    }
}

/// Decide qué se pinta. `hasContent` manda: con datos en pantalla, un fallo al
/// refrescar no borra lo que el operador ya está leyendo.
struct ConsoleStateHost<Content: View>: View {

    let state: LoadState
    let hasContent: Bool
    let what: String
    let onRetry: () -> Void
    @ViewBuilder let content: () -> Content

    @State private var pending = 0

    var body: some View {
        Group {
            if state.forbidden {
                EbtForbidden(what)
            } else if state.loading && !hasContent {
                EbtLoading()
            } else if state.offline && !hasContent {
                EbtOffline(pending: pending, onRetry: onRetry)
            } else if let error = state.error, !hasContent {
                EbtError(error, onRetry: onRetry)
            } else {
                content()
            }
        }
        .task { pending = OfflineQueue.shared.pendingCount }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }
}

/// Barra fina de red. No pinta nada mientras haya conexión y cola vacía.
struct ConsoleSyncBar: View {

    @ObservedObject private var network = NetworkMonitor.shared
    @State private var pending = 0

    var body: some View {
        Group {
            if !network.isOnline && pending > 0 {
                EbtSyncBar("Sin conexión · \(pending) operaciones en espera", tone: .warning)
            } else if !network.isOnline {
                EbtSyncBar("Sin conexión · verás los últimos datos cargados", tone: .warning)
            } else if pending > 0 {
                EbtSyncBar("\(pending) operaciones pendientes de enviar", tone: .info)
            }
        }
        .task { pending = OfflineQueue.shared.pendingCount }
        .onReceive(NotificationCenter.default.publisher(for: OfflineQueue.changed)) { _ in
            pending = OfflineQueue.shared.pendingCount
        }
    }
}

/// Chrome común de un módulo: título del módulo, contexto = nombre del evento.
struct ConsolePage<Content: View>: View {

    let title: String
    let context: String
    let onBack: () -> Void
    var onHome: (() -> Void)?
    @ViewBuilder let content: () -> Content

    var body: some View {
        EbtModuleScaffold(
            title: title,
            context: context,
            showBack: true,
            onBack: onBack,
            onHome: onHome
        ) {
            content()
        }
        .topExtra {
            ConsoleSyncBar()
        }
    }
}

// MARK: - Datos

struct Kpi: Identifiable, Equatable, Sendable {
    let label: String
    let value: String
    var hint: String?
    var tone: EbtTone = .neutral

    var id: String { label }
}

struct KpiGrid: View {

    let items: [Kpi]

    var body: some View {
        if !items.isEmpty {
            VStack(spacing: EbtDimens.gap) {
                ForEach(Array(rows.enumerated()), id: \.offset) { _, pair in
                    HStack(spacing: EbtDimens.gap) {
                        ForEach(pair) { kpi in
                            EbtKpi(label: kpi.label, value: kpi.value, hint: kpi.hint, tone: kpi.tone)
                        }
                        if pair.count == 1 {
                            Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity)
        }
    }

    private var rows: [[Kpi]] {
        stride(from: 0, to: items.count, by: 2).map { index in
            Array(items[index..<min(index + 2, items.count)])
        }
    }
}

/// Par etiqueta / valor para fichas de solo lectura.
struct DataRow: View {

    let label: String
    let value: String

    init(_ label: String, _ value: String) {
        self.label = label
        self.value = value
    }

    var body: some View {
        HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
            Text(label)
                .font(.caption)
                .foregroundStyle(EbtColors.muted)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(value)
                .font(.subheadline)
                .foregroundStyle(EbtColors.paper)
                .multilineTextAlignment(.trailing)
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 5)
    }
}

/// Aviso informativo. Se usa para decir lo que la API NO hace, sin botones
/// muertos.
struct ConsoleNote: View {

    let text: String
    var tone: EbtTone = .neutral

    init(_ text: String, tone: EbtTone = .neutral) {
        self.text = text
        self.tone = tone
    }

    var body: some View {
        EbtCard(padding: 14) {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "info.circle")
                    .font(.system(size: 16))
                    .foregroundStyle(tone == .neutral ? EbtColors.faint : tone.fg)
                Text(text)
                    .font(.caption)
                    .foregroundStyle(EbtColors.muted)
                Spacer(minLength: 0)
            }
        }
    }
}

/// Nombres de canal de venta tal como los devuelve la API (`SalesChannel`).
func channelLabel(_ raw: String?) -> String {
    let key = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    switch key.uppercased() {
    case "": return "Sin canal"
    case "WEB": return "Web"
    case "TAQUILLA": return "Taquilla"
    case "API": return "API de socios"
    case "ADMIN": return "Administración"
    case "PHONE": return "Teléfono"
    default: return prettifyKey(key)
    }
}

/// «SOLD_OUT» → «Sold out». Para valores que la API añada después y todavía no
/// tengan traducción: legibles, nunca en bruto.
func prettifyKey(_ raw: String) -> String {
    let clean = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !clean.isEmpty else { return "Sin definir" }
    let lower = clean.lowercased().replacingOccurrences(of: "_", with: " ")
    guard let first = lower.first else { return lower }
    return String(first).uppercased() + lower.dropFirst()
}

// MARK: - Formularios

/// Hoja de formulario o confirmación de la consola.
///
/// Se usa una hoja y no una alerta porque casi todas piden escribir —motivo del
/// reembolso, capacidad de una zona— y una alerta de iOS con campos de texto no
/// deja ni poner una pista debajo. Bloquea el botón mientras la mutación viaja
/// para que un doble toque no mande dos peticiones.
struct ConsoleFormSheet<Content: View>: View {

    let title: String
    let confirmLabel: String
    var isConfirmEnabled: Bool = true
    var working: Bool = false
    let onConfirm: () -> Void
    let onDismiss: () -> Void
    @ViewBuilder let content: () -> Content

    var body: some View {
        EbtScreen {
            VStack(spacing: 0) {
                EbtSectionHeader(title)
                    .padding(EbtDimens.gutter)
                EbtDivider()
                ScrollView {
                    VStack(alignment: .leading, spacing: EbtDimens.gapSmall) {
                        content()
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(EbtDimens.gutter)
                }
                EbtDivider()
                HStack(spacing: EbtDimens.gapSmall) {
                    EbtSecondaryButton("Cancelar", isEnabled: !working, action: onDismiss)
                    EbtPrimaryButton(
                        working ? "Enviando…" : confirmLabel,
                        isEnabled: isConfirmEnabled && !working,
                        isLoading: working,
                        action: onConfirm
                    )
                }
                .padding(EbtDimens.gutter)
            }
        }
        .interactiveDismissDisabled(working)
    }
}
