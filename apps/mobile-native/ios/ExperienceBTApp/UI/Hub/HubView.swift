import SwiftUI

/// Aterrizaje tras el login para quien tiene mas de un sitio a donde ir: el
/// operador de plataforma (consola + cualquier evento) y el organizador con
/// varios eventos. Un cajero o escaner de un solo evento no pasa por aqui:
/// `SurfaceResolver` lo manda directo a su oficio.
struct HubView: View {

    let onOpenPlatform: () -> Void
    let onOpenEvent: (String) -> Void
    let onOpenAccess: (String) -> Void
    let onOpenPos: (String) -> Void
    let onLogout: () -> Void

    @ObservedObject private var auth = AuthRepository.shared
    @ObservedObject private var network = NetworkMonitor.shared

    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var isForbidden = false

    var body: some View {
        EbtModuleScaffold(
            title: auth.bootstrap?.user.displayName ?? "ExperienceBT",
            context: contextLine,
            showBack: false
        ) {
            content
        }
        .actions {
            Button(action: onLogout) {
                Image(systemName: "rectangle.portrait.and.arrow.right")
                    .foregroundStyle(EbtColors.muted)
                    .frame(width: 40, height: 40)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Cerrar sesión")
        }
        .task {
            if auth.bootstrap == nil {
                await reload()
            } else {
                await auth.refreshBootstrapQuietly()
            }
        }
    }

    private var contextLine: String? {
        guard let bootstrap = auth.bootstrap else { return nil }
        if let organization = bootstrap.organization?.name, !organization.isEmpty { return organization }
        return bootstrap.isPlatformOperator ? "Administración de ExperienceBT" : nil
    }

    @ViewBuilder
    private var content: some View {
        if let bootstrap = auth.bootstrap {
            loaded(bootstrap)
        } else if isForbidden {
            EbtForbidden("tu espacio de trabajo")
        } else if isLoading {
            EbtLoading("Preparando tu espacio…")
        } else if !network.isOnline {
            EbtOffline(onRetry: { Task { await reload() } })
        } else if let errorMessage {
            EbtError(errorMessage, onRetry: { Task { await reload() } })
        } else {
            EbtEmpty(
                "Sin datos",
                body: "No se pudo cargar tu perfil.",
                actionLabel: "Reintentar",
                onAction: { Task { await reload() } }
            )
        }
    }

    private func loaded(_ bootstrap: BootstrapResponse) -> some View {
        ScrollView {
            EbtTablero(espacio: EbtDimens.gap, desdeTableta: true) {
                if bootstrap.isPlatformOperator {
                    platformCard
                }
                if SurfaceResolver.isPublic(bootstrap) {
                    EbtEmpty(
                        "Esta app es para el equipo",
                        body: "Con tu cuenta, tus boletos están en la app ExperienceBT. Si trabajas en un evento, pide a tu encargado una cuenta de equipo."
                    )
                    EbtSecondaryButton("Cerrar sesión", action: onLogout)
                        .padding(.horizontal, EbtDimens.gutter)
                } else if bootstrap.events.isEmpty {
                    EbtEmpty(
                        "Sin eventos asignados",
                        body: bootstrap.user.eventScoped
                            ? "Tu cuenta está limitada a eventos concretos y todavía no tienes ninguno. Pídele a quien administra que te asigne uno."
                            : "Tu organización aún no tiene eventos."
                    )
                    EbtSecondaryButton("Cerrar sesión", action: onLogout)
                        .padding(.horizontal, EbtDimens.gutter)
                } else {
                    EbtEyebrow(
                        bootstrap.isPlatformOperator
                            ? "Todos los eventos · \(bootstrap.events.count)"
                            : "Tus eventos · \(bootstrap.events.count)"
                    )
                    .padding(.horizontal, EbtDimens.gutter)

                    ForEach(bootstrap.events) { event in
                        eventCard(event, showOrganization: bootstrap.isPlatformOperator)
                    }
                }
            }
            .padding(.vertical, EbtDimens.gap)
            .padding(.bottom, 24)
        }
        .refreshable { await reload() }
    }

    private var platformCard: some View {
        EbtCard(action: onOpenPlatform) {
            HStack(spacing: EbtDimens.gap) {
                EbtMark(size: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(Surface.platform.title)
                        .font(.headline)
                        .foregroundStyle(EbtColors.paper)
                    Text(Surface.platform.tagline)
                        .font(.caption)
                        .foregroundStyle(EbtColors.muted)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(EbtColors.faint)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
    }

    private func eventCard(_ event: EventCard, showOrganization: Bool) -> some View {
        let canScan = event.can("ticket:scan")
        let canSell = event.can("order:write")
        return EbtCard(padding: 0) {
            EbtRow(
                title: event.title,
                subtitle: [EbtFormat.eventDate(event.startsAt), event.venue?.name].joinedNonEmpty(),
                meta: showOrganization
                    ? event.organization.name
                    : event.station.map { "Estación: \($0)" },
                action: { onOpenEvent(event.id) },
                showsChevron: true
            ) {
                EbtChip(EbtFormat.eventStatusLabel(event.status), tone: EbtFormat.statusTone(event.status))
            }

            if canScan || canSell {
                HStack(spacing: EbtDimens.gapSmall) {
                    if canScan {
                        quickAction("Acceso", icon: "mod-accesos") { onOpenAccess(event.id) }
                    }
                    if canSell {
                        quickAction("Taquilla", icon: "mod-taquilla") { onOpenPos(event.id) }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 12)
            }
        }
        .padding(.horizontal, EbtDimens.gutter)
        .celda()
    }

    private func quickAction(_ label: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                EbtModuleIcon(icon, size: 26)
                Text(label)
            }
            .font(.subheadline.weight(.medium))
            .foregroundStyle(EbtColors.paper)
            .frame(maxWidth: .infinity, minHeight: 40)
            .overlay(
                RoundedRectangle(cornerRadius: EbtDimens.radiusSmall, style: .continuous)
                    .stroke(EbtColors.borderStrong, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }

    @MainActor
    private func reload() async {
        isLoading = true
        errorMessage = nil
        isForbidden = false
        do {
            try await auth.loadBootstrap()
        } catch {
            // Con un bootstrap ya en pantalla, un refresco fallido no borra lo
            // que el operador está mirando: se queda con lo de disco.
            if auth.bootstrap == nil {
                isForbidden = error.isForbidden
                errorMessage = error.toUserMessage()
            }
        }
        isLoading = false
    }
}
