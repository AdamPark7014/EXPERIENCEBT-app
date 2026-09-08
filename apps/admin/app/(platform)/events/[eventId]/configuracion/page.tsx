import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/settings`. */
export default function ConfiguracionRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/settings`);
}
