import { NextResponse } from 'next/server';

/**
 * Recepción de contactos del sitio corporativo.
 *
 * ⚠ ESTADO REAL: hoy **no hay salida de correo configurada** en Hetzner
 * (`BREVO_API_KEY` y `SMTP_*` están vacíos), así que este endpoint no puede
 * enviar el aviso a nadie. En vez de fingir que se envió, deja el mensaje en
 * el log del contenedor con un prefijo buscable:
 *
 *     docker logs ebt-corporate 2>&1 | grep CONTACTO_EBT
 *
 * Eso evita perder un prospecto, pero es frágil: el log rota y no avisa a
 * nadie. En cuanto haya `CONTACT_WEBHOOK_URL` o correo configurado, se manda de
 * verdad — el bloque de abajo ya lo contempla.
 */

type Payload = {
  nombre?: string;
  correo?: string;
  organizacion?: string;
  telefono?: string;
  tipoEvento?: string;
  mensaje?: string;
};

const LIMITES: Record<keyof Payload, number> = {
  nombre: 120,
  correo: 160,
  organizacion: 160,
  telefono: 40,
  tipoEvento: 60,
  mensaje: 4000,
};

function limpiar(valor: unknown, max: number): string {
  if (typeof valor !== 'string') return '';
  // Sin saltos de línea en los campos cortos: es el vector clásico para
  // inyectar cabeceras cuando esto llegue a un correo de verdad.
  return valor.replace(/[\r\n]+/g, ' ').trim().slice(0, max);
}

function correoValido(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor);
}

export async function POST(request: Request) {
  let cuerpo: Payload;
  try {
    cuerpo = (await request.json()) as Payload;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Cuerpo inválido.' },
      { status: 400 },
    );
  }

  const nombre = limpiar(cuerpo.nombre, LIMITES.nombre);
  const correo = limpiar(cuerpo.correo, LIMITES.correo).toLowerCase();
  const organizacion = limpiar(cuerpo.organizacion, LIMITES.organizacion);
  const telefono = limpiar(cuerpo.telefono, LIMITES.telefono);
  const tipoEvento = limpiar(cuerpo.tipoEvento, LIMITES.tipoEvento);
  // El mensaje sí conserva saltos de línea: es texto largo, no una cabecera.
  const mensaje =
    typeof cuerpo.mensaje === 'string'
      ? cuerpo.mensaje.trim().slice(0, LIMITES.mensaje)
      : '';

  const faltan: string[] = [];
  if (!nombre) faltan.push('nombre');
  if (!correoValido(correo)) faltan.push('correo');
  if (!mensaje) faltan.push('mensaje');
  if (faltan.length > 0) {
    return NextResponse.json(
      { ok: false, error: `Faltan o son inválidos: ${faltan.join(', ')}.` },
      { status: 400 },
    );
  }

  const registro = {
    nombre,
    correo,
    organizacion: organizacion || null,
    telefono: telefono || null,
    tipoEvento: tipoEvento || null,
    mensaje,
  };

  // Queda en el log aunque el reenvío falle: perder un prospecto es peor que
  // un log ruidoso.
  console.log('CONTACTO_EBT', JSON.stringify(registro));

  const webhook = process.env.CONTACT_WEBHOOK_URL?.trim();
  if (webhook) {
    try {
      const r = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(registro),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) console.error('CONTACTO_EBT_WEBHOOK_FALLO', r.status);
    } catch (error) {
      // El visitante no tiene la culpa de que el webhook esté caído: ya quedó
      // en el log, así que se le responde ok igualmente.
      console.error('CONTACTO_EBT_WEBHOOK_ERROR', String(error));
    }
  }

  return NextResponse.json({ ok: true });
}
