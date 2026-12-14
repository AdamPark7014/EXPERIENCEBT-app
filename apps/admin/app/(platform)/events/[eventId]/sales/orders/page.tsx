import { redirect } from 'next/navigation';

/** «Órdenes» en la ruta de una compra: la lista vive en Órdenes del evento. */
export default async function EventOrdersIndex({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  redirect(`/events/${eventId}/sales`);
}
