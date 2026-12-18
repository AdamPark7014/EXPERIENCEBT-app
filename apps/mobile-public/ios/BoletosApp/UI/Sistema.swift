import EventKit
import EventKitUI
import SafariServices
import SwiftUI

/// Cobro de la pasarela (CentumPay u otra) en Safari (SFSafariViewController), nunca en un WebView.
struct SafariVista: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController {
        let c = SFSafariViewController(url: url)
        c.preferredControlTintColor = UIColor(red: 0.04, green: 0.05, blue: 0.06, alpha: 1)
        c.dismissButtonStyle = .close
        return c
    }
    func updateUIViewController(_ c: SFSafariViewController, context: Context) {}
}

/// Hoja del sistema para agregar el evento al calendario. Desde iOS 17 no pide permiso:
/// el editor corre fuera del proceso de la app.
struct AgendarEvento: UIViewControllerRepresentable {
    let titulo: String
    let inicio: Date
    let enlace: URL
    @Environment(\.dismiss) private var cerrar

    func makeCoordinator() -> Coordinador { Coordinador(cerrar: { cerrar() }) }

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let almacen = EKEventStore()
        let evento = EKEvent(eventStore: almacen)
        evento.title = titulo
        evento.startDate = inicio
        evento.endDate = inicio.addingTimeInterval(30 * 60)
        evento.url = enlace
        evento.notes = "Compra tus boletos en la app de ExperienceBT."
        evento.addAlarm(EKAlarm(relativeOffset: -15 * 60))
        let c = EKEventEditViewController()
        c.eventStore = almacen
        c.event = evento
        c.editViewDelegate = context.coordinator
        return c
    }

    func updateUIViewController(_ c: EKEventEditViewController, context: Context) {}

    final class Coordinador: NSObject, EKEventEditViewDelegate {
        let cerrar: () -> Void
        init(cerrar: @escaping () -> Void) { self.cerrar = cerrar }
        func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) { cerrar() }
    }
}
