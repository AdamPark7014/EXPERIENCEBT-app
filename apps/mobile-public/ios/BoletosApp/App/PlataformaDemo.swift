#if DEBUG
import Foundation

/// Datos de muestra de la app ExperienceBT para las capturas (`-demo`): los cuatro eventos de ejemplo, cada uno de un
/// cliente con su color, y una cuenta por puesto. Personas, precios y lugares son inventados. Igual que `DemoPlataforma.kt`.
enum PlataformaDemo {
    static let hostRock = "demo-rock.experiencebt.com.mx"
    static let slugRock = "noche-de-rock"

    private struct Ficha {
        let host: String, cliente: String, primario: String, acento: String, slug: String, titulo: String
        let foto: String, inicia: String, termina: String?, categoria: String, sede: String, ciudad: String
        let precio: Int, estado: String, texto: String
    }

    private static let fichas: [Ficha] = [
        Ficha(host: hostRock, cliente: "Noche de Rock", primario: "#1B1F3B", acento: "#D9480F", slug: slugRock, titulo: "Noche de Rock",
              foto: "asset:demo_arena", inicia: "2027-02-21T02:00:00Z", termina: nil, categoria: "MUSIC", sede: "Arena Demo", ciudad: "Monterrey",
              precio: 450, estado: "ON_SALE", texto: "Tres bandas en un solo escenario. Evento de muestra: no está a la venta."),
        Ficha(host: Catalogo.hostFeria, cliente: "Feria de Puebla", primario: "#E6007E", acento: "#E6007E", slug: "feria-puebla-2027", titulo: "Feria de Puebla 2027",
              foto: "asset:demo_feria", inicia: "2027-04-22T16:00:00Z", termina: "2027-05-10T04:00:00Z", categoria: "FESTIVAL", sede: "Centro Expositor",
              ciudad: "Puebla", precio: 50, estado: "ANNOUNCED", texto: "Dieciocho días de conciertos, juegos, comida y tradición en Los Fuertes."),
        Ficha(host: "demo-teatro.experiencebt.com.mx", cliente: "Teatro Demo", primario: "#7A1020", acento: "#A61E33", slug: "clasicos-en-el-teatro",
              titulo: "Clásicos en el Teatro", foto: "asset:demo_teatro", inicia: "2027-03-14T01:30:00Z", termina: nil, categoria: "THEATER", sede: "Teatro Demo",
              ciudad: "Ciudad de México", precio: 300, estado: "ON_SALE", texto: "Orquesta y coro en una sola función. Evento de muestra: no está a la venta."),
        Ficha(host: "demo-payasos.experiencebt.com.mx", cliente: "Circo Demo", primario: "#1C3FAA", acento: "#0B7285", slug: "payasos-en-familia",
              titulo: "Payasos en Familia", foto: "asset:foto_palenque", inicia: "2027-03-21T19:00:00Z", termina: nil, categoria: "FAMILY", sede: "Carpa Demo",
              ciudad: "Puebla", precio: 180, estado: "ON_SALE", texto: "Noventa minutos de risa para todas las edades. Evento de muestra: no está a la venta."),
    ]

    private static func base(_ f: Ficha) -> [String: Any] {
        var venta: [String: Any] = ["state": f.estado, "canPurchase": f.estado == "ON_SALE"]
        if f.estado == "ANNOUNCED" { venta["nextChangeAt"] = "2027-01-15T16:00:00Z" }
        var o: [String: Any] = [
            "id": "demo-" + f.slug, "slug": f.slug, "title": f.titulo, "description": f.texto, "image": f.foto, "startsAt": f.inicia,
            "status": "SCHEDULED", "sale": venta, "category": f.categoria, "minPrice": "\(f.precio)",
            "venue": ["name": f.sede, "city": f.ciudad, "address": "Avenida de Muestra 100"],
        ]
        if let t = f.termina { o["endsAt"] = t }
        return o
    }

    private static func leer<T: Decodable>(_ o: Any) -> T? {
        guard let datos = try? JSONSerialization.data(withJSONObject: o) else { return nil }
        return try? JsonApi.decodificador.decode(T.self, from: datos)
    }

    static func eventos() -> [Evento] {
        let filas = fichas.map { f -> [String: Any] in
            var o = base(f)
            let marca: [String: Any] = ["primary": f.primario, "secondary": f.primario, "accent": f.acento]
            o["tenant"] = ["host": f.host, "slug": String(f.host.split(separator: ".")[0]), "name": f.cliente, "brand": marca] as [String: Any]
            return o
        }
        return leer(filas) ?? []
    }

    static func evento(host: String, slug: String, conMapa: Bool = false) -> Evento {
        let f = fichas.first { $0.host == host && $0.slug == slug } ?? fichas[0]
        func oferta(_ id: String, _ nombre: String, _ zona: String, _ precio: Int, _ quedan: Int) -> [String: Any] {
            ["id": id, "name": nombre, "zone": zona, "basePrice": "\(precio)", "remainingQuantity": quedan, "maxPerOrder": 6, "isAvailable": quedan > 0]
        }
        var o = base(f)
        o["organization"] = ["name": f.cliente, "verified": true] as [String: Any]
        o["refundable"] = false
        o["transferAllowed"] = true
        o["storefront"] = ["maxPerOrder": 6]
        o["saleMode"] = conMapa ? "map" : "general"
        o["queueEnabled"] = false
        o["offers"] = f.host == Catalogo.hostFeria
            ? [oferta("o-gen", "Entrada General", "G", 50, 20_000)]
            : [oferta("o-vip", "VIP", "VIP", f.precio * 2, 40), oferta("o-gen", "General", "G", f.precio, 300), oferta("o-pal", "Palco", "P", f.precio * 3, 0)]
        let e: Evento? = leer(o)
        return e!
    }

    static func orden() -> OrdenGuardada {
        let pases = PasesGuardados(
            rotationSeconds: 15, offsetMs: 0, algorithm: "qr-v2", startsAt: "2027-02-21T02:00:00Z", descargadosEn: .now,
            pases: [Pase(ticketId: "demo-tk-rk71ka", eventId: "demo-noche-de-rock", key: QrDinamico.vectorPrueba.key, status: "SOLD",
                         section: "VIP", row: "A", seatNumber: "12"),
                    Pase(ticketId: "demo-tk-rk71kb", eventId: "demo-noche-de-rock", key: QrDinamico.vectorPrueba.key, status: "SOLD",
                         section: "VIP", row: "A", seatNumber: "13")]
        )
        var o = OrdenGuardada(host: hostRock, publicId: "EBT-R0CK01", token: "", titulo: "Noche de Rock", estado: "COMPLETED", codigos: [],
                              guardadaEn: .now, pases: pases)
        o.eventoSlug = slugRock
        o.inicia = JsonApi.fecha("2027-02-21T02:00:00Z")
        o.sede = "Arena Demo"
        o.imagen = "asset:demo_arena"
        o.marca = MarcaGuardada(primario: "#1B1F3B", secundario: "#1B1F3B", acento: "#D9480F")
        return o
    }

    static var detalleRock: DetalleOrden {
        let creada = JsonApi.fecha("2027-01-15T16:03:00Z")
        return DetalleOrden(
            publicId: "EBT-R0CK01", status: "COMPLETED", createdAt: creada, completedAt: creada,
            buyerName: "Ana Prueba", buyerEmail: "ana@ejemplo.com",
            subtotal: Monto(1800), fees: Monto(180), discountAmount: nil, taxAmount: Monto(28.8), totalAmount: Monto(2008.8),
            currency: "MXN", paymentMethod: "CARD", channel: "WEB",
            items: [.init(quantity: 2, unitPrice: Monto(900), unitFees: Monto(90), subtotal: Monto(1800),
                          offer: .init(name: "VIP", zone: nil))],
            event: .init(title: "Noche de Rock", startsAt: JsonApi.fecha("2027-02-21T02:00:00Z"), endsAt: nil,
                         venue: .init(name: "Arena Demo", city: "Monterrey", address: "Avenida de Muestra 100")),
            payment: .init(status: "COMPLETED", method: "CARD", gateway: "CENTUMPAY", processedAt: creada),
            posOps: nil, capabilityToken: nil
        )
    }

    static func sesion(_ p: Puesto) -> Sesion {
        let (correo, nombre): (String, String) = switch p {
        case .comprador: ("ana@ejemplo.com", "Ana Prueba")
        case .artista: ("banda@ejemplo.com", "Banda Prueba")
        case .acceso: ("puerta@ejemplo.com", "Luis Prueba")
        case .taquilla: ("taquilla@ejemplo.com", "Marta Prueba")
        case .recinto: ("recinto@ejemplo.com", "Jorge Prueba")
        case .organizador: ("organiza@ejemplo.com", "Rosa Prueba")
        case .administrador: ("admin@ejemplo.com", "Iván Prueba")
        case .plataforma: ("equipo@ejemplo.com", "Equipo Prueba")
        }
        return Sesion(correo: correo, nombre: nombre, refresh: "demo", verificada: true, conClave: true, rol: p.rawValue)
    }

    /// `mobile/bootstrap` de muestra: la plataforma ve los cuatro eventos; un cliente, el suyo.
    static func trabajo(_ p: Puesto) -> Trabajo {
        let suyos = p == .plataforma ? fichas : fichas.filter { $0.host == hostRock }
        var o: [String: Any] = [:]
        if p != .plataforma {
            o["organization"] = ["name": "Noche de Rock"]
        }
        o["events"] = suyos.map { f -> [String: Any] in
            var e = base(f)
            if p == .acceso { e["station"] = "Puerta 2" }
            if p == .taquilla { e["station"] = "Taquilla norte" }
            e["organization"] = ["name": f.cliente]
            return e
        }
        return Trabajo.leer(o)
    }
}

extension Modelo {
    /// `-pestana buscar|cartera|cuenta`, `-pantalla cuenta-{rol}|trabajo-{rol}|entrar|evento|evento-feria|tu-dia|comprar|comprar-mapa…`,
    /// `-boleto YES`, `-vacio YES`: sin red y sin escribir nada al disco.
    func prepararPlataformaDemo(_ d: UserDefaults) {
        demoCliente = true
        escribirCartera = false
        cuentaDemo = true
        favoritos = []
        cuenta = nil
        cartelera = .lista(PlataformaDemo.eventos(), sinRed: false, actualizada: .now)
        categorias = Self.facetas(cartelera.eventos)
        ordenes = d.bool(forKey: "vacio") ? [] : [PlataformaDemo.orden()]
        switch d.string(forKey: "pestana") {
        case "buscar": pestana = .buscar
        case "cartera": pestana = .cartera
        case "cuenta": pestana = .cuenta
        default: break
        }
        if d.bool(forKey: "boleto"), let id = ordenes.first?.publicId {
            pestana = .cartera
            boletoAbierto = id
        }
        let pantalla = d.string(forKey: "pantalla") ?? ""
        let rock = Ruta.evento(host: PlataformaDemo.hostRock, slug: PlataformaDemo.slugRock)
        func poner(_ host: String, _ slug: String, conMapa: Bool = false) {
            hostCompra = host
            carga = .listo(PlataformaDemo.evento(host: host, slug: slug, conMapa: conMapa), Self.pagoDemo)
        }
        switch pantalla {
        case "entrar", "cuenta-correo", "cuenta-codigo":
            pestana = .cuenta
            cuentaAbierta = true
        case "recuperar":
            pestana = .cartera
            recuperarAbierto = true
        case "detalle-compra":
            pestana = .cartera
            ordenes[0].detalle = PlataformaDemo.detalleRock
            ordenes[0].detalleEn = .now
            detalleAbierto = ordenes[0].publicId
        case "orden-cancelada", "orden-movida":
            pestana = .cartera
            ordenes[0].eventoEstado = pantalla == "orden-cancelada" ? "CANCELLED" : "RESCHEDULED"
            ordenes[0].detalle = PlataformaDemo.detalleRock
            ordenes[0].detalleEn = .now
            boletoAbierto = ordenes[0].publicId
        case "evento":
            poner(PlataformaDemo.hostRock, PlataformaDemo.slugRock)
            rutas = [rock]
        case "evento-feria", "tu-dia", "asistente", "aviso-activo":
            poner(Catalogo.hostFeria, "feria-puebla-2027")
            if pantalla == "aviso-activo" { favoritos = [Favoritos.clave(host: Catalogo.hostFeria, slug: "feria-puebla-2027")] }
            rutas = [.evento(host: Catalogo.hostFeria, slug: "feria-puebla-2027")]
            if pantalla == "tu-dia" || pantalla == "asistente" { rutas.append(.dia) }
            revisarAvisoEvento()
        case "comprar", "comprar-evento", "comprar-mapa", "comprar-zona", "comprar-lugares", "comprar-pagar":
            poner(PlataformaDemo.hostRock, PlataformaDemo.slugRock, conMapa: pantalla != "comprar" && pantalla != "comprar-evento")
            // Sin mapa los boletos se eligen en el evento.
            rutas = pantalla == "comprar" || pantalla == "comprar-evento" ? [rock] : [rock, .comprar]
        case let p where p.hasPrefix("cuenta-"):
            let puesto = Puesto(clave: String(p.dropFirst("cuenta-".count)))
            cuenta = PlataformaDemo.sesion(puesto)
            if puesto.trabaja { trabajo = PlataformaDemo.trabajo(puesto) }
            verComoPublico = true
            pestana = .cuenta
        // Los módulos del puesto, contra la API de prueba (`EBT_API_BASE_URL`).
        case let p where p.hasPrefix("trabajo-"):
            let puesto = Puesto(clave: String(p.dropFirst("trabajo-".count)))
            accesoCuenta = ("prueba-\(puesto.rawValue)", .now.addingTimeInterval(86_400))
            cuenta = PlataformaDemo.sesion(puesto)
        case "inicio-comprador", "guardados":
            cuenta = PlataformaDemo.sesion(.comprador)
            favoritos = Set(cartelera.eventos.dropFirst(2).map { Favoritos.clave(host: hostDe($0), slug: $0.slug) })
            if pantalla == "guardados" { pestana = .guardados }
        case "inicio-equipo":
            verComoPublico = true
            cuenta = PlataformaDemo.sesion(.organizador)
            trabajo = PlataformaDemo.trabajo(.organizador)
        default:
            break
        }
    }
}
#endif
