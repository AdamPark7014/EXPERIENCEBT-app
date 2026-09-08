import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/sales`. */
export default function VentasRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/sales`);
}
