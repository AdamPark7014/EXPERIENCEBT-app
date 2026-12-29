import Foundation

/// Pasar boletos a otra persona y recibir los que mandan a esta cuenta.
extension Modelo {
    private var apiTransferir: Api { apiDe(hostCasa) }

    /// Los boletos que otras personas pasaron a esta cuenta, con su QR para abrir sin señal. Los que esta cuenta ya no
    /// tiene (los volvió a transferir o se reembolsaron) salen de la cartera; los de otra cuenta no se tocan.
    func sincronizarRecibidos(_ acceso: String) async {
        guard let r = try? await apiTransferir.pasesRecibidos(acceso: acceso) else { return }
        let vigentes = Transferencias.recibidos(r, permitido: { Build.permitido($0) })
        for n in vigentes {
            if ordenes.contains(where: { $0.publicId == n.publicId }) {
                actualizar(n.publicId) {
                    $0.pases = n.pases
                    $0.titulo = n.titulo
                    $0.inicia = n.inicia ?? $0.inicia
                    $0.termina = n.termina ?? $0.termina
                    $0.eventoEstado = n.eventoEstado ?? $0.eventoEstado
                }
            } else {
                guardar(n)
            }
        }
        let ids = Set(vigentes.map(\.publicId))
        let deEstaCuenta = BovedaSesion.ligadas
        for o in ordenes.filter({ $0.recibida && deEstaCuenta.contains($0.publicId) && !ids.contains($0.publicId) }) { quitar(o.publicId) }
        BovedaSesion.ligadas = deEstaCuenta.union(ids)
    }

    func cargarBuzon() async {
        guard cuenta != nil else { buzon = BuzonTransferencias(); return }
        guard !demoCliente, !cuentaDemo, let a = await accesoVigente(), let r = try? await apiTransferir.transferencias(acceso: a) else { return }
        buzon = Transferencias.leer(r)
    }

    /// Envía el boleto; `nil` si salió bien o lo que hay que decirle a la persona.
    func transferir(_ ticketId: String, correo: String, mensaje: String) async -> String? {
        await operar([
            400: "Este boleto no se puede transferir: el evento no lo permite o ya se usó.",
            403: "Este boleto no está a nombre de tu cuenta. Confirma tu correo en «Tu cuenta» e inténtalo de nuevo.",
            409: "Este boleto ya tiene un envío pendiente. Cancélalo para mandarlo a otra persona.",
        ]) { api, a in
            // La compra de este teléfono pasa primero a la cuenta: solo su dueño puede transferirla.
            await self.ligarCompras()
            try await api.transferir(acceso: a, ticketId: ticketId, correo: correo, mensaje: String(mensaje.prefix(280)))
        }
    }

    func aceptarTransferencia(_ codigo: String) async -> String? {
        await operar([
            400: "Ese envío venció. Pide que te lo manden otra vez.",
            403: "Ese boleto se envió a otro correo. Entra con la cuenta de ese correo.",
            404: "No encontramos ese código. Revísalo e inténtalo de nuevo.",
            409: "Ese boleto ya se aceptó o el envío se canceló.",
        ]) { api, a in
            try await api.aceptarTransferencia(acceso: a, codigo: codigo)
            await self.sincronizarRecibidos(a)
        }
    }

    func cancelarTransferencia(_ id: String) async -> String? {
        await operar([409: "Ya lo aceptaron: el boleto es de la otra persona."]) { api, a in
            try await api.cancelarTransferencia(acceso: a, id: id)
        }
    }

    private func operar(_ mensajes: [Int: String], _ accion: (Api, String) async throws -> Void) async -> String? {
        guard let a = await accesoVigente() else {
            return cuenta == nil ? "Entra otra vez a tu cuenta." : "Revisa tu señal e inténtalo de nuevo."
        }
        var error: String?
        do {
            try await accion(apiTransferir, a)
        } catch let e as ApiError {
            error = mensajes[e.status] ?? (e.sinRed ? "Revisa tu señal e inténtalo de nuevo." : "No pudimos completar la operación. Inténtalo en un momento.")
        } catch {
            return "No pudimos completar la operación. Inténtalo en un momento."
        }
        await cargarBuzon()
        return error
    }
}
