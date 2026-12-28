import { redirect } from 'next/navigation';

/** Entregar vive en Buscar: era el mismo buscador en dos pantallas. */
export default function WillcallPage() {
  redirect('/buscar');
}
