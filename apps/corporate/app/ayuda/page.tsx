import type { Metadata } from 'next';
import Link from 'next/link';

import { PaginaTexto } from '@/components/PaginaTexto';
import { CONTACTO } from '../site';

export const metadata: Metadata = {
  title: 'Ayuda',
  description:
    'Encuentra tus boletos, transfiere un acceso, revisa un pago y entra al evento con tu QR. Ayuda para quien compra en ExperienceBT.',
  alternates: { canonical: '/ayuda' },
};

export default function AyudaPage() {
  return (
    <PaginaTexto
      etiqueta="Ayuda"
      titulo="Tus boletos, sin vueltas"
      entrada="Lo que más nos preguntan antes, durante y después de comprar."
      secciones={[
        {
          id: 'encontrar',
          titulo: 'No encuentro mis boletos',
          texto: (
            <>
              <p>
                Llegan al correo con el que compraste. Busca un mensaje con el botón «Ver mis boletos», también en
                la carpeta de no deseados.
              </p>
              <p>
                Si no aparece, abre la app, entra a <strong>Mis boletos</strong> y toca{' '}
                <strong>Recuperar mis boletos</strong>. Escribe el correo de la compra y te reenviamos el enlace. No
                necesitas una cuenta.
              </p>
            </>
          ),
        },
        {
          id: 'entrar',
          titulo: 'Entrar al evento',
          texto: (
            <>
              <p>
                Abre tu boleto en el teléfono y muestra el QR en la puerta. El código cambia cada 15 segundos, por eso
                una captura de pantalla no sirve.
              </p>
              <p>Ábrelo una vez con internet antes de salir de casa. Después funciona aunque no haya señal.</p>
            </>
          ),
        },
        {
          id: 'pago',
          titulo: 'Pagué y no veo la compra',
          texto: (
            <>
              <p>
                El banco puede tardar unos minutos en confirmar. Mientras tanto la compra aparece como pendiente en{' '}
                <strong>Mis boletos</strong>. No pagues otra vez.
              </p>
              <p>
                Si pasó más de media hora, escríbenos con el folio de la compra (empieza con EBT) y el correo que
                usaste.
              </p>
            </>
          ),
        },
        {
          id: 'transferir',
          titulo: 'Enviar un boleto a alguien',
          texto: (
            <p>
              Entra con tu cuenta, abre el boleto y toca <strong>Transferir</strong>. La otra persona lo recibe en su
              correo y el tuyo deja de funcionar. Algunos eventos no permiten transferir; si es el caso, lo dice la
              página del evento.
            </p>
          ),
        },
        {
          id: 'reembolsos',
          titulo: 'Cambios, cancelaciones y reembolsos',
          texto: (
            <p>
              Cada evento dice antes de pagar si acepta reembolsos. Cuando procede, se devuelve todo menos el cargo por
              servicio. Si el evento se cancela, o se te cobró y no recibiste tu boleto, se devuelve el 100 %. Si un
              evento se cancela o cambia de fecha, te avisamos al correo de tu compra.
            </p>
          ),
        },
        {
          id: 'cuenta',
          titulo: 'Eliminar mi cuenta',
          texto: (
            <p>
              En la app, abre <strong>Cuenta</strong>, luego <strong>Privacidad y sesión</strong> y toca{' '}
              <strong>Eliminar mi cuenta</strong>. Los boletos guardados en ese teléfono siguen abriendo. Más detalles en{' '}
              <Link href="/privacidad">Privacidad</Link>.
            </p>
          ),
        },
        {
          id: 'escribir',
          titulo: 'Hablar con alguien',
          texto: (
            <p>
              Escríbenos a <a href={`mailto:${CONTACTO.correo}`}>{CONTACTO.correo}</a>, por{' '}
              <a href={CONTACTO.whatsapp} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>{' '}
              o llama al <a href={`tel:${CONTACTO.telefonoE164}`}>{CONTACTO.telefono}</a>. Ten a la mano el folio de tu
              compra.
            </p>
          ),
        },
      ]}
    />
  );
}
