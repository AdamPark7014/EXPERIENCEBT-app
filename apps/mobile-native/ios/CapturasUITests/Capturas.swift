import XCTest

/// Recorre la app del equipo como cualquiera, contra `capturas/api-falsa.mjs`, y
/// guarda una captura por pantalla en `CAPTURAS_DIR`. No comprueba diseño: lo
/// que no encuentra lo apunta en `pendientes.txt` y sigue.
final class Capturas: XCTestCase {

    private let app = XCUIApplication()
    private var prefijo = ""
    private var pendientes: [String] = []
    private var carpeta: URL {
        URL(fileURLWithPath: ProcessInfo.processInfo.environment["CAPTURAS_DIR"] ?? NSTemporaryDirectory())
    }
    private var esTableta: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    private var faltas = 0

    override func tearDown() {
        let texto = pendientes.isEmpty ? "ninguno" : pendientes.joined(separator: "\n")
        try? texto.write(to: carpeta.appendingPathComponent("pendientes.txt"), atomically: true, encoding: .utf8)
        super.tearDown()
    }

    func testRecorrido() {
        continueAfterFailure = true
        if esTableta { XCUIDevice.shared.orientation = .landscapeLeft }
        prefijo = esTableta ? "h-" : ""
        XCUIDevice.shared.appearance = .light
        app.launchEnvironment["EBT_API_BASE_URL"] = "http://127.0.0.1:4000/api/v1/"
        app.launchEnvironment["EBT_CAPTURAS"] = "1"
        app.launch()
        entrar()

        plataforma()
        // Si algo de la plataforma quedó abierto, lo demás no se pierde.
        if !app.buttons["Taquilla"].firstMatch.waitForExistence(timeout: 5) { tema("claro") }
        evento()
        puerta()
        taquilla()

        // Lo mismo en tema oscuro: la app sigue al del dispositivo.
        tema("oscuro")
        prefijo += "oscuro-"
        foto("mis-eventos")
        if tocar("Taquilla") { foto("taquilla-venta"); tocar("Volver") }
        tocar("Feria de Puebla")
        if !esTableta { foto("evento-resumen"); tocar("Volver"); puertaOscura() }
        for (modulo, nombre) in [("Resumen", "resumen"), ("Ventas", "ordenes"), ("Reportes", "reportes"), ("Equipo", "equipo")] where esTableta && tocar(modulo) {
            // La primera página web del simulador tarda en arrancar.
            if nombre == "pagina" { _ = app.webViews.staticTexts.firstMatch.waitForExistence(timeout: 30) }
            foto("evento-\(nombre)")
        }

        guard esTableta else { return chicaYGrande() }
        // La misma tableta, de pie.
        prefijo = "v-"
        tema("claro")
        XCUIDevice.shared.orientation = .portrait
        foto("mis-eventos")
        tocar("Feria de Puebla"); foto("evento-resumen")
        tocar("Equipo"); foto("evento-equipo")
        tocar("Ventas"); foto("evento-ordenes")
        tocar("Salir del evento")
        tocar("Taquilla"); foto("taquilla-venta")
    }

    // MARK: Tramos

    private func entrar(conFoto: Bool = true) {
        let correo = app.textFields.firstMatch
        XCTAssertTrue(correo.waitForExistence(timeout: 40), "no salió la pantalla de acceso")
        if conFoto { foto("acceso") }
        escribir("equipo@ejemplo.test", en: correo)
        escribir("prueba-ci\n", en: app.secureTextFields.firstMatch)
        // iOS ofrece guardar la contraseña encima de la app.
        for texto in ["Not Now", "Ahora no"] {
            let boton = app.buttons[texto]
            if boton.waitForExistence(timeout: 3) { boton.tap(); break }
        }
        XCTAssertTrue(app.buttons["Clientes"].waitForExistence(timeout: 40), "no entró a la consola")
    }

    /// En un simulador lento el primer toque no siempre enfoca el campo, y escribir sin foco tira todo el recorrido.
    private func escribir(_ texto: String, en campo: XCUIElement) {
        for _ in 0..<4 {
            campo.tap()
            Thread.sleep(forTimeInterval: 1)
            if campo.value(forKey: "hasKeyboardFocus") as? Bool == true { break }
        }
        campo.typeText(texto)
    }

    private func plataforma() {
        foto("plataforma-inicio")
        app.swipeUp(); foto("plataforma-inicio-abajo", espera: 1)
        irA("Eventos") { foto("plataforma-eventos") }
        irA("Clientes") {
            foto("plataforma-clientes")
            if tocar("Feria de Puebla") { foto("plataforma-cliente"); tocar("Volver") }
            altas()
        }
        if !esTableta {
            tocar("Módulos"); foto("plataforma-modulos")
            if tocar("Editar") { foto("plataforma-favoritos"); tocar("Cerrar") }
            let buscador = app.textFields.firstMatch
            if buscador.waitForExistence(timeout: 5) {
                escribir("noche", en: buscador)
                foto("plataforma-buscar", espera: 1)
                tocar("Limpiar búsqueda")
            }
            app.swipeUp(); foto("plataforma-modulos-abajo", espera: 1); app.swipeDown()
        }
        irA("Ventas") {
            foto("plataforma-ordenes")
            if tocar("Lucía") {
                foto("plataforma-orden")
                for (boton, forma) in [("Reenviar boletos", "reenviar"), ("Corregir correo", "correo")] where tocar(boton) {
                    foto("plataforma-orden-\(forma)"); tocar("Cerrar")
                }
                if tocar("Solicitar reembolso") { foto("plataforma-reembolso"); tocar("Cerrar") }
                tocar("Volver")
            }
            let buscador = app.textFields.firstMatch
            if buscador.waitForExistence(timeout: 5) {
                escribir("zavala", en: buscador)
                foto("plataforma-ordenes-buscar", espera: 2)
                tocar("Limpiar búsqueda")
            }
        }
        irA("Contabilidad") {
            foto("plataforma-cuentas")
            if tocar("Producciones Ágora") {
                foto("plataforma-cuentas-cliente")
                if tocar("Noche de Rock en la Explanada") { foto("plataforma-cuentas-evento"); tocar(esTableta ? "Producciones Ágora" : "Volver") }
                tocar(esTableta ? "Todos los clientes" : "Volver")
            }
        }
        for (modulo, nombre) in [("Liquidaciones", "liquidaciones"), ("Reportes", "reportes"), ("Auditoría", "auditoria"), ("Equipo", "operadores")] {
            irA(modulo) { foto("plataforma-\(nombre)") }
        }
        irA("Recintos") {
            foto("plataforma-recintos")
            // El simulador dibuja el 3D sin tarjeta de video y mientras tanto no contesta: se le da tiempo sin preguntarle.
            if tocar("Arena de muestra") {
                foto("plataforma-recinto-3d", espera: 45)
                tocar("Volver")
            }
        }
        if esTableta {
            tocar("Tu cuenta"); foto("plataforma-cuenta")
            if tocar("Cambiar contraseña") { foto("plataforma-contrasena"); tocar("Cerrar") }
            tocar("Mis eventos")
        } else {
            tocar("Inicio")
            tocar("Tu cuenta"); foto("plataforma-cuenta")
            if tocar("Cambiar contraseña") { foto("plataforma-contrasena"); tocar("Cerrar") }
            tocar("Volver")
            tocar("Mis eventos")
        }
        foto("mis-eventos")
    }

    /// Nuevo cliente con el cartel de muestra (lo pone `simctl addmedia`) y, con el mismo arte, su evento.
    private func altas() {
        guard tocar("Nuevo cliente") else { return }
        foto("plataforma-cliente-nuevo")
        if tocar("Fotos") {
            let fotos = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo' OR label BEGINSWITH 'Foto'"))
            _ = fotos.firstMatch.waitForExistence(timeout: 60)
            foto("selector-de-fotos", espera: 2)
            // El selector corre en otro proceso y dice que nada se puede tocar: se toca por posición. La primera es el cartel.
            func tocarEnCentro(_ e: XCUIElement) { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
            if let imagen = fotos.allElementsBoundByIndex.first(where: { $0.frame.width > 60 }) {
                tocarEnCentro(imagen)
                Thread.sleep(forTimeInterval: 1.5)
                foto("selector-elegida", espera: 0.5)
            } else {
                pendientes.append("no salió el selector de fotos")
            }
            let listo = app.buttons.matching(NSPredicate(format: "label IN {'Add', 'Done', 'Añadir', 'Agregar', 'checkmark'}")).firstMatch
            if listo.waitForExistence(timeout: 4) {
                tocarEnCentro(listo)
            } else {
                pendientes.append("botones del selector: \(app.buttons.allElementsBoundByIndex.suffix(14).map(\.label))")
            }
            // Si se quedó abierto, se cierra para que el recorrido siga.
            Thread.sleep(forTimeInterval: 2)
            if fotos.firstMatch.exists, app.buttons["Cancel"].exists { tocarEnCentro(app.buttons["Cancel"].firstMatch) }
            // A veces el selector tarda tanto que ni aparece en la lista: se cierra por la posición de su «X».
            for _ in 0..<3 where !app.buttons["Volver"].firstMatch.isHittable {
                app.coordinate(withNormalizedOffset: CGVector(dx: 0.09, dy: 0.18)).tap()
                Thread.sleep(forTimeInterval: 2)
            }
        }
        if !app.buttons["Deshacer"].waitForExistence(timeout: 20) { pendientes.append("la IA no llenó el formulario") }
        foto("plataforma-cliente-nuevo-ia")
        app.swipeUp(); foto("plataforma-cliente-nuevo-ia-abajo", espera: 1)
        if tocar("Dar de alta") {
            foto("plataforma-cliente-nuevo-listo")
            if tocar("Dar de alta su evento") {
                foto("plataforma-evento-nuevo-ia", espera: 4)
                for n in 2...4 { app.swipeUp(); foto("plataforma-evento-nuevo-ia-\(n)", espera: 1) }
            }
        }
        tocar("Volver")
    }

    /// Abre un módulo: de la barra o del menú lateral si está a la vista; si no, desde «Módulos», y al terminar vuelve ahí.
    private func irA(_ modulo: String, _ hacer: () -> Void) {
        let directo = app.buttons[modulo].firstMatch
        if esTableta || (directo.waitForExistence(timeout: 2) && directo.isHittable) {
            if tocar(modulo) { hacer() }
            if esTableta { return }
        } else {
            tocar("Módulos")
            if tocar(modulo) { hacer(); tocar("Volver") }
        }
        // Lo abierto desde la rejilla de «Módulos» tapa la barra, y un toque a media
        // transición se pierde: se vuelve hasta ver la barra otra vez.
        // Una pantalla que cubre todo deja la barra «existiendo» debajo: cuenta que se pueda tocar.
        for _ in 0..<3 {
            Thread.sleep(forTimeInterval: 1)
            if app.buttons["Módulos"].firstMatch.isHittable { break }
            tocar("Volver")
        }
    }

    private func evento() {
        guard tocar("Feria de Puebla") else { return }
        // En iPhone el resumen y el menú son la misma pantalla.
        if !esTableta { foto("evento-resumen"); app.swipeUp(); foto("evento-menu", espera: 1); app.swipeDown() }
        let modulos = (esTableta ? [("Resumen", "resumen")] : []) + [
            ("Fechas y funciones", "fechas"), ("Ventas", "ordenes"), ("Mensajes", "mensajes"), ("Canales", "canales"),
            ("Taquillas", "taquillas"), ("Reportes", "reportes"), ("Cortesías", "cortesias"), ("Lista de espera", "espera"),
            ("Zonas", "zonas"), ("Equipo", "equipo"), ("Auditoría", "auditoria"), ("Página pública", "pagina"),
            ("Configuración", "configuracion")
        ]
        for (modulo, nombre) in modulos {
            // Lo que queda detrás de la barra flotante «se puede tocar», pero el toque lo recibe la barra: se sube antes.
            if !esTableta, !["ordenes", "mensajes"].contains(nombre) { app.swipeUp(); Thread.sleep(forTimeInterval: 1) }
            guard tocar(modulo) else { continue }
            // La primera página web del simulador tarda en arrancar.
            if nombre == "pagina" { _ = app.webViews.staticTexts.firstMatch.waitForExistence(timeout: 30) }
            foto("evento-\(nombre)")
            // Lo que se cambia de la venta sin salir de la app.
            let formas = ["fechas": [("Cambiar", "fechas-venta"), ("Cancelar evento", "cancelar")], "canales": [("Repartir boletos", "reparto")],
                          "reportes": [("Crear enlace", "enlace")],
                          "configuracion": [("Entrada general", "precio"), ("Cambiar", "reglas"), ("Encender", "fila")]]
            for (boton, forma) in formas[nombre] ?? [] where tocar(boton) { foto("evento-\(forma)"); tocar("Cerrar") }
            if nombre == "mensajes", tocar("Taquilla 1") { foto("evento-conversacion"); tocar("Volver") }
            if nombre == "espera", tocar("Avisar que hay lugares") { foto("evento-espera-aviso"); tocar("Cerrar") }
            if nombre == "ordenes", tocar("Lucía") { foto("evento-orden"); tocar("Volver") }
            // Ventas y Mensajes son pestañas del evento; lo demás se abre encima.
            if !esTableta { tocar(["ordenes", "mensajes"].contains(nombre) ? "Evento" : "Volver") }
        }
        tocar(esTableta ? "Salir del evento" : "Volver")
    }

    private func puerta() {
        guard tocar("Acceso") else { return }
        let permitir = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons
        for texto in ["Allow", "OK", "Permitir"] where permitir[texto].waitForExistence(timeout: 2) {
            permitir[texto].tap()
            break
        }
        // La primera vez pregunta qué puerta es.
        foto("accesos-puerta")
        elegirPuerta()
        foto("accesos-escanear")
        teclear("BOL-410", foto: "accesos-adelante")
        teclear("BOL-USADO", foto: "accesos-rechazo", veredicto: "Ya está dentro")
        if !esTableta, tocar("Puerta: ") {
            tocar("Salida"); foto("accesos-puerta-salida", espera: 1)
            tocar("Listo"); foto("accesos-escanear-salida")
            if tocar("Puerta: ") { tocar("Entrada"); tocar("Listo") }
        }
        // En iPhone el escáner tapa la barra: se sale de él por las lecturas.
        if !esTableta { tocar("Lecturas del turno") }
        for (boton, nombre) in [("Actividad", "actividad"), ("Aforo", "aforo"), ("Ajustes", "ajustes")] where tocar(boton) {
            foto("accesos-\(nombre)")
        }
        if !esTableta, tocar("Inicio") {
            foto("accesos-inicio")
            tocar("Volver")
            return
        }
        if esTableta { tocar("Escanear") }
        tocar("Volver")
    }

    /// La hoja de zonas solo sale mientras no se haya elegido una.
    private func elegirPuerta() {
        let zona = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Puerta norte'")).firstMatch
        if zona.waitForExistence(timeout: 5) { zona.tap() }
    }

    /// Teclea un código y toma la foto del veredicto.
    private func teclear(_ codigo: String, foto nombre: String, veredicto: String = "Adelante") {
        guard tocar("Teclear código") else { return }
        let campo = app.textFields.firstMatch
        guard campo.waitForExistence(timeout: 5) else { pendientes.append("no salió el campo del código"); return }
        foto("accesos-teclear", espera: 1)
        campo.typeText("\(codigo)\n")
        let listo = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", veredicto)).firstMatch
        if !listo.waitForExistence(timeout: 8) { pendientes.append("\(prefijo)no salió el veredicto") }
        foto(nombre, espera: 0.7)
        _ = listo.waitForNonExistence(timeout: 10)
    }

    private func puertaOscura() {
        guard tocar("Acceso") else { return }
        elegirPuerta()
        foto("accesos-escanear")
        tocar("Volver")
    }

    /// Las pantallas de trabajo en un teléfono chico y con la letra muy grande.
    private func chicaYGrande() {
        for (nombre, letra) in [("chica-", nil), ("letra-", "UICTContentSizeCategoryAccessibilityL")] as [(String, String?)] {
            app.launchEnvironment["EBT_PANTALLA"] = letra == nil ? "chica" : nil
            app.launchArguments = letra.map { ["-UIPreferredContentSizeCategoryName", $0] } ?? []
            prefijo = nombre
            tema("claro")
            foto("mis-eventos")
            if tocar("Taquilla") {
                foto("taquilla-venta")
                tocar("Agregar Entrada general")
                if tocar("Cobrar $") { foto("taquilla-hecha") }
                tocar("Volver")
            }
            if tocar("Acceso") {
                elegirPuerta()
                foto("accesos-escanear")
                teclear("BOL-410", foto: "accesos-adelante")
                tocar("Volver")
            }
            if tocar("Feria de Puebla") { foto("evento-resumen"); tocar("Volver") }
        }
    }

    private func taquilla() {
        guard tocar("Taquilla") else { return }
        foto("taquilla-alta")
        let ubicacion = app.textFields.element(boundBy: 1)
        if ubicacion.waitForExistence(timeout: 5) {
            ubicacion.tap()
            ubicacion.typeText("Entrada norte\n")
            foto("taquilla-fondo")
        }
        tocar("Abrir turno con")
        guard app.buttons["Caja"].waitForExistence(timeout: 15) else {
            pendientes.append("la taquilla no abrió turno")
            return
        }
        foto("taquilla-venta")
        // Dos tipos en la misma compra (son $561), un billete sugerido y el cobro completo.
        if tocar("Agregar Entrada general") { tocar("Agregar VIP"); tocar("$600") }
        foto("taquilla-cobro")
        if tocar("Otro") { foto("taquilla-otro"); app.swipeDown(velocity: .fast) }
        if tocar("Tarjeta") { foto("taquilla-tarjeta"); tocar("Efectivo") }
        if tocar("Cobrar $") { foto("taquilla-hecha"); tocar("Nueva venta") }
        for (pestana, nombre) in [("Boletos", "boletos"), ("Caja", "caja"), ("Ajustes", "ajustes"), ("Vender", "venta-2")] where tocar(pestana) {
            foto("taquilla-\(nombre)")
            // Una de las últimas ventas se abre y se anula con PIN de gerente.
            if nombre == "boletos", tocar("$1,227") {
                foto("taquilla-venta-abierta")
                if tocar("Anular venta"), app.secureTextFields.firstMatch.waitForExistence(timeout: 5) {
                    escribir("4821", en: app.secureTextFields.firstMatch)
                    foto("taquilla-anular")
                    if tocar("Anular $") { foto("taquilla-anulada") }
                }
                tocar("Limpiar búsqueda")
            }
            if nombre == "boletos", app.textFields.firstMatch.waitForExistence(timeout: 3) {
                escribir("Hern\n", en: app.textFields.firstMatch)
                foto("taquilla-entregar")
                if tocar("Ya revisé su identificación"), tocar("Entregar sin imprimir") { foto("taquilla-entregado") }
            }
            if nombre == "ajustes", tocar("Escribir la dirección de la impresora") {
                foto("taquilla-impresora")
                tocar("Cerrar")
            }
        }
        // Una venta sin respuesta: se guarda, el sistema la rechaza y, al insistir, entra.
        if tocar("Agregar VIP"), tocar("Cobrar $") {
            _ = app.buttons["Nueva venta"].waitForExistence(timeout: 15)
            foto("taquilla-guardada")
            tocar("Nueva venta")
            _ = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Una venta cobrada")).firstMatch.waitForExistence(timeout: 30)
            if tocar("Una venta cobrada") {
                foto("taquilla-rechazada")
                if tocar("Quitar de la lista") { foto("taquilla-quitar"); tocar("Conservar") }
                if tocar("Enviar ahora") {
                    _ = app.buttons["Imprimir boletos"].waitForExistence(timeout: 8)
                    foto("taquilla-registrada")
                    tocar("Listo")
                }
            }
        }
        if !esTableta, tocar("Inicio") { foto("taquilla-inicio") }
    }

    // MARK: Piezas

    /// Vuelve a abrir la app en ese tema: el simulador no le pasa el cambio con la app abierta. Sin firma no hay llavero,
    /// así que la sesión no se conserva y se entra otra vez.
    private func tema(_ nombre: String) {
        app.terminate()
        app.launchEnvironment["EBT_TEMA"] = nombre
        app.launch()
        if app.secureTextFields.firstMatch.waitForExistence(timeout: 8) { entrar(conFoto: false) }
        if !esTableta { tocar("Inicio") }
        tocar("Mis eventos")
    }

    /// Toca el botón con ese nombre o, si no hay, el primero que empiece así: las
    /// filas se anuncian con todo su texto. Baja un poco si no está a la vista.
    @discardableResult
    private func tocar(_ nombre: String) -> Bool {
        let exacto = app.buttons[nombre].firstMatch
        let parecido = app.buttons.matching(NSPredicate(format: nombre == "Lucía" ? "label CONTAINS %@" : "label BEGINSWITH %@", nombre)).firstMatch
        for intento in 0..<4 {
            for boton in [exacto, parecido] where boton.waitForExistence(timeout: intento == 0 ? 4 : 0.5) && boton.isHittable {
                boton.tap()
                return true
            }
            if esTableta, intento < 2 {
                // El menú lateral corre aparte del contenido.
                let abajo = app.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.85))
                abajo.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.08, dy: 0.35)))
            } else {
                app.swipeUp()
            }
        }
        pendientes.append("\(prefijo)no encontré «\(nombre)»")
        // Las dos primeras veces se guarda qué había a la vista, para no adivinar.
        if faltas < 2 {
            faltas += 1
            foto("falta-\(faltas)", espera: 0.2)
            pendientes.append("  estado \(app.state.rawValue), botones: \(app.buttons.allElementsBoundByIndex.prefix(30).map(\.label))")
            pendientes.append("  avisos: \(app.alerts.count), hojas: \(app.sheets.count), textos: \(app.staticTexts.allElementsBoundByIndex.prefix(12).map(\.label))")
        }
        return false
    }

    private func foto(_ nombre: String, espera: TimeInterval = 2.5) {
        Thread.sleep(forTimeInterval: espera)
        let archivo = carpeta.appendingPathComponent("\(prefijo)\(nombre).png")
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: archivo)
    }
}
