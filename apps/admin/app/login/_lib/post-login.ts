/**
 * Thin login helper — delegates to `lib/surface-resolver` (Agent 7).
 */

import type { HostSurface } from '@boletera/shared';
import { resolvePostLoginHref } from '@/lib/surface-resolver';

export async function resolveLoginLanding(opts: {
  role?: string | null;
  hostSurface?: HostSurface | string | null;
  hostHomeHref?: string;
}): Promise<string> {
  return resolvePostLoginHref(opts);
}
