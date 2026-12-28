import type { Metadata } from 'next';
import Link from 'next/link';

import { PaginaTexto } from '@/components/PaginaTexto';
import { CONTACTO } from '../site';

export const metadata: Metadata = {
  title: 'Términos',
  description: 'Condiciones para comprar boletos y usar la app y los sitios de ExperienceBT.',
  alternates: { canonical: '/terminos' },
};

export default function TerminosPage() {
  return (
    <PaginaTexto
      etiqueta="Términos"
      titulo="Términos de uso"
      entrada="Aplican al comprar boletos y al usar la app y los sitios de ExperienceBT. Última actualización: 24 de diciembre de 2026."
      secciones={[
        {
          id: 'quien',
          titulo: 'Quién hace qué',
          texto: (
            <p>
              ExperienceBT vende y valida los boletos por encargo del organizador. El organizador define el evento, sus
              precios, su cupo y sus reglas de acceso, y es responsable de realizarlo.
            </p>
          ),
        },
        {
          id: 'compra',
          titulo: 'Tu compra',
          texto: (
            <>
              <p>
                Antes de pagar ves el total con cargos e impuestos. La compra queda hecha cuando la pasarela confirma el
                pago; en ese momento se generan tus boletos.
              </p>
              <p>Los lugares se apartan por tiempo limitado. Si el tiempo termina sin pago, vuelven a la venta.</p>
            </>
          ),
        },
        {
          id: 'boletos',
          titulo: 'Tus boletos',
          texto: (
            <ul>
              <li>Cada QR da un solo acceso y cambia cada 15 segundos.</li>
              <li>No compartas el enlace de tus boletos: quien lo tenga puede abrirlos.</li>
              <li>Un boleto comprado fuera de los canales oficiales puede no ser válido.</li>
            </ul>
          ),
        },
        {
          id: 'reembolsos',
          titulo: 'Cancelaciones y reembolsos',
          texto: (
            <p>
              Cada evento muestra si admite cambios, transferencias o reembolsos. Cuando un reembolso procede, se
              devuelve todo menos el cargo por servicio. Si el evento se cancela, o se te cobró y no recibiste tu boleto,
              se devuelve el 100 %, con el cargo incluido; te avisamos al correo de tu compra con los pasos a seguir. Estas condiciones no limitan los derechos que te da la ley
              como consumidor.
            </p>
          ),
        },
        {
          id: 'cuenta',
          titulo: 'Tu cuenta',
          texto: (
            <p>
              Es opcional para comprar. Si creas una, cuida tu contraseña y avísanos si alguien más la usa. Puedes
              borrarla cuando quieras desde la app.
            </p>
          ),
        },
        {
          id: 'contacto',
          titulo: 'Dudas',
          texto: (
            <p>
              Escríbenos a <a href={`mailto:${CONTACTO.correo}`}>{CONTACTO.correo}</a> o revisa{' '}
              <Link href="/ayuda">Ayuda</Link> y <Link href="/privacidad">Privacidad</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
