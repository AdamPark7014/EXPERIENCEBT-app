import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { resolveEventConfigForTenant } from '@/lib/tenant-page';
import { SERVER_API_BASE } from '@/lib/api';
import { LoginScreen, type OauthProvider } from './login-form';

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

/** Solo los accesos que la API puede atender: un botón que siempre falla es peor que no tenerlo. */
async function oauthProviders(): Promise<OauthProvider[]> {
  try {
    const res = await fetch(`${SERVER_API_BASE}/auth/oauth/providers`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2_500),
    });
    if (!res.ok) return [];
    const ready = (await res.json()) as Partial<Record<OauthProvider, boolean>>;
    return (['google', 'microsoft'] as const).filter((p) => ready[p] === true);
  } catch {
    return [];
  }
}

export default async function LoginPage() {
  const tenant = (await headers()).get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const [event, providers] = await Promise.all([resolveEventConfigForTenant(tenant), oauthProviders()]);
  return (
    <LoginScreen
      providers={providers}
      event={{
        name: event.name,
        tagline: event.tagline,
        schedule: event.scheduleLabel,
        photo: event.brand === 'auto' ? (event.foto ?? autoPhoto(event.ogImage)) : (BRAND_PHOTO[event.brand] ?? null),
      }}
    />
  );
}
