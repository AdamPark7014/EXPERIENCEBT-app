import { redirect } from 'next/navigation';

/**
 * /sales era el índice del grupo «Ventas», que ya no existe en el menú (13-12-2026): la página tronaba con
 * «Cannot read properties of undefined (reading 'label')». Ventas del promotor vive en /orders.
 */
export default function SalesHubPage() {
  redirect('/orders');
}
