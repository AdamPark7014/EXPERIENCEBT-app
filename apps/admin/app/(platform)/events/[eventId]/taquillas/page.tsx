import { redirect } from 'next/navigation';

/** Las taquillas del evento se administran en Equipo y accesos. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/events/${eventId}/team`);
}
