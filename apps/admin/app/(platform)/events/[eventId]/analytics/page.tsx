import { redirect } from 'next/navigation';

/** Las cifras del evento viven en el Resumen; el enlace guardado sigue sirviendo. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/events/${eventId}`);
}
