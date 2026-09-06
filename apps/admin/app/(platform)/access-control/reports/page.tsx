import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access/reports. */
export default function AccessControlReportsRedirectPage() {
  permanentRedirect('/access/reports');
}
