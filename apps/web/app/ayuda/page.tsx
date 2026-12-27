import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import styles from '../legal.module.scss';

export const metadata: Metadata = { title: 'Ayuda' };

export default function AyudaPage() {
  return (
    <>
      <SiteHeader theme="dark" />
      <main className={`${styles.page} ${styles.wide}`}>
        <h1>Ayuda</h1>
        <p className={styles.updated}>Lo que necesitas para comprar y entrar</p>

        <div className={styles.cards}>
          <section>
            <h2>¿No encuentras tus boletos?</h2>
            <p>Escribe el correo de la compra y te los mandamos de nuevo. No necesitas cuenta.</p>
            <Link href="/recuperar">Recuperar mis boletos</Link>
          </section>
          <section>
            <h2>Comprar boletos</h2>
            <p>
              Elige tus boletos y paga en línea. Al terminar ves tus boletos con su QR, y también te llegan por correo.
            </p>
            <Link href="/boletos">Ver boletos</Link>
          </section>
          <section>
            <h2>Entrar al evento</h2>
            <p>
              Abre tus boletos en el celular y muestra el QR en la entrada. Cambia cada 15 segundos, así que una captura
              de pantalla no sirve. La página queda guardada y funciona sin señal.
            </p>
          </section>
          <section>
            <h2>Mi cuenta</h2>
            <p>Desde tu cuenta ves tus compras y puedes transferir boletos a otra persona.</p>
            <div className={styles.actions}>
              <Link href="/cuenta">Ir a mi cuenta</Link>
              <Link href="/login/forgot">Recuperar contraseña</Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
