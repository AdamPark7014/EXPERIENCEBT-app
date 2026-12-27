import { permanentRedirect } from 'next/navigation';

/**
 * Las ventas por canal están en Reportes. La página anterior dejaba repartir los boletos por canal con porcentajes,
 * pero la venta nunca los usaba (27-12-2026).
 */
export default function Page() {
  permanentRedirect('/reports');
}
