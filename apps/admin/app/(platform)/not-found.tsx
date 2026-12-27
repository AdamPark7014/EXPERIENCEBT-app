import Link from 'next/link';
import { EmptyState } from '@boletera/ui';
import page from '@/components/gallery/page.module.scss';

export default function PlatformNotFound() {
  return (
    <EmptyState
      headingLevel="h2"
      title="Esta página no existe"
      description="Puede que la dirección esté mal escrita o que la página haya cambiado de lugar."
      illustration="search"
      action={
        <Link href="/dashboard" className={page.chromeButton}>
          Ir al inicio
        </Link>
      }
      secondaryAction={
        <Link href="/events" className={page.ghostButton}>
          Ver eventos
        </Link>
      }
    />
  );
}
