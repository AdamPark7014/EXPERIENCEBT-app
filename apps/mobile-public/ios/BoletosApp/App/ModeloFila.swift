import Foundation

/// Fila virtual del día de la apertura (`.ai/drafts/app-publica-ronda-8.md` §4.2).
///
/// Si el evento tiene la fila encendida, «Pagar» primero forma al comprador (`POST /queue/:eventId/join`), sondea su
/// lugar cada 5 s ±1 s (`GET /queue/:eventId/status`) y, cuando le toca, guarda el pase y abre la hoja de datos.
/// El pase viaja en `x-queue-pass` al apartar. El turno se guarda por evento para sobrevivir a cerrar la app.
extension Modelo {
    /// El pase vigente de la fila para ese evento, si hay.
    func paseFila(_ eventId: String) -> String? { AlmacenFila.leer(eventId)?.paseVigente() }

    /// «Pagar» debe pasar antes por la fila: el evento la tiene encendida y no hay pase vigente.
    var debeFormarse: Bool {
        guard let evento = carga.evento, evento.queueEnabled == true else { return false }
        return paseFila(evento.id) == nil
    }

    func olvidarTurno(_ eventId: String) { AlmacenFila.escribir(nil, eventId) }

    /// Abre la fila: reusa el pase o el lugar guardados; si no hay, se forma.
    func entrarFila() async {
        guard let evento = carga.evento else { return }
        filaVisible = true
        if let guardado = AlmacenFila.leer(evento.id) {
            if guardado.paseVigente() != nil, let vence = guardado.venceEn {
                fila = .turno(vence: vence)
                return
            }
            if let ticket = guardado.ticket, fila != .vencida {
                if case .esperando = fila {} else { fila = .entrando }
                await consultarFila(evento.id, ticket: ticket)
                return
            }
        }
        if fila == .vencida { return }
        await formarse(evento.id)
    }

    /// «Volver a formarme»: turno nuevo.
    func reformarse() async {
        guard let evento = carga.evento else { return }
        olvidarTurno(evento.id)
        await formarse(evento.id)
    }

    private func formarse(_ eventId: String) async {
        fila = .entrando
        do {
            aplicar(try await api.unirseFila(eventId), eventId: eventId)
        } catch let e as ApiError where e.status == 429 {
            filaFrenoHasta = .now.addingTimeInterval(15)
            fila = .error("Hay mucha demanda. Te formamos en unos segundos…", sinRed: false)
        } catch {
            fila = .error((error as? ApiError)?.mensaje ?? "No pudimos formarte en la fila.", sinRed: Self.esSinRed(error))
        }
    }

    /// Una consulta del lugar. Con 429 espera 15 s antes de la siguiente.
    func consultarFila() async {
        guard !filaDemo, let evento = carga.evento else { return }
        guard let ticket = AlmacenFila.leer(evento.id)?.ticket else {
            await formarse(evento.id)
            return
        }
        await consultarFila(evento.id, ticket: ticket)
    }

    private func consultarFila(_ eventId: String, ticket: String) async {
        do {
            aplicar(try await api.estadoFila(eventId, ticket: ticket), eventId: eventId)
        } catch let e as ApiError where e.status == 429 {
            filaFrenoHasta = .now.addingTimeInterval(15)
        } catch let e as ApiError where (400...404).contains(e.status) {
            // La API ya no reconoce ese lugar: quedarse esperando sería para siempre.
            olvidarTurno(eventId)
            fila = .vencida
        } catch {
            // Sin red mientras espera: se conserva el lugar y se sigue intentando.
            if case .esperando = fila { return }
            fila = .error((error as? ApiError)?.mensaje ?? "No pudimos consultar tu lugar.", sinRed: Self.esSinRed(error))
        }
    }

    /// Sondeo mientras la pantalla de la fila está a la vista (la vista lo cancela al cerrarse).
    func sondearFila() async {
        while !Task.isCancelled {
            guard !filaDemo else { return }
            switch fila {
            case .esperando, .error, .entrando: break
            default: return
            }
            var espera = 5.0 + Double.random(in: -1...1)
            if let freno = filaFrenoHasta { espera = max(espera, freno.timeIntervalSinceNow) }
            try? await Task.sleep(for: .seconds(espera))
            if Task.isCancelled { return }
            filaFrenoHasta = nil
            await consultarFila()
        }
    }

    private func aplicar(_ estado: EstadoFila, eventId: String) {
        switch estado.state {
        case "open":
            // Sin fila: directo a la hoja de datos.
            olvidarTurno(eventId)
            fila = .fuera
            filaVisible = false
            pedirDatos = true
        case "waiting":
            AlmacenFila.escribir(TurnoGuardado(ticket: estado.ticket), eventId)
            fila = .esperando(turno: estado.turn ?? 0, delante: max(0, estado.ahead ?? 0), segundos: estado.etaSeconds)
        case "admitted":
            let limite = RelojServidor.enTelefono(estado.passExpiresAt)
            AlmacenFila.escribir(TurnoGuardado(ticket: estado.ticket, pase: estado.pass, venceEn: limite), eventId)
            if let vence = limite {
                fila = .turno(vence: vence)
            } else {
                fila = .vencida
            }
        default:
            // `expired` o un estado que esta versión no conoce.
            olvidarTurno(eventId)
            fila = .vencida
        }
    }

    /// La app se fue atrás con un lugar en la fila: queda un aviso para antes de que toque.
    func filaSegundoPlano() {
        guard !filaDemo, filaVisible, case let .esperando(_, _, segundos) = fila else { return }
        Avisos.programarTurno(segundos: segundos ?? 60)
    }

    func filaPrimerPlano() async {
        Avisos.cancelarTurno()
        await consultarFila()
    }

    /// «Es tu turno»: cierra la fila y abre la hoja de datos en Comprar.
    func irAComprarConTurno() {
        filaVisible = false
        pedirDatos = true
    }

    /// El comprador cierra la fila: conserva su lugar guardado (puede volver a «Pagar»).
    func cerrarFila() {
        filaVisible = false
        if case .turno = fila { return }
        if fila != .vencida { fila = .fuera }
    }
}
