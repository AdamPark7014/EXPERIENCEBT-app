import Foundation

/// Zona de acceso tal como la pinta el selector de puerta.
struct ZoneOption: Identifiable, Equatable, Hashable, Sendable {
    let id: String
    let name: String
    let capacity: Int?
    /// Por ahí solo entran ciertos boletos; sin decir la zona, la API no deja pasar a nadie.
    var restricted = false
}

/// Zonas del recinto del evento.
///
/// `zoneRequired` no es una preferencia de la app: si el recinto tiene alguna
/// zona con aforo, la API rechaza TODO escaneo que llegue sin `zoneId`
/// («Selecciona una zona: este venue tiene aforo por zona»). Por eso se calcula
/// aquí y la pantalla bloquea el escaneo hasta que haya zona elegida.
struct ZonesSnapshot: Equatable, Sendable {
    let zones: [ZoneOption]
    let zoneRequired: Bool
}

/// Resultado de un intento de escaneo. `ScanOutcome` es el contrato compartido;
/// `replayed` y `clientMs` son de esta capa: uno cuenta duplicados y el otro
/// alimenta el reporte de latencia.
struct ScanResult: Sendable {
    let outcome: ScanOutcome
    let replayed: Bool
    let clientMs: Int?
}

struct AforoZone: Identifiable, Equatable, Sendable {
    let zoneId: String?
    let name: String
    var inside: Int?
    let capacity: Int?
    let entries: Int?
    let exits: Int?
    let denies: Int?

    var id: String { zoneId ?? name }
}

struct AforoScanRow: Identifiable, Equatable, Sendable {
    let id: String
    let scannedAt: String?
    let success: Bool
    let direction: String
    let reason: String?
    let ticketCode: String?
    let zoneName: String?
}

/// Aforo en vivo ya normalizado para la pantalla.
struct AforoSnapshot: Equatable, Sendable {
    var insideNow: Int?
    var entriesToday: Int?
    var exitsToday: Int?
    var reentriesToday: Int?
    var deniesToday: Int?
    /// El servidor manda porcentaje 0-100, no proporción.
    var denyRatePercent: Double?
    var zones: [AforoZone] = []
    var latencyAvgMs: Double?
    var latencyP95Ms: Double?
    var latencySamples: Int?
    var recent: [AforoScanRow] = []

    var isEmpty: Bool {
        insideNow == nil && entriesToday == nil && exitsToday == nil && zones.isEmpty && recent.isEmpty
    }
}

/// Copia decodificable de `ScanRequest` para la cola.
///
/// `ScanRequest` del núcleo solo es `Encodable` —nunca hace falta leerlo de la
/// red—, pero la cola sí tiene que releer lo que guardó en disco para
/// reenviarlo. Los nombres de las claves son los mismos, así que el JSON que
/// escribe una y lee la otra es idéntico.
struct QueuedScanPayload: Codable, Sendable {
    var qrPayload: String?
    var ticketCode: String?
    var zoneId: String?
    var scannedBy: String?
    var direction: String
    var channel: String?
    var offlineScannedAt: String?

    init(_ request: ScanRequest) {
        qrPayload = request.qrPayload
        ticketCode = request.ticketCode
        zoneId = request.zoneId
        scannedBy = request.scannedBy
        direction = request.direction
        channel = request.channel
        offlineScannedAt = request.offlineScannedAt
    }

    func toRequest() -> ScanRequest {
        ScanRequest(
            qrPayload: qrPayload,
            ticketCode: ticketCode,
            zoneId: zoneId,
            scannedBy: scannedBy,
            direction: AccessDirection.normalized(direction),
            channel: channel,
            offlineScannedAt: offlineScannedAt
        )
    }
}

func encodeScanRequest(_ request: ScanRequest) -> String {
    guard let data = try? JSONEncoder().encode(QueuedScanPayload(request)),
          let text = String(data: data, encoding: .utf8) else {
        return "{}"
    }
    return text
}

func decodeScanRequest(_ json: String) -> ScanRequest? {
    guard let data = json.data(using: .utf8),
          let payload = try? JSONDecoder().decode(QueuedScanPayload.self, from: data) else {
        return nil
    }
    return payload.toRequest()
}

/// Petición lista para reenviar, o `nil` si lo guardado no se puede leer.
///
/// El QR rota cada 15 s: la API lo comprueba contra la hora en que se leyó. Las
/// lecturas de versiones anteriores no la traen y usan la de su alta en la cola,
/// que es la más cercana que existe.
func replayRequest(_ op: QueuedOp) -> ScanRequest? {
    guard var request = decodeScanRequest(op.payloadJson) else { return nil }
    if request.offlineScannedAt == nil {
        request.offlineScannedAt = isoInstant(Date(timeIntervalSince1970: op.createdAt / 1000))
    }
    return request
}

func isoInstant(_ date: Date) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: date)
}

/// El servidor no manda códigos tipados: manda frases en español. Se clasifican
/// por texto normalizado (sin acentos, en minúsculas) y el orden importa —
/// «este venue tiene aforo por zona» contiene «aforo» pero es falta de zona, no
/// zona llena. Espejo de `classifyScanError` de Android.
func classifyScanError(_ error: Error) -> ScanOutcome {
    var server: String?
    if let api = error as? ApiError, case .http(_, let body) = api {
        server = ApiError.parseServerErrorBody(body)
    }
    let text = accessNormalize(server ?? "")
    let verdict: ScanVerdict
    if text.contains("selecciona una zona") || text.contains("elige la zona") || text.contains("elige la del evento") {
        verdict = .zoneRequired
    } else if text.contains("puertas abren") {
        verdict = .tooEarly
    } else if text.contains("ya esta dentro") || text.contains("ya fue admitido") {
        verdict = .alreadyInside
    } else if text.contains("ya salio") {
        verdict = .alreadyLeft
    } else if text.contains("no esta dentro") || text.contains("no figura como dentro") {
        verdict = .notInside
    } else if text.contains("llena") || text.contains("lleno") || text.contains("aforo") {
        verdict = .zoneFull
    } else if text.contains("invalido") || text.contains("expirado") || text.contains("mal formado") {
        verdict = .invalid
    } else if text.contains("no encontrado") || text.contains("no existe") {
        verdict = .notFound
    } else if text.contains("denegada") || text.contains("de otro evento") || text.contains("se compro en linea") {
        // El servidor sí contestó y dijo que no: no es una falla de la lectura.
        verdict = .denied
    } else {
        verdict = .error
    }
    let clean = server?.trimmingCharacters(in: .whitespacesAndNewlines)
    return ScanOutcome(
        verdict: verdict,
        message: (clean?.isEmpty == false)
            ? sinPrefijo(clean ?? "")
            : error.toUserMessage(fallback: "No se pudo validar el boleto.")
    )
}

/// «Entrada denegada: …» sobra debajo de un título que ya dice que no pasa.
private func sinPrefijo(_ mensaje: String) -> String {
    guard let corte = mensaje.range(of: "denegada: ") else { return mensaje }
    let resto = mensaje[corte.upperBound...]
    return resto.isEmpty ? mensaje : resto.prefix(1).uppercased() + String(resto.dropFirst())
}

private func accessNormalize(_ value: String) -> String {
    value.folding(
        options: [.diacriticInsensitive, .caseInsensitive],
        locale: Locale(identifier: "es_MX")
    )
}

/// Puerta: zonas, escaneo, latencia y aforo. Espejo de `AccessRepository.kt`.
///
/// El escaneo nunca lanza por un rechazo de negocio; devuelve un `ScanOutcome`
/// con el veredicto ya clasificado para que la pantalla solo pinte. Solo se
/// propagan 401 (sesión) y 403 (sin permiso), que cambian de pantalla.
struct AccessRepository: Sendable {

    /// Zonas del recinto.
    ///
    /// Se leen en crudo y no con `AccessApi.zones`: la ruta responde el sobre
    /// `{eventId, eventTitle, venueId, venueName, zones:[…]}` y `decodeList`
    /// solo desenvuelve `items|data|results|rows`, así que el camino tipado
    /// devuelve cero zonas contra el servidor real. Esto acepta las dos formas
    /// —array pelado y sobre— y no inventa ninguna ruta nueva.
    func zones(eventId: String) async throws -> ZonesSnapshot {
        let data = try await ApiClient.shared.get("access/events/\(eventId)/zones")
        let rows = parseZoneRows(data)
        let zones: [ZoneOption] = rows.compactMap { row in
            let id = JsonMaps.str(row, "id")
            guard !id.isEmpty else { return nil }
            let name = JsonMaps.str(row, "name", "zoneName")
            return ZoneOption(
                id: id,
                name: name.isEmpty ? "Zona sin nombre" : name,
                capacity: JsonMaps.int(row, "capacity"),
                restricted: JsonMaps.bool(row, "restricted") == true
            )
        }
        return ZonesSnapshot(zones: zones, zoneRequired: zones.contains { $0.capacity != nil || $0.restricted })
    }

    private func parseZoneRows(_ data: Data) -> [JsonObject] {
        let direct = JsonMaps.toList(data)
        if !direct.isEmpty { return direct }
        return JsonMaps.list(JsonMaps.toObject(data), "zones")
    }

    /// Un intento de puerta.
    ///
    /// `idempotencyKey` la genera quien llama y es la misma que viaja a la cola:
    /// el servidor deduplica y responde `replayed=true` en vez de admitir dos
    /// veces. `readAt` es el momento en que se leyó el boleto y solo se usa si
    /// termina en la cola.
    func scan(
        eventId: String,
        qrPayload: String?,
        ticketCode: String?,
        zoneId: String?,
        station: String?,
        direction: String,
        idempotencyKey: String,
        readAt: Date
    ) async throws -> ScanResult {
        let request = ScanRequest(
            qrPayload: nonBlank(qrPayload),
            ticketCode: nonBlank(ticketCode),
            zoneId: nonBlank(zoneId),
            scannedBy: nonBlank(station),
            direction: AccessDirection.normalized(direction)
        )
        let startedAt = DispatchTime.now().uptimeNanoseconds
        do {
            let response = try await AccessApi.scan(request, idempotencyKey: idempotencyKey)
            let elapsed = DispatchTime.now().uptimeNanoseconds &- startedAt
            return ScanResult(
                outcome: successOutcome(
                    direction: response.direction ?? request.direction,
                    ticket: response.ticket,
                    scanId: response.scanId,
                    serverMs: response.serverMs
                ),
                replayed: response.replayed == true,
                clientMs: Int(elapsed / 1_000_000)
            )
        } catch let error as ApiError {
            if error.isSessionExpired || error.isForbidden { throw error }
            if error.isOffline {
                var queued = request
                queued.offlineScannedAt = isoInstant(readAt)
                OfflineQueue.shared.enqueue(
                    QueuedOp(
                        // El id de la operación ES la clave de idempotencia: así
                        // la pantalla correlaciona la fila «en cola» con el
                        // resultado que llega después, al sincronizar.
                        id: idempotencyKey,
                        kind: queueKindScan,
                        eventId: eventId,
                        payloadJson: encodeScanRequest(queued),
                        idempotencyKey: idempotencyKey,
                        createdAt: readAt.timeIntervalSince1970 * 1000
                    )
                )
                return ScanResult(
                    outcome: ScanOutcome(
                        verdict: .offlineQueued,
                        message: "Sin conexión. Se guardó con su clave y se enviará solo al volver la red."
                    ),
                    replayed: false,
                    clientMs: nil
                )
            }
            return ScanResult(outcome: classifyScanError(error), replayed: false, clientMs: nil)
        }
    }

    /// Telemetría: mide envío→respuesta. Nunca lanza ni bloquea la puerta.
    func reportLatency(scanId: String, clientMs: Int) async {
        try? await AccessApi.reportLatency(
            scanId: scanId,
            clientLatencyMs: min(max(clientMs, 0), 120_000)
        )
    }

    /// Aforo en vivo. Exige `analytics:read`: un SCANNER puro recibe 403 y la
    /// pantalla lo dice sin fallar.
    ///
    /// Se lee en crudo por el mismo motivo que las zonas: la ruta responde
    /// `currentlyInside`, `reEntriesToday`, `denyRate`, `byZone[].zoneName` y
    /// `recentScans`, nombres que `AccessLive` no declara. Los accesores de
    /// `JsonMaps` aceptan los dos juegos de nombres a la vez, así que una sola
    /// lectura cubre la respuesta de hoy y la del día que el DTO se alinee.
    func live(organizationId: String?, eventId: String) async throws -> AforoSnapshot {
        let data = try await ApiClient.shared.get(
            "metrics/access/live",
            query: ["organizationId": organizationId, "eventId": eventId]
        )
        let root = JsonMaps.toObject(data)
        let latency = JsonMaps.object(root, "latency")
        var feed = JsonMaps.list(root, "recentScans")
        if feed.isEmpty { feed = JsonMaps.list(root, "feed") }
        return AforoSnapshot(
            insideNow: JsonMaps.int(root, "currentlyInside", "insideNow"),
            entriesToday: JsonMaps.int(root, "entriesToday"),
            exitsToday: JsonMaps.int(root, "exitsToday"),
            reentriesToday: JsonMaps.int(root, "reEntriesToday", "reentriesToday"),
            deniesToday: JsonMaps.int(root, "deniesToday"),
            denyRatePercent: JsonMaps.num(root, "denyRate", "denialRate"),
            zones: JsonMaps.list(root, "byZone").map { zone in
                let name = JsonMaps.str(zone, "zoneName", "name")
                return AforoZone(
                    zoneId: JsonMaps.optionalStr(zone, "zoneId"),
                    name: name.isEmpty ? "Sin zona" : name,
                    inside: JsonMaps.int(zone, "currentlyInside", "inside"),
                    capacity: JsonMaps.int(zone, "capacity"),
                    entries: JsonMaps.int(zone, "entries"),
                    exits: JsonMaps.int(zone, "exits"),
                    denies: JsonMaps.int(zone, "denies")
                )
            },
            latencyAvgMs: JsonMaps.num(latency, "avgMsToday"),
            latencyP95Ms: JsonMaps.num(latency, "p95MsToday"),
            latencySamples: JsonMaps.int(latency, "sampleCountToday"),
            recent: feed.compactMap(toScanRow)
        )
    }

    private func toScanRow(_ row: JsonObject) -> AforoScanRow? {
        let id = JsonMaps.str(row, "id")
        guard !id.isEmpty else { return nil }
        let direction = JsonMaps.str(row, "direction")
        return AforoScanRow(
            id: id,
            scannedAt: JsonMaps.optionalStr(row, "scannedAt", "createdAt"),
            success: JsonMaps.bool(row, "success") ?? true,
            direction: direction.isEmpty ? AccessDirection.entry : direction,
            reason: JsonMaps.optionalStr(row, "reason"),
            ticketCode: JsonMaps.optionalStr(row, "ticketCode", "code"),
            zoneName: JsonMaps.optionalStr(row, "zoneName")
        )
    }

    private func nonBlank(_ value: String?) -> String? {
        let clean = value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return clean.isEmpty ? nil : clean
    }
}

func successOutcome(
    direction: String,
    ticket: ScannedTicket?,
    scanId: String?,
    serverMs: Int?
) -> ScanOutcome {
    let exit = direction == AccessDirection.exit
    return ScanOutcome(
        verdict: exit ? .exited : .admitted,
        message: exit ? "Ya no cuenta dentro del recinto." : "Adelante, puede pasar.",
        ticket: ticket,
        scanId: scanId,
        serverMs: serverMs
    )
}
