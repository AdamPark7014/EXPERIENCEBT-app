import { redirect } from 'next/navigation';

/** `/orders` sin folio: quien recorta la liga de su compra llega a donde se la volvemos a mandar. */
export default function OrdersPage(): never {
  redirect('/recuperar');
}
