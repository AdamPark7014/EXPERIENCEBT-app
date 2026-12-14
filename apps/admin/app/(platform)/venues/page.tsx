import { redirect } from 'next/navigation';

/** No hay lista de recintos aparte: cada recinto se abre desde su evento. La miga «Recintos» lleva a Eventos. */
export default function VenuesIndex() {
  redirect('/events');
}
