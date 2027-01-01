/** El motivo de un rechazo se guarda como código interno; a la persona se le dice en español. */
const MOTIVOS: Record<string, string> = {
  'Already inside': 'Ya estaba dentro',
  'Not inside': 'No estaba dentro',
  'Ticket not found': 'Boleto no encontrado',
  'Invalid rotating signature': 'QR vencido o alterado',
  'Too early': 'Todavía no abren puertas',
  'Re-entry disabled for event': 'Ya salió y no hay reingreso',
  'Later movement recorded': 'Lectura más vieja que la última',
  'Concurrent scan lost the admission race': 'Lo leyó otra puerta al mismo tiempo',
  'Zone required when venue has capacity-limited zones': 'Faltó elegir la zona en el escáner',
  'Zone required when venue has capacity-limited or restricted zones': 'Faltó elegir la zona en el escáner',
  'Ticket type not admitted in zone': 'Ese boleto no entra por esta zona',
};

export function motivoLectura(reason: string | null | undefined): string {
  if (!reason || reason === 'ENTRY' || reason === 'EXIT') return 'No pasó';
  if (reason.startsWith('Zone at capacity')) return `Zona llena ${reason.match(/\d+\/\d+/)?.[0] ?? ''}`.trim();
  if (reason.startsWith('Invalid status')) return 'Boleto cancelado, reembolsado o sin pagar';
  return MOTIVOS[reason] ?? reason;
}
