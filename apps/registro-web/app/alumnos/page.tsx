import { redirect } from 'next/navigation';

/** Legacy URL — redirects to the Estudiante registration wizard. */
export default function AlumnosPage() {
  redirect('/estudiantes');
}
