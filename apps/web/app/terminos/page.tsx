import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { resolveEventConfigForTenant } from '@/lib/tenant-page';
import styles from '../legal.module.scss';

export const metadata: Metadata = { title: 'Términos' };

async function tenantSlugFromRequest(): Promise<string | null> {
  const headerList = await headers();
  return headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
}

export default async function TerminosPage() {
  const event = await resolveEventConfigForTenant(await tenantSlugFromRequest());
  const siteLabel =
    event.brand === 'terror' ? `${event.name} (ExperienceBT)` : event.name;

  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <h1>Términos de uso</h1>
        <p className={styles.updated}>Última actualización: julio 2026</p>
        <p>
          {siteLabel} es el sitio oficial de boletos del evento. Al usar el sitio web, el
          panel admin o la taquilla aceptas estos términos.
        </p>
        <h2>Compras</h2>
        <p>
          Los precios y disponibilidad los define el organizador. El pago se procesa en la pasarela
          de pagos de cada evento. La confirmación genera boletos con QR
          de acceso.
        </p>
        <h2>Reembolsos</h2>
        <p>
          Las políticas de reembolso las define el promotor. Cuando apliquen, el personal puede
          iniciar el reembolso desde el panel; la liquidación final depende de la pasarela de pagos del evento.
        </p>
        <h2>Cuentas</h2>
        <p>
          Eres responsable de la confidencialidad de tu contraseña. Puedes restablecerla desde el
          enlace de recuperación.
        </p>
        <nav className={styles.more} aria-label="Más información">
          <Link href="/ayuda">Ayuda</Link>
          <Link href="/privacidad">Aviso de privacidad</Link>
        </nav>
      </main>
    </>
  );
}
