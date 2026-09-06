import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access/devices. */
export default function DispositivosRedirectPage() {
  permanentRedirect('/access/devices');
}
