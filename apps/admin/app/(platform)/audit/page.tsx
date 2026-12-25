import { redirect } from 'next/navigation';

/** La auditoría vive en Configuración, junto al equipo que la genera. */
export default function AuditRedirect() {
  redirect('/settings/audit');
}
