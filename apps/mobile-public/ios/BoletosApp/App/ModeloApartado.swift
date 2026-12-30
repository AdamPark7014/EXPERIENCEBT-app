import Foundation

/// Boletos apartados de la compra en curso (ronda 9, Ola 2 §2.3). Se apartan al abrir la hoja de datos, con una
/// `sesion` UUID por compra, y se sueltan (`DELETE /inventory/holds/:id?sessionId=`) si el comprador sale sin pagar.
struct Apartado: Equatable {
    struct Linea: Equatable {
        let ofertaId: String
        let apartados: [String]
    }

    let eventId: String
    let host: String
    let sesion: String
    /// `Modelo.claveTotal` de la selección apartada: otra selección pide otro apartado.
    let clave: String
    let lineas: [Linea]
    /// `expiresAt` del apartado (el más próximo si hubo varias ofertas).
    let vence: Date
    /// Butacas que tocaron en zonas numeradas (vacío en acceso general).
    var lugares: [ApartadoApi.Lugar] = []
    /// Butacas que eligió la persona (ids del inventario); vacío si las eligió la API.
    var elegidas: Set<String> = []

    /// «Sección B · Fila 4 · Asientos 11–12»; con varias filas, una por fila separadas por «; ».
    var resumenLugares: String? {
        guard !lugares.isEmpty else { return nil }
        var grupos: [(clave: String, seccion: String?, fila: String?, numeros: [String])] = []
        for l in lugares {
            let clave = "\(l.section ?? "")|\(l.row ?? "")"
            if let i = grupos.firstIndex(where: { $0.clave == clave }) {
                if let n = l.seatNumber { grupos[i].numeros.append(n) }
            } else {
                grupos.append((clave, l.section, l.row, l.seatNumber.map { [$0] } ?? []))
            }
        }
        let partes: [String] = grupos.map { g in
            var p: [String] = []
            if let s = g.seccion, !s.isEmpty { p.append("Sección \(s)") }
            if let f = g.fila, !f.isEmpty { p.append("Fila \(f)") }
            if !g.numeros.isEmpty { p.append((g.numeros.count == 1 ? "Asiento " : "Asientos ") + Self.rango(g.numeros)) }
            return p.joined(separator: " · ")
        }
        return partes.joined(separator: "; ")
    }

    /// «11–12» si son consecutivos; si no, «3, 7».
    static func rango(_ numeros: [String]) -> String {
        let enteros = numeros.compactMap { Int($0) }.sorted()
        if enteros.count == numeros.count, let a = enteros.first, let b = enteros.last, b - a == enteros.count - 1, enteros.count > 1 {
            return "\(a)–\(b)"
        }
        return numeros.joined(separator: ", ")
    }
}

/// Cómo terminó el intento de apartar.
enum ResultadoApartado: Equatable {
    case listo
    /// La API pidió fila (o el pase venció): Comprar forma al comprador.
    case fila
    /// El código de preventa no sirvió (el mensaje va bajo el campo).
    case codigo(String)
    case error(String)
}

extension Modelo {
    static let lugarOcupado = "Uno de tus lugares se acaba de ocupar. Te elegimos otros."

    /// Las butacas elegidas que de verdad cubren la selección.
    func butacasDe(_ seleccion: Seleccion) -> [String: [Butaca]] {
        butacas.filter { !$0.value.isEmpty && seleccion[$0.key] == $0.value.count }
    }

    /// Las butacas de una zona con su disponibilidad del momento. Leer el mapa pasa fuera del hilo principal.
    func cargarButacas(_ ofertaId: String) async throws -> PlanoLugares {
        guard let evento = carga.evento, let mapa = mapaCrudo else { throw ApiError(status: 0, mensaje: "No pudimos cargar los lugares.") }
        let ofertas = evento.ofertas
        #if DEBUG
        if demoCliente {
            return LectorButacas.orientadas(ClienteDemo.butacas(mapa, ofertas: ofertas, ofertaId: ofertaId), mapa: mapa)
        }
        #endif
        let boletos = try await apiDe(hostCompra).disponibilidad(eventId: evento.id)
        return await Task.detached(priority: .userInitiated) {
            LectorButacas.orientadas(LectorButacas.leer(mapa, ofertas: ofertas, ofertaId: ofertaId, boletos: boletos), mapa: mapa)
        }.value
    }

    static let mensajeCodigoInvalido = "El código no es válido para esta preventa."

    /// La caché de totales separa los cálculos con y sin código de promoción.
    var sufijoPromo: String { codigoPromo.isEmpty ? "" : "|" + codigoPromo }

    /// El código de preventa que viaja como `saleCode` al apartar (en mayúsculas, como lo compara la API).
    func codigoParaApartar(_ evento: Evento) -> String? {
        let c = codigoPreventa.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        return c.isEmpty ? nil : c
    }

    /// El apartado actual, si es de este evento y esta selección y aún le quedan más de 5 s.
    func apartadoVigente(evento: Evento, seleccion: Seleccion) -> Apartado? {
        guard let a = apartado, a.eventId == evento.id, a.host == hostCompra,
              a.clave == Self.claveTotal(seleccion),
              a.elegidas == Set(butacasDe(seleccion).values.joined().map(\.id)), a.vence.timeIntervalSinceNow > 5 else { return nil }
        return a
    }

    /// Mensaje legible de un error al apartar; un 403 con código de preventa es el código.
    func mensajeApartado(_ error: Error, evento: Evento) -> String {
        if let e = error as? ApiError {
            if e.status == 403, codigoParaApartar(evento) != nil || evento.pideCodigo { return Self.mensajeCodigoInvalido }
            return e.mensaje
        }
        return "No pudimos apartar tus accesos."
    }

    /// Aparta la selección antes de pedir los datos del comprador. Si ya hay un apartado vigente igual, lo reusa.
    func apartarSeleccion(_ seleccion: Seleccion) async -> ResultadoApartado {
        guard let evento = carga.evento else { return .error("No pudimos cargar el evento.") }
        if apartadoVigente(evento: evento, seleccion: seleccion) != nil {
            apartadoVencido = false
            return .listo
        }
        await soltarApartado()
        let elegidas: [(Oferta, Int)] = evento.ofertas.compactMap { o -> (Oferta, Int)? in
            guard let n = seleccion[o.id], n > 0 else { return nil }
            return (o, n)
        }
        guard !elegidas.isEmpty else { return .error("Elige tus boletos.") }
        errorCodigo = nil
        let host = hostCompra
        let clave = Self.claveTotal(seleccion)
        let sesion = UUID().uuidString

        if demoCliente || totalDemo {
            // Capturas: apartado de muestra de 14:32, sin red.
            let lineas = elegidas.map { Apartado.Linea(ofertaId: $0.0.id, apartados: ["demo-\($0.0.id)"]) }
            apartado = Apartado(eventId: evento.id, host: host, sesion: sesion, clave: clave, lineas: lineas,
                                vence: .now.addingTimeInterval(14 * 60 + 32))
            apartadoVencido = false
            return .listo
        }

        let api = self.apiDe(host)
        let propias = butacasDe(seleccion)
        var lineas: [Apartado.Linea] = []
        var lugares: [ApartadoApi.Lugar] = []
        var vence: Date?
        do {
            for (oferta, n) in elegidas {
                let r: ApartadoApi
                if let suyas = propias[oferta.id] {
                    r = try await api.apartarLugares(eventId: evento.id, butacas: suyas, seccion: oferta.name, sesion: sesion,
                                                     paseFila: paseFila(evento.id), codigo: codigoParaApartar(evento))
                } else if ofertasSentadas.contains(oferta.id) {
                    // Zona de butacas: los mejores lugares juntos.
                    r = try await api.apartarMejores(eventId: evento.id, ofertaId: oferta.id, cantidad: n, sesion: sesion,
                                                     paseFila: paseFila(evento.id), codigo: codigoParaApartar(evento))
                } else {
                    r = try await api.apartar(eventId: evento.id, ofertaId: oferta.id, cantidad: n, sesion: sesion,
                                              paseFila: paseFila(evento.id), codigo: codigoParaApartar(evento))
                }
                lineas.append(Apartado.Linea(ofertaId: oferta.id, apartados: r.ids))
                lugares.append(contentsOf: r.lugares)
                // 15 min (el tope web de la API) si una API vieja no manda `expiresAt`.
                let esta: Date = r.vence ?? Date.now.addingTimeInterval(15 * 60)
                if let actual = vence { vence = min(actual, esta) } else { vence = esta }
            }
        } catch let e as ApiError where ["QUEUE_REQUIRED", "QUEUE_PASS_EXPIRED", "QUEUE_PASS_USED"].contains(e.codigo ?? "") {
            await api.liberar(lineas.flatMap(\.apartados), sesion: sesion)
            if e.codigo == "QUEUE_REQUIRED" {
                fila = .fuera
            } else {
                olvidarTurno(evento.id)
                fila = .vencida
            }
            filaPendiente = true
            return .fila
        } catch {
            await api.liberar(lineas.flatMap(\.apartados), sesion: sesion)
            // Otra persona se quedó con uno de los lugares elegidos: se vuelve a elegir.
            if !propias.isEmpty, (error as? ApiError)?.status == 409 {
                butacas = [:]
                lugaresPerdidos += 1
                return .error(Self.lugarOcupado)
            }
            let mensaje = mensajeApartado(error, evento: evento)
            if mensaje == Self.mensajeCodigoInvalido {
                errorCodigo = mensaje
                return .codigo(mensaje)
            }
            // Se acabaron mientras elegía: la lista enseña lo que de verdad queda.
            if let e = error as? ApiError, e.status == 400 || e.status == 409 { await refrescarOfertas() }
            return .error(mensaje)
        }
        apartado = Apartado(eventId: evento.id, host: host, sesion: sesion, clave: clave, lineas: lineas,
                            vence: vence ?? Date.now.addingTimeInterval(15 * 60), lugares: lugares,
                            elegidas: Set(propias.values.joined().map(\.id)))
        apartadoVencido = false
        return .listo
    }

    /// «Buscar otros»: aparta lugares nuevos mientras los de ahora siguen apartados (así no vuelven a tocar los
    /// mismos) y luego suelta los anteriores. Si no hay otros, se quedan los de ahora. Devuelve un mensaje si falló.
    func buscarOtrosLugares(_ seleccion: Seleccion) async -> String? {
        guard let viejo = apartado else { return nil }
        apartado = nil
        // «Buscar otros» deja de lado los que eligió a mano: la API propone los mejores que queden.
        let propias = butacas
        butacas = [:]
        let r = await apartarSeleccion(seleccion)
        switch r {
        case .listo:
            await apiDe(viejo.host).liberar(viejo.lineas.flatMap(\.apartados), sesion: viejo.sesion)
            return nil
        case .fila:
            await apiDe(viejo.host).liberar(viejo.lineas.flatMap(\.apartados), sesion: viejo.sesion)
            return nil
        case .codigo, .error:
            apartado = viejo
            butacas = propias
            return "No hay otros lugares juntos disponibles. Te quedan los que ya tienes."
        }
    }

    /// Al salir de la compra sin pagar: libera los boletos para que otros los compren.
    func soltarApartado() async {
        guard let a = apartado else { return }
        apartado = nil
        if demoCliente || totalDemo { return }
        await apiDe(a.host).liberar(a.lineas.flatMap(\.apartados), sesion: a.sesion)
    }

    /// El reloj llegó a cero: la API ya los liberó. La hoja de datos enseña «Se liberaron tus boletos».
    func vencerApartado() {
        apartado = nil
        apartadoVencido = true
    }

    /// Otro evento en compra: códigos y apartado de cero.
    func reiniciarCodigos() {
        codigoPreventa = ""
        codigoPromo = ""
        errorCodigo = nil
    }

    /// «Aplicar»: recalcula el total con el código. Solo queda aplicado si descuenta algo.
    func aplicarPromo(_ texto: String, seleccion: Seleccion) async {
        let c = texto.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard !c.isEmpty else { return }
        errorCodigo = nil
        codigoPromo = c
        await calcularTotal(seleccion)
        guard let total = totalExacto(seleccion) else {
            codigoPromo = ""
            errorCodigo = "No pudimos revisar el código. Inténtalo de nuevo."
            return
        }
        if total.descuento <= 0.004 {
            codigoPromo = ""
            errorCodigo = "Este código no aplica a tu compra."
        }
    }

    func quitarPromo() {
        codigoPromo = ""
        errorCodigo = nil
    }
}

extension Carga {
    /// Preventa con código y la tienda puede cobrar: se compra escribiendo el código.
    var ventaConCodigo: Bool {
        if case let .listo(e, pago) = self { return (pago?.ventaEnLinea ?? false) && e.pideCodigo }
        return false
    }
}

// MARK: Mapa de zonas (ronda 9, Ola 2 §2.1)

extension Modelo {
    /// Mapa del evento en compra, solo si vende por zonas y el mapa es usable. Sin red o sin mapa: nil (lista).
    func planoZonas(_ evento: Evento) async -> PlanoZonas? {
        mapaCrudo = nil
        guard evento.porMapa else { return nil }
        #if DEBUG
        if demoCliente {
            guard let url = Bundle.main.url(forResource: "muestra", withExtension: "json"), let datos = try? Data(contentsOf: url) else { return nil }
            mapaCrudo = datos
            return PlanoZonas.leer(datos)
        }
        #endif
        guard let datos = try? await api.mapa(eventId: evento.id) else { return nil }
        mapaCrudo = datos
        return PlanoZonas.leer(datos)
    }

    /// Cupo fresco de las zonas (`remainingQuantity` de las ofertas) sin perder la pasarela ya cargada.
    func refrescarOfertas() async {
        guard !demoCliente, case let .listo(e, pago) = carga else { return }
        guard let nuevo = try? await api.cargarEvento(e.slug), nuevo.id == e.id, carga.evento?.id == e.id else { return }
        carga = .listo(nuevo, pago)
    }
}
