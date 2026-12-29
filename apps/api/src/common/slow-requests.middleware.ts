import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const SLOW_MS = 1_000;
const logger = new Logger('Lento');

/** La ruta sin los valores de la consulta: ahí viajan llaves de boletos, correos y nombres. */
export function loggedPath(url: string): string {
  const [path, query] = url.split('?', 2);
  if (!query) return path;
  return `${path}?${[...new Set(new URLSearchParams(query).keys())].join('&')}`;
}

/** Deja en el registro lo que tardó más de un segundo; las conexiones que se quedan abiertas no cuentan. */
export function slowRequests(req: Request, res: Response, next: NextFunction): void {
  const started = process.hrtime.bigint();
  res.once('finish', () => {
    const ms = Number((process.hrtime.bigint() - started) / 1_000_000n);
    if (ms < SLOW_MS || String(res.getHeader('content-type') ?? '').startsWith('text/event-stream')) return;
    logger.warn(JSON.stringify({ ms, status: res.statusCode, method: req.method, path: loggedPath(req.originalUrl) }));
  });
  next();
}
