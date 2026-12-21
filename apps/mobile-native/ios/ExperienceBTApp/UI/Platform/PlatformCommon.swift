import SwiftUI

/*
 * Piezas que repiten las siete pantallas de la consola de plataforma. Espejo de
 * `PlatformCommon.kt`. Nada de esto declara color propio.
 */

/// Estado de fallo a pantalla completa: 403, sin red, o el mensaje del servidor.
struct PlatformFailure: View {

    let error: Error
    let what: String
    let onRetry: () -> Void

    var body: some View {
        if error.isForbidden {
            EbtForbidden(what)
        } else if error.isOffline {
            EbtOffline(onRetry: onRetry)
        } else {
            EbtError(error.toUserMessage(), onRetry: onRetry)
        }
    }
}

/// El mismo fallo, pero dentro de una tarjeta: una tarjeta rota no puede tumbar
/// el resto del tablero, así que se explica en su sitio y ofrece reintentar.
struct PlatformCardFailure: View {

    let error: Error
    let what: String
    var onRetry: (() -> Void)?

    var body: some View {
        Text(message)
            .font(.caption)
            .foregroundStyle(EbtColors.muted)
        if let onRetry, !error.isForbidden {
            EbtSecondaryButton("Reintentar", action: onRetry)
                .padding(.top, EbtDimens.gapSmall)
        }
    }

    private var message: String {
        if error.isForbidden { return "Tu cuenta no puede ver \(what)." }
        if error.isOffline { return "Sin conexión. No se pudo traer \(what)." }
        return error.toUserMessage()
    }
}

/// Aviso de tarjeta sin datos, sin salir del tablero.
struct PlatformCardEmpty: View {

    let text: String

    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.caption)
            .foregroundStyle(EbtColors.muted)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Selector de cliente. Todas las cifras de esta consola las calcula la API por
/// cliente; «Todos» solo funciona si el token ya trae organización, y cuando no,
/// la propia tarjeta lo dice y este selector es la salida.
struct PlatformScopeBar: View {

    let orgs: [ScopeOrg]
    let selected: String?
    let onSelect: (String?) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            EbtEyebrow("Cliente")
                .padding(.horizontal, EbtDimens.gutter)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: EbtDimens.gapSmall) {
                    scopeChip("Todos", isSelected: selected == nil) { onSelect(nil) }
                    ForEach(orgs) { org in
                        scopeChip(org.name, isSelected: selected == org.id) { onSelect(org.id) }
                    }
                }
                .padding(.horizontal, EbtDimens.gutter)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func scopeChip(_ text: String, isSelected: Bool, onTap: @escaping () -> Void) -> some View {
        Button(action: onTap) {
            EbtChip(text, tone: isSelected ? .brand : .neutral)
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }
}

/// Fila etiqueta / valor de las pantallas de detalle.
struct PlatformField: View {

    let label: String
    let value: String?

    init(_ label: String, _ value: String?) {
        self.label = label
        self.value = value
    }

    var body: some View {
        HStack(alignment: .top, spacing: EbtDimens.gapSmall) {
            Text(label)
                .font(.caption)
                .foregroundStyle(EbtColors.faint)
                .frame(width: 132, alignment: .leading)
            Text(value?.isEmpty == false ? (value ?? "—") : "—")
                .font(.subheadline)
                .foregroundStyle(EbtColors.paper)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 5)
    }
}

// MARK: - Etiquetas

/// `metrics/executive` responde sus KPI agrupados; el DTO tipado del cliente
/// espera campos planos. Cuando no coincide ningún campo, la pantalla lo dice en
/// vez de pintar una rejilla de guiones.
extension ExecutiveMetrics {
    var hasNumbers: Bool {
        revenue != nil || netRevenue != nil || refunds != nil || avgTicket != nil
            || occupancyRate != nil || ordersCount != nil || ticketsSold != nil || capacity != nil
    }
}

func severityTone(_ severity: String?) -> EbtTone {
    switch (severity ?? "").lowercased() {
    case "critical": return .danger
    case "warning": return .warning
    case "info": return .info
    default: return .neutral
    }
}

func severityLabel(_ severity: String?) -> String {
    switch (severity ?? "").lowercased() {
    case "critical": return "Crítica"
    case "warning": return "Atención"
    case "info": return "Informativa"
    default: return "—"
    }
}

func platformRiskTone(_ risk: String?) -> EbtTone {
    switch (risk ?? "").lowercased() {
    case "critical": return .danger
    case "at_risk": return .warning
    case "watch": return .info
    case "on_track": return .success
    default: return .neutral
    }
}

func platformRiskLabel(_ risk: String?) -> String {
    switch (risk ?? "").lowercased() {
    case "critical": return "Crítico"
    case "at_risk": return "En riesgo"
    case "watch": return "Vigilar"
    case "on_track": return "En ritmo"
    default: return "—"
    }
}

/// Canal de venta tal y como lo guarda la API, en palabras. La consola de
/// plataforma ve más variantes que la de un evento (socios, cortesías), por eso
/// tiene su propia tabla.
func platformChannelLabel(_ channel: String?) -> String {
    let raw = (channel ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard !raw.isEmpty else { return "—" }
    switch raw.uppercased() {
    case "WEB", "ONLINE": return "Web"
    case "TAQUILLA", "BOXOFFICE", "POS": return "Taquilla"
    case "PHONE": return "Teléfono"
    case "PARTNER": return "Socio"
    case "COMP", "CORTESIA": return "Cortesía"
    default: return prettifyKey(raw)
    }
}

/// Las acciones llegan en mayúsculas con guiones bajos; así se leen mejor.
func platformAuditActionLabel(_ action: String) -> String {
    switch action.uppercased() {
    case "ORDER_REFUND_REQUESTED": return "Reembolso solicitado"
    case "ORDER_CANCELLED": return "Orden cancelada"
    case "PLATFORM_CLIENT_UPDATED": return "Cliente actualizado"
    case "PLATFORM_CLIENT_CREATED": return "Cliente creado"
    default: return EbtFormat.auditActionLabel(action)
    }
}

/// La API responde 400 cuando una cuenta que opera varios clientes no nombra
/// ninguno. No es un fallo del usuario: es la señal de que hay que elegir
/// cliente.
func needsClient(_ error: Error) -> Bool {
    (error as? ApiError)?.httpCode == 400
}

/// Los cinco eventos con fecha futura más cercanos.
func upcomingEvents(_ events: [EventCard]) -> [EventCard] {
    let now = Date()
    return events
        .compactMap { event -> (Date, EventCard)? in
            guard let date = EbtFormat.parseDate(event.startsAt) else { return nil }
            return (date, event)
        }
        .filter { $0.0 >= now }
        .sorted { $0.0 < $1.0 }
        .prefix(5)
        .map { $0.1 }
}

func filterEvents(_ events: [EventCard], query: String, status: String?, organizationId: String?) -> [EventCard] {
    let needle = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    return events.filter { event in
        let matchesText = needle.isEmpty
            || event.title.lowercased().contains(needle)
            || event.organization.name.lowercased().contains(needle)
            || (event.venue?.name.lowercased().contains(needle) ?? false)
            || (event.venue?.city?.lowercased().contains(needle) ?? false)
            || event.slug.lowercased().contains(needle)
        let matchesStatus = status == nil || event.status == status
        let matchesOrg = organizationId == nil || event.organization.id == organizationId
        return matchesText && matchesStatus && matchesOrg
    }
}

// MARK: - KPI

func overviewKpis(_ overview: PlatformOverview) -> [Kpi] {
    var items: [Kpi] = [
        Kpi(label: "Órdenes hoy", value: EbtFormat.int(overview.ordersToday)),
        Kpi(label: "Ingresos hoy", value: EbtFormat.money(overview.revenueToday)),
        Kpi(
            label: "Eventos",
            value: EbtFormat.int(overview.totalEvents),
            hint: overview.activeEvents.map { "\($0) programados" }
        ),
        Kpi(label: "Recintos", value: EbtFormat.int(overview.totalVenues)),
        Kpi(label: "Usuarios", value: EbtFormat.int(overview.totalUsers)),
        Kpi(label: "Terminales", value: EbtFormat.int(overview.terminals))
    ]
    if let holds = overview.activeHolds {
        items.append(Kpi(label: "Apartados activos", value: EbtFormat.int(holds)))
    }
    if let flags = overview.fraudFlags {
        items.append(
            Kpi(
                label: "Señales de fraude",
                value: EbtFormat.int(flags),
                hint: flags > 0 ? "Abiertas" : "Sin abiertas",
                tone: flags > 0 ? .danger : .success
            )
        )
    }
    return items
}

func platformExecutiveKpis(_ metrics: ExecutiveMetrics) -> [Kpi] {
    var items: [Kpi] = []
    if let value = metrics.revenue { items.append(Kpi(label: "Ingresos", value: EbtFormat.money(value))) }
    if let value = metrics.netRevenue { items.append(Kpi(label: "Ingresos netos", value: EbtFormat.money(value))) }
    if let value = metrics.ordersCount { items.append(Kpi(label: "Órdenes", value: EbtFormat.int(value))) }
    if let value = metrics.ticketsSold { items.append(Kpi(label: "Boletos vendidos", value: EbtFormat.int(value))) }
    if let value = metrics.avgTicket { items.append(Kpi(label: "Boleto promedio", value: EbtFormat.money(value))) }
    if let value = metrics.capacity { items.append(Kpi(label: "Aforo", value: EbtFormat.int(value))) }
    if let value = metrics.occupancyRate { items.append(Kpi(label: "Ocupación", value: EbtFormat.percent(value))) }
    if let value = metrics.refunds {
        items.append(Kpi(label: "Reembolsos", value: EbtFormat.money(value), tone: .warning))
    }
    return items
}
