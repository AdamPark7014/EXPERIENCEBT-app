import { permanentRedirect } from 'next/navigation';

/** Vive en la ficha de cada cliente (Marca y dónde vende). */
export default function Page() {
  permanentRedirect('/clients');
}
