export type SeatMapOffer = {
  id: string;
  zone: string;
  name?: string;
  basePrice: string;
};

export type SelectedSeatInfo = {
  seatId: string;
  label: string;
  sectionName: string;
  sectionSlug: string;
  price: number;
  offerId: string;
};
