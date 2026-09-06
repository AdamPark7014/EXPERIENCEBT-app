import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access-zones. */
export default function AccessControlZonesRedirectPage() {
  permanentRedirect('/access-zones');
}
