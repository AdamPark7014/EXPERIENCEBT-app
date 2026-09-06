import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access-zones. */
export default function ZonesRedirectPage() {
  permanentRedirect('/access-zones');
}
