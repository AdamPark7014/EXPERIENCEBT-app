import { redirect } from 'next/navigation';

/** Sub-ruta dedicada de equipo → cockpit de organización en tab equipo. */
export default function SettingsTeamPage() {
  redirect('/settings/organization?tab=team');
}
