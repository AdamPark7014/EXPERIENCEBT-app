import { redirect } from 'next/navigation';

/** Repetía Configuración → Equipo. */
export default function StaffRedirect() {
  redirect('/settings/team');
}
