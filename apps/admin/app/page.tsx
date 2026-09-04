import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { parseExperienceHost } from '@boletera/shared';
import {
  homeHrefForSurface,
  toAdminNavSurface,
} from '@/components/shell/nav-config';

export default async function AdminHome() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  const surface = toAdminNavSurface(parseExperienceHost(host).surface);
  redirect(homeHrefForSurface(surface));
}
