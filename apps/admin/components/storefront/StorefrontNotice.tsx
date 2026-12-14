'use client';

import { useStorefrontPage } from '@/lib/queries/storefront-page';
import page from '@/components/gallery/page.module.scss';
import styles from './StorefrontPagePanel.module.scss';

/**
 * Aviso fijo arriba de la ficha del cliente (14-12-2026): si su página de venta tiene un borrador sin publicar, o
 * si todavía no tiene página armada, el público ve la básica. Sin este aviso el borrador de la IA se quedaba
 * guardado sin que nadie lo notara. `justCreated` llega al volver de «Nuevo evento».
 */
export function StorefrontNotice({ orgId, saleHost, justCreated }: { orgId: string; saleHost: string; justCreated?: boolean }) {
  const { data } = useStorefrontPage(orgId);
  if (!data) return null;
  const running = data.job?.status === 'running';
  const { draft, published } = data;
  const unpublished = Boolean(draft && (!published || published.id !== draft.id));

  let title: string;
  let text: string;
  let action: { href: string; label: string };
  if (running) {
    title = 'La IA está armando la página de venta';
    text = 'Tarda de 1 a 3 minutos. Al terminar, revísala y publícala.';
    action = { href: '#pagina-venta', label: 'Ver avance' };
  } else if (unpublished) {
    title = published ? 'La página de venta tiene cambios sin publicar' : 'La página de venta está lista y no se ha publicado';
    text = published
      ? `${saleHost} sigue mostrando la versión anterior.`
      : `${saleHost} muestra la página básica hasta que la publiques.`;
    action = { href: '#pagina-venta-pendiente', label: 'Revisar y publicar' };
  } else if (!published && data.ai.configured) {
    title = justCreated ? 'Evento creado. Siguiente paso: su página de venta' : 'Este cliente aún no tiene página de venta armada';
    text = `${saleHost} muestra la página básica. Con indicaciones y algunas fotos, la IA la arma en 1 a 3 minutos.`;
    action = { href: '#pagina-venta', label: 'Armar la página con IA' };
  } else {
    return null;
  }

  return (
    <div className={styles.ready} role="status">
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <span className={styles.readyActions}>
        <a className={page.chromeButton} href={action.href}>
          {action.label}
        </a>
      </span>
    </div>
  );
}
