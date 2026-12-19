import { redirect } from 'next/navigation';

/** Sin reventa (Adam, 19-12-2026): la ruta vieja lleva a la portada. */
export default function ResaleSellPage() {
  redirect('/');
}
