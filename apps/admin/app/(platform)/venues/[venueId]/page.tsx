import { redirect } from 'next/navigation';

/** El recinto se trabaja en su mapa. */
export default async function VenueIndex({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params;
  redirect(`/venues/${venueId}/map`);
}
