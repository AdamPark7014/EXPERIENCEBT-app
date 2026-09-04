import { redirect } from 'next/navigation';

/** Alias canónico: informes de acceso viven en `/access/reports`. */
export default function SalesAccessReportsRedirect() {
  redirect('/access/reports');
}
