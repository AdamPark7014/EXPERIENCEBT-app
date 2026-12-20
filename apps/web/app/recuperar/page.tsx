import type { Metadata } from 'next';
import { RecoverForm } from './recover-form';

export const metadata: Metadata = {
  title: 'Recuperar mis boletos',
  description: 'Te reenviamos el enlace «Ver mis boletos» de cada compra hecha con tu correo.',
  robots: { index: false },
};

export default function RecuperarPage() {
  return <RecoverForm />;
}
