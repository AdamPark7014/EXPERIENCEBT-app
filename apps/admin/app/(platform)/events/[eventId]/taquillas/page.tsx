import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/box-office`. */
export default function TaquillasRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/box-office`);
}
