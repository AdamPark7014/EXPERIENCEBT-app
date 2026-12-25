import { redirect } from 'next/navigation';

/** Las secciones ya están en el menú de arriba: no hace falta una portada con las mismas ligas. */
export default function SettingsPage() {
  redirect('/settings/organization');
}
