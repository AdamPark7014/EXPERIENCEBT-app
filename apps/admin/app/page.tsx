import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { parseExperienceHost } from '@boletera/shared';
import { hostDefaultLandingPath } from '@/lib/surface-resolver';

export default async function AdminHome() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  redirect(hostDefaultLandingPath(parseExperienceHost(host).surface));
}
