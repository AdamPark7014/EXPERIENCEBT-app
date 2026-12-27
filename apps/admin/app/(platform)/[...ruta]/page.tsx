import { notFound } from 'next/navigation';

/** Cualquier dirección que no exista, para que el aviso salga dentro del panel y con su menú. */
export default function UnknownPage(): never {
  notFound();
}
