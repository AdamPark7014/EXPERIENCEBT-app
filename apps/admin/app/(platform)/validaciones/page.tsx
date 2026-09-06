import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access/reports. */
export default function ValidacionesRedirectPage() {
  permanentRedirect('/access/reports');
}
