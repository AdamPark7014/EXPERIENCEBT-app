import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import styles from '../legal.module.scss';

export const metadata: Metadata = { title: 'Ayuda' };

export default function AyudaPage() {
  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.page}>
        <h1>Ayuda</h1>
        <p className={styles.updated}>Lo que necesitas para comprar y entrar</p>

        <h2>Comprar boletos</h2>
        <p>
          Elige tus boletos, completa el pago en la pasarela del evento
          (los medios de pago dependen de cada evento). Al confirmar verás tus pases con QR dinámico; también te
          llegan por correo con el botón «Ver mis boletos».
        </p>

        <h2>¿No encuentras tus boletos?</h2>
        <p>
          <Link href="/recuperar">Recuperar mis boletos</Link>: escribe el correo de la compra y te reenviamos el enlace
          «Ver mis boletos». No necesitas cuenta.
        </p>

        <h2>Mi cuenta</h2>
        <ul>
          <li>
            <Link href="/login/forgot">Recuperar contraseña</Link>
          </li>
          <li>
            <Link href="/cuenta">Ver tus órdenes, transferir boletos y pedir factura</Link>
          </li>
        </ul>

        <h2>Acceso al evento</h2>
        <p>
          Abre tus pases en el celular y muestra el QR en la entrada. Cambia cada 15 segundos, así
          que una captura de pantalla no sirve; la página queda guardada y funciona sin señal.
        </p>

        <p>
          <Link href="/terminos">Términos</Link> · <Link href="/privacidad">Privacidad</Link>
        </p>
      </main>
    </>
  );
}
