import { redirect } from 'next/navigation';

/** Alias histórico / SEO — redirige al wizard de empresa. */
export default function RegistroEmpresaPage() {
  redirect('/empresarios');
}
