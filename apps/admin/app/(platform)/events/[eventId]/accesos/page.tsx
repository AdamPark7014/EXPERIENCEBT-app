import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/access`. */
export default function AccesosRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/access`);
}
