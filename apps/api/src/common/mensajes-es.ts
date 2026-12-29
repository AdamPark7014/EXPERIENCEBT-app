/**
 * Mensajes de error que ve una persona, en español. Varios servicios todavía los lanzan en inglés: aquí se
 * traducen los que llegan a la tienda, el panel, la taquilla y las apps, en un solo lugar. Lo que no esté en la
 * lista pasa igual. Las pantallas no deben decidir por el texto: para eso va `code`.
 */
import { validationInSpanish } from './validacion-es';

type Rule = readonly [RegExp, string | ((m: RegExpMatchArray) => string)];

/** «evento-…-vip-A-1» → «A-1»: la fila y el número, no el id interno. */
function seatName(id: string): string {
  const m = id.match(/([A-Za-z]{1,3})-?(\d{1,4})$/);
  return m ? `${m[1]!.toUpperCase()}-${m[2]}` : '';
}

const seat = (id: string) => (seatName(id) ? `El asiento ${seatName(id)}` : 'Ese asiento');

const RULES: readonly Rule[] = [
  [/^(Unexpected (end of JSON input|token .*|non-whitespace character .*)|Expected .* in JSON at position \d+.*|Bad (control character|escaped character|Unicode escape) in .*JSON.*|Unterminated string in JSON.*)$/, 'No pudimos leer lo que se envió. Intenta de nuevo.'],
  [/^Not enough tickets( available)?$/, 'Ya no quedan tantos boletos. Elige menos o prueba con otra zona.'],
  [/^Seat (\S+) not available$/, (m) => `${seat(m[1]!)} ya no está disponible. Elige otro.`],
  [/^Seat (\S+) held by another user$/, (m) => `${seat(m[1]!)} lo está apartando otra persona. Elige otro.`],
  [/^Seat (\S+) could not be sold$/, (m) => `${seat(m[1]!)} no se pudo vender. Elige otro.`],
  [/^Maximum (\d+) seats per hold$/, (m) => `Máximo ${m[1]} asientos por compra.`],
  [/^Offer \S+ not available$/, 'Ese tipo de boleto ya no está a la venta.'],
  [/^(Offer not found|Could not resolve offer for hold|Event or offer not found)$/, 'No encontramos ese tipo de boleto.'],
  [/^(Invalid or expired holds|Some holds expired or missing|Hold expired or already converted|Hold not found)$/, 'Se acabó el tiempo del apartado. Vuelve a elegir los boletos.'],
  [/^Order is already being processed$/, 'Tu compra se está preparando. Espera unos segundos y vuelve a intentar.'],
  [/^(Ticket conflict — retry|GA ticket conflict)$/, 'Alguien más tomó esos boletos al mismo tiempo. Intenta de nuevo.'],
  [/^Duplicate seatIds are not allowed$/, 'Elegiste el mismo asiento dos veces.'],
  [/^Event not found$/, 'No encontramos ese evento.'],
  [/^Order not found$/, 'No encontramos esa compra.'],
  [/^Seat map not found$/, 'Este evento no tiene mapa de asientos publicado.'],
  [/^Order (must be PENDING|already cancelled)$/, 'Esta compra ya no se puede cambiar.'],
  [/^Order not completed$/, 'Esta compra todavía no está pagada.'],
  [/^Amount does not match order total$/, 'El monto no coincide con el total de la compra.'],
  [/^Only completed orders can be refunded$/, 'Solo se puede devolver una compra pagada.'],
  [/^Invalid refund amount$/, 'Revisa el monto de la devolución.'],
  [/^(Not allowed to view this order|Not your order)$/, 'Esta compra es de otra cuenta.'],
  [/^Payout not found$/, 'No encontramos ese pago.'],
  [/^Payout already completed$/, 'Ese pago ya se hizo.'],
  [/^Invalid from\/to date$/, 'Revisa las fechas.'],
  [/^Email already registered$/, 'Ya hay una cuenta con ese correo.'],
  [/^Password must be at least 8 characters$/, 'La contraseña debe tener al menos 8 caracteres.'],
  [/^Invalid or expired reset token$/, 'El enlace para cambiar la contraseña ya venció. Pide otro.'],
  [/^Invalid credentials$/, 'Correo o contraseña incorrectos.'],
  [/^(Subdomain already in use|Subdomain or custom domain already in use)$/, 'Esa dirección ya la usa otro cliente.'],
  [/^Organization slug already exists$/, 'Ya hay un cliente con ese nombre corto.'],
  [/^Platform client not found$/, 'No encontramos a ese cliente.'],
  [/^(Venue not found|Venue not found for this organization)$/, 'No encontramos ese recinto.'],
  [/^Session already closed$/, 'Este turno ya está cerrado.'],
  [/^Invalid opening cash$/, 'Revisa el fondo inicial de caja.'],
  [/^Invalid drop amount$/, 'Revisa el monto del retiro.'],
  [/^Rate limit exceeded$/, 'Demasiados intentos seguidos. Espera un minuto e intenta de nuevo.'],
  [/^Configure fiscal profile before stamping CFDI$/, 'Faltan tus datos fiscales.'],
  [/^(Concurrent folio allocation|CFDI folio or UUID collision); retry stamp request$/, 'La factura no salió. Intenta de nuevo.'],
  [/^(Hold session mismatch|Hold\/offer mismatch)$/, 'Se acabó el tiempo del apartado. Vuelve a elegir los boletos.'],
  [/^Order access requires capability token.*$/, 'Abre tus boletos desde el enlace de tu correo o entra a tu cuenta.'],
  [/^Order blocked by fraud prevention$/, 'No pudimos aprobar esta compra. Escríbenos para ayudarte.'],
  [/^Current price changed; generate a new recommendation before approval$/, 'El precio ya cambió. Pide otra sugerencia.'],
  [/^(Ticket not found|Ticket or order not found)$/, 'No encontramos ese boleto.'],
  [/^Completed order(?: not found| required)$/, 'Esta compra no está pagada.'],
  [/^(No seat map published for this event\/venue|Venue has no authored seat map\..*)$/, 'Este lugar no tiene mapa de asientos publicado. Créalo en Mapas.'],
  [/^Layout not found$/, 'No encontramos ese mapa.'],
  [/^Event venue does not match layout venue$/, 'Ese mapa es de otro recinto.'],
  [/^Layout version changed during save$/, 'Alguien más guardó este mapa. Vuelve a cargarlo antes de seguir.'],
  [/^Cannot republish layout while sold\/used tickets exist for this event$/, 'Este mapa ya tiene boletos vendidos y no se puede publicar otra vez.'],
  [/^(Seats not in layout: .*|Seat id \S+ belongs to another layout|Missing row mapping for seat \S+)$/, 'Unos asientos no están en este mapa. Vuelve a cargarlo.'],
  [/^(seatIds or offerId\+quantity required|seatIds required|holdIds or items required|quantity must be >= 1)$/, 'Elige al menos un boleto.'],
  [/^(Organization access denied|A tenant-scoped organization is required|Tenant context unavailable)$/, 'Tu cuenta no tiene acceso a este cliente.'],
  [/^organizationId (?:is required(?: for cross-tenant operators)?|requerido)$/, 'Elige primero un cliente.'],
  [/^(Organization not found|Client not found|Tenant not found)$/, 'No encontramos a ese cliente.'],
  [/^Invalid host$/, 'Esa dirección web no es válida.'],
  [/^User not found$/, 'No encontramos esa cuenta.'],
  [/^(Authentication required|Authenticated user required|User required|Invalid refresh token|Refresh token rotated|Refresh token reuse detected|Invalid CSRF token|Unauthorized)$/, 'Tu sesión terminó. Vuelve a entrar.'],
  [/^Forbidden(?: resource)?$/, 'Tu cuenta no tiene permiso para esto.'],
  [/^Too many failed attempts\. Try again later\.$/, 'Demasiados intentos. Espera unos minutos e intenta de nuevo.'],
  [/^(Google|Microsoft) (?:token exchange failed|profile failed|email is not verified|account has no email)$/, (m) => `No pudimos entrar con ${m[1]}. Intenta de nuevo o usa tu correo y contraseña.`],
  [/^(GOOGLE|MICROSOFT)_CLIENT_ID not configured$/, 'Esa forma de entrar no está disponible. Usa tu correo y contraseña.'],
  [/^(Invalid OAuth state|Invalid OAuth redirect URI|OAuth redirect URI is not allowed)$/, 'No pudimos terminar la entrada. Vuelve a empezar.'],
  [/^("from" (?:must be before|debe ser anterior a) "to"|from must be before to|to debe ser posterior a from|endsAt must be after startsAt)$/, 'La fecha final tiene que ser después de la inicial.'],
  [/^(Invalid "(?:from|to)" date|Parámetro "(?:from|to)" inválido|Invalid settlement period|Invalid season dates|slotStubs\.startLocal is invalid)$/, 'Revisa las fechas.'],
  [/^Phase "(.*)": endOffsetDays must be smaller.*$/, (m) => `La etapa «${m[1]}» tiene que cerrar después de abrir.`],
  [/^Use refund for completed orders$/, 'Esta compra ya está pagada: usa la devolución.'],
  [/^Cannot delete client with events or orders; archive manually instead$/, 'Este cliente ya tiene eventos o ventas y no se puede borrar.'],
  [/^Slug "(.*)" is reserved for platform infrastructure$/, (m) => `«${m[1]}» está reservado. Elige otro nombre corto.`],
  [/^rootDomain must be a public DNS zone.*$/, 'Escribe la dirección web completa, por ejemplo experiencebt.com.mx.'],
  [/^Email already registered: (.*)$/, (m) => `Ya hay una cuenta con el correo ${m[1]}.`],
  [/^(?:Venue|EventSeries|Season pass) slug .*already exists.*$/, 'Ya hay uno con ese nombre. Elige otro.'],
  [/^commissionRate and feesInclusive can only be changed by platform operators$/, 'La comisión solo la cambia ExperienceBT.'],
  [/^Fraud flag not found$/, 'No encontramos ese aviso.'],
  [/^Scan not found$/, 'No encontramos esa lectura.'],
  [/^PIN must be 4–8 digits$/, 'El PIN lleva de 4 a 8 números.'],
  [/^Manager PIN is not configured for this organization$/, 'Falta crear el PIN de gerente.'],
  [/^Terminal not found$/, 'Esta caja no está dada de alta.'],
  [/^Terminal is disabled$/, 'Esta caja está desactivada.'],
  [/^(Active session required|Session not found)$/, 'Abre un turno para vender.'],
  [/^Only taquilla orders can be managed here$/, 'Aquí solo se manejan ventas de taquilla.'],
  [/^Order belongs to another cashier$/, 'Esta venta es de otra persona.'],
  [/^Cannot void order in status .*$/, 'Esta venta ya no se puede anular.'],
  [/^Can only void sales from the current shift$/, 'Solo puedes anular ventas de tu turno.'],
  [/^Offer required for exchange$/, 'Elige el boleto nuevo para el cambio.'],
  [/^(Query required|Barcode required)$/, 'Escribe o escanea algo para buscar.'],
  [/^(Sale already in progress for this clientSaleId|Order was modified concurrently|Duplicate sale claim)$/, 'Esta venta ya se está haciendo. Espera un momento.'],
  [/^(No payment found|Refund not found)$/, 'No encontramos ese pago.'],
  [/^Invalid monetary amount$/, 'Revisa el monto.'],
  [/^Invalid commission rate$/, 'Revisa la comisión.'],
  [/^Fiscal profile not found$/, 'Faltan tus datos fiscales.'],
  [/^CFDI stamping currently supports .*$/, 'Por ahora solo se factura en pesos.'],
  [/^(Order amounts must be non-negative MXN|Order total is inconsistent with tax)$/, 'El total de esta compra no cuadra y no se puede facturar.'],
  [/^Season pass not found$/, 'No encontramos ese abono.'],
  [/^Season pass sales window has ended$/, 'La venta de este abono ya cerró.'],
  [/^Buyer already holds an active season pass purchase.*$/, 'Esta persona ya tiene ese abono.'],
  [/^Seat section (?:not found for|capacity exceeded for) season pass.*$/, 'Ya no hay lugar en esa zona para el abono.'],
  [/^(Pending recommendation not found|Invalid pending payload|Recommendation (?:expired; generate a new preview|was already reviewed))$/, 'Esta sugerencia de precio ya no sirve. Pide otra.'],
  [/^Recommendation is outside its approved price band$/, 'Ese precio se sale de los límites que pusiste.'],
];

export function enEspanol(message: string): string {
  const text = message.trim();
  for (const [re, out] of RULES) {
    const m = text.match(re);
    if (m) return typeof out === 'string' ? out : out(m);
  }
  return validationInSpanish(text) ?? message;
}
