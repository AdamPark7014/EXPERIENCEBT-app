import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access/reports. */
export default function AccessControlValidationsRedirectPage() {
  permanentRedirect('/access/reports');
}
