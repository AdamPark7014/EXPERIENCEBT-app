import { permanentRedirect } from 'next/navigation';

/** Legacy → canonical /access/devices. */
export default function AccessControlDevicesRedirectPage() {
  permanentRedirect('/access/devices');
}
