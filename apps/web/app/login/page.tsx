import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { resolveEventConfigForTenant } from '@/lib/tenant-page';
import { LoginScreen } from './login-form';

export const metadata: Metadata = {
  title: 'Entrar',
  description: 'Entra a tu cuenta para ver tus boletos y tus compras.',
  robots: { index: false },
};

/** Foto del evento junto al formulario. Sin foto propia, la tarjeta va sola y centrada. */
const BRAND_PHOTO: Record<string, string> = { feria: '/feria/teatro-1440.webp' };

/** El sello de la plataforma no es foto del evento. */
function autoPhoto(image: string): string | null {
  return image && !image.startsWith('/brand/') ? image : null;
}

export default async function LoginPage() {
  const tenant = (await headers()).get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = await resolveEventConfigForTenant(tenant);
  return (
    <LoginScreen
      event={{
        name: event.name,
        tagline: event.tagline,
        schedule: event.scheduleLabel,
        photo: event.brand === 'auto' ? autoPhoto(event.ogImage) : (BRAND_PHOTO[event.brand] ?? null),
      }}
    />
  );
}
