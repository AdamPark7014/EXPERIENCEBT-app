import { redirect } from 'next/navigation';

/** Sin reventa (Adam, 19-12-2026: «la reventa es ilegal»): la ruta vieja lleva a la portada. */
export default function ResalePage() {
  redirect('/');
}
