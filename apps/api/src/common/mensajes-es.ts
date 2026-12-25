/**
 * Mensajes de error que ve una persona, en español. Varios servicios todavía los lanzan en inglés: aquí se
 * traducen los que llegan a la tienda, el panel, la taquilla y las apps, en un solo lugar. Lo que no esté en la
 * lista pasa igual. Las pantallas no deben decidir por el texto: para eso va `code`.
 */
type Rule = readonly [RegExp, string | ((m: RegExpMatchArray) => string)];

/** «evento-…-vip-A-1» → «A-1»: la fila y el número, no el id interno. */
function seatName(id: string): string {
  const m = id.match(/([A-Za-z]{1,3})-?(\d{1,4})$/);
  return m ? `${m[1]!.toUpperCase()}-${m[2]}` : '';
}

const seat = (id: string) => (seatName(id) ? `El asiento ${seatName(id)}` : 'Ese asiento');

const RULES: readonly Rule[] = [
  [/^Not enough tickets( available)?$/, 'Ya no quedan tantos boletos. Elige menos o prueba con otra zona.'],
  [/^Seat (\S+) not available$/, (m) => `${seat(m[1]!)} ya no está disponible. Elige otro.`],
  [/^Seat (\S+) held by another user$/, (m) => `${seat(m[1]!)} lo está apartando otra persona. Elige otro.`],
  [/^Seat (\S+) could not be sold$/, (m) => `${seat(m[1]!)} no se pudo vender. Elige otro.`],
  [/^Maximum (\d+) seats per hold$/, (m) => `Máximo ${m[1]} asientos por compra.`],
  [/^Offer \S+ not available$/, 'Ese tipo de boleto ya no está a la venta.'],
  [/^(Offer not found|Could not resolve offer for hold|Event or offer not found)$/, 'No encontramos ese tipo de boleto.'],
  [/^(Invalid or expired holds|Some holds expired or missing|Hold expired or already converted|Hold not found)$/, 'Se acabó el tiempo del apartado. Vuelve a elegir los boletos.'],
  [/^(Order is already being processed|Ticket conflict — retry|GA ticket conflict)$/, 'Alguien más tomó esos boletos al mismo tiempo. Intenta de nuevo.'],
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
];

export function enEspanol(message: string): string {
  const text = message.trim();
  for (const [re, out] of RULES) {
    const m = text.match(re);
    if (m) return typeof out === 'string' ? out : out(m);
  }
  return message;
}
