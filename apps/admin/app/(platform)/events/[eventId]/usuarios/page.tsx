import { permanentRedirect } from 'next/navigation';

/** Legacy ES → canon EN `/users`. */
export default function UsuariosRedirectPage({
  params,
}: {
  params: { eventId: string };
}) {
  permanentRedirect(`/events/${params.eventId}/users`);
}
