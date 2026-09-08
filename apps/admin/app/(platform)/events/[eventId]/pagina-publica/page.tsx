import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/public-page`. */
export default function PaginaPublicaRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/public-page`);
}
