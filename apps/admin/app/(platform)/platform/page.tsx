import { redirect } from 'next/navigation';

/** La portada vieja de tarjetas: ahora es «Módulos». */
export default function Page() {
  redirect('/modulos');
}
