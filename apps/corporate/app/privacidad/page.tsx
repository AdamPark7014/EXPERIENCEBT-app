import type { Metadata } from 'next';
import Link from 'next/link';

import { PaginaTexto } from '@/components/PaginaTexto';
import { CONTACTO } from '../site';

export const metadata: Metadata = {
  title: 'Privacidad',
  description: 'Qué datos usa ExperienceBT cuando compras un boleto o abres la app, para qué y cómo borrarlos.',
  alternates: { canonical: '/privacidad' },
};

export default function PrivacidadPage() {
  return (
    <PaginaTexto
      etiqueta="Privacidad"
      titulo="Qué datos usamos y para qué"
      entrada="Aplica al sitio, a las tiendas de cada evento y a la app ExperienceBT. Última actualización: 24 de diciembre de 2026."
      secciones={[
        {
          id: 'datos',
          titulo: 'Los datos que pedimos',
          texto: (
            <ul>
              <li>Tu nombre y correo al comprar, para enviarte los boletos.</li>
              <li>Tu teléfono, si decides darlo.</li>
              <li>Los datos de cada asistente, solo cuando el evento los pide.</li>
              <li>Tu compra: evento, boletos, lugares, monto y estado del pago.</li>
              <li>RFC y razón social, solo si pides factura.</li>
            </ul>
          ),
        },
        {
          id: 'pagos',
          titulo: 'Tu tarjeta',
          texto: (
            <p>
              El pago se hace en la página de la pasarela de pagos. Nosotros recibimos si se aprobó o no; el número
              completo de tu tarjeta no llega a nuestros servidores.
            </p>
          ),
        },
        {
          id: 'app',
          titulo: 'Lo que hace la app',
          texto: (
            <ul>
              <li>Guarda tus boletos en el teléfono para que abran sin señal.</li>
              <li>
                Si activas los avisos, registra un identificador del teléfono para enviarte los de tus compras y
                eventos guardados. Puedes apagarlos en los ajustes del teléfono.
              </li>
              <li>
                Si entras con Google o Apple, recibimos tu nombre y correo. Con Apple puedes ocultar tu correo real.
              </li>
              <li>
                Las preguntas al asistente se procesan con un servicio de inteligencia artificial para responderte. No
                escribas ahí datos personales ni de pago.
              </li>
            </ul>
          ),
        },
        {
          id: 'quien',
          titulo: 'Quién los ve',
          texto: (
            <p>
              El organizador del evento que compraste, para operar su venta y su acceso, y los proveedores que hacen
              funcionar el servicio: cobro, correo, avisos y alojamiento. No vendemos tus datos.
            </p>
          ),
        },
        {
          id: 'borrar',
          titulo: 'Ver, corregir o borrar',
          texto: (
            <>
              <p>
                Para borrar tu cuenta, abre la app y entra a <strong>Cuenta</strong>, luego{' '}
                <strong>Privacidad y sesión</strong> y toca <strong>Eliminar mi cuenta</strong>. Los registros de compra
                que la ley obliga a conservar se guardan aparte.
              </p>
              <p>
                Para acceder a tus datos, corregirlos, cancelarlos u oponerte a su uso, escribe a{' '}
                <a href={`mailto:${CONTACTO.correo}`}>{CONTACTO.correo}</a> desde el correo de tu compra. También
                atendemos así si ya no tienes la app.
              </p>
            </>
          ),
        },
        {
          id: 'mas',
          titulo: 'Más información',
          texto: (
            <p>
              <Link href="/terminos">Términos de uso</Link> y <Link href="/ayuda">Ayuda</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
