import Foundation
import SwiftUI

/// La app ExperienceBT: un casco con la marca de ExperienceBT y, dentro de cada evento, la de su cliente.
extension Modelo {
    /// Valor de `filtroBuscar` que no es una categoría.
    static let guardados = "guardados"

    static var configPlataforma: ConfigCliente {
        let tenant = try? JsonApi.decodificador.decode(TenantActual.self, from: Data(#"{"name":"ExperienceBT"}"#.utf8))
        return ConfigCliente(host: Build.hostFijo, tenant: tenant)
    }

    /// Host de la cartelera y de la cuenta: el general o el del cliente de la app.
    var hostCasa: String { plataforma ? Build.hostFijo : cliente.host }

    /// Sitio con la ayuda, la privacidad y los términos.
    var webCasa: URL { plataforma ? URL(string: "https://experiencebt.com.mx")! : cliente.web }

    func esPlataforma(_ c: ConfigCliente) -> Bool { plataforma && c.host.caseInsensitiveCompare(Build.hostFijo) == .orderedSame }

    /// Host del cliente de una fila de la cartelera.
    func hostDe(_ e: Evento) -> String { e.tenant?.host ?? cliente.host }

    // MARK: Clientes

    /// Marca y ficha de un cliente con lo que ya hay en el teléfono; no espera a la red.
    func clienteDe(_ host: String) -> ConfigCliente {
        let h = host.lowercased()
        if h == cliente.host.lowercased() { return cliente }
        if let c = clientes[h] { return c }
        var c = RepositorioCliente.local(h)
        if c.tenant == nil, let fila = (cartelera.eventos + semana).first(where: { $0.tenant?.host.lowercased() == h })?.tenant {
            c.tenant = fila.comoTenant
        }
        if c.tenant != nil { clientes[h] = c }
        return c
    }

    /// Baja la ficha del cliente si no se tiene o ya es vieja.
    func bajarCliente(_ host: String, primerPlano: Bool = false) async {
        guard plataforma, !demoCliente else { return }
        let base = clienteDe(host)
        guard !esPlataforma(base), RepositorioCliente.vencida(base, primerPlano: primerPlano),
              let nueva = try? await RepositorioCliente.refrescar(base) else { return }
        clientes[host.lowercased()] = nueva
        if cliente.host.caseInsensitiveCompare(host) == .orderedSame { cliente = nueva }
    }

    /// Las fichas de los clientes a los que ya se les compró: sus boletos se pintan con su marca.
    func bajarClientesDeOrdenes() async {
        guard plataforma else { return }
        for h in Set(ordenes.map { $0.host.lowercased() }) { await bajarCliente(h) }
    }

    /// Al abrir un evento, `cliente` pasa a ser el suyo. Al cerrarlo se queda: nada del casco lo usa, y así la pantalla que
    /// se va no cambia de color a medio camino.
    func alinearCliente() {
        let host = rutas.lazy.compactMap { r -> String? in
            if case let .evento(h, _) = r { return h }
            return nil
        }.first
        guard let host, host.caseInsensitiveCompare(cliente.host) != .orderedSame else { return }
        let nuevo = clienteDe(host)
        if !esPlataforma(cliente) { clientes[cliente.host.lowercased()] = cliente }
        cliente = nuevo
        Task { await bajarCliente(host) }
    }

    func esElPrincipal(_ slug: String?, host: String) -> Bool {
        slug != nil && slug == cliente.slugPrincipal && host.caseInsensitiveCompare(cliente.host) == .orderedSame
    }

    // MARK: Cartelera

    var carteleraVencida: Bool {
        guard case let .lista(_, sinRed, actualizada) = cartelera, !sinRed, let actualizada else { return true }
        return Date.now.timeIntervalSince(actualizada) > RepositorioCliente.vigenciaPrimerPlano
    }

    /// Categorías que de verdad tienen eventos, la más llena primero.
    static func facetas(_ eventos: [Evento]) -> [Facetas.Categoria] {
        var cuenta: [String: Int] = [:]
        for e in eventos { if let c = e.category?.uppercased(), !c.isEmpty { cuenta[c, default: 0] += 1 } }
        return cuenta.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }
            .map { Facetas.Categoria(key: $0.key, count: $0.value) }
    }

    func buscar(_ filtro: String?) {
        guard filtro != Self.guardados else { pestana = .guardados; return }
        filtroBuscar = filtro
        pestana = .buscar
    }

    /// «Comprar de nuevo» desde un boleto que no se pagó: el evento de esa compra.
    func comprarDeNuevo(_ orden: OrdenGuardada) {
        if modoInicio == .evento {
            pestana = .comprar
        } else if let slug = orden.eventoSlug ?? clienteDe(orden.host).slugPrincipal {
            abrirEvento(host: orden.host, slug: slug)
        } else {
            boletoAbierto = nil
            pestana = .inicio
        }
    }

    // MARK: Aviso de la apertura de un evento

    /// En la app ExperienceBT avisar es guardar el evento: así hay un aviso por evento, no uno solo para toda la app.
    func activarAvisoEvento() async -> Bool {
        guard let e = carga.evento else { return false }
        if !demoCliente { guard await AvisosEvento.pedirPermiso() else { return false } }
        let host = hostCompra
        if esFavorito(host: host, slug: e.slug) {
            await Favoritos.programarAviso(e, clave: Favoritos.clave(host: host, slug: e.slug))
        } else {
            alternarFavorito(e, host: host)
        }
        return true
    }

    func revisarAvisoEvento() {
        avisoActivo = carga.evento.map { esFavorito(host: hostCompra, slug: $0.slug) } ?? false
    }
}
