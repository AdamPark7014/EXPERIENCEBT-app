/** Matches Prisma `Event.holdExpiration` default (seconds). */
export const DEFAULT_HOLD_SECONDS = 900;

/** Buyer-facing minutes from holdExpiration seconds (API or default). */
export function holdMinutesFromSeconds(seconds?: number | null): number {
  return Math.max(1, Math.round((seconds ?? DEFAULT_HOLD_SECONDS) / 60));
}
