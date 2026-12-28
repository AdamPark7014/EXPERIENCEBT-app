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
        <p className={styles.updated}>Última actualización: diciembre 2026</p>
        <p>
          {siteLabel} es el sitio oficial de boletos del evento. Al comprar aquí o en
          la taquilla aceptas estos términos.
        </p>
        <h2>Compras</h2>
        <p>
          Los precios y disponibilidad los define el organizador. El pago lo procesa el
          proveedor de pagos del evento. Al confirmarse recibes tus boletos con su código QR de acceso.
        </p>
        <h2>Reembolsos</h2>
        <p>
          Cada evento dice si acepta reembolsos. Cuando procede, te devolvemos todo menos el cargo por servicio.
          Si el evento se cancela, o se te cobró y no recibiste tu boleto, te devolvemos el 100 %, con el cargo
          incluido.
        </p>
        <p>
          El dinero vuelve al mismo medio de pago; el tiempo en que se refleja depende del proveedor de pagos y de tu
          banco. Estas condiciones no limitan los derechos que te da la ley como consumidor.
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
