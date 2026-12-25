import { redirect } from 'next/navigation';

/** Los canales ya salen en el Resumen del evento; el enlace guardado sigue sirviendo. */
export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/events/${eventId}`);
}
