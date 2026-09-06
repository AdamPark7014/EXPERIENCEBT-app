import { permanentRedirect } from 'next/navigation';

/** Legacy traffic view → live access hub. */
export default function AccessControlTrafficRedirectPage() {
  permanentRedirect('/access');
}
