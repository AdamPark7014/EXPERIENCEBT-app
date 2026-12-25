import { redirect } from 'next/navigation';

/** Las personas del evento viven en Equipo y accesos. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/events/${eventId}/team`);
}
