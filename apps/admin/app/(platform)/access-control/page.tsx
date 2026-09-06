import { permanentRedirect } from 'next/navigation';

/** Legacy hub → canonical /access. */
export default function AccessControlRedirectPage() {
  permanentRedirect('/access');
}
