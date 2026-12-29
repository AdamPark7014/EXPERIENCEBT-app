import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { enEspanol } from './mensajes-es';
import { distinctMessages } from './validacion-es';
import { loggedPath } from './slow-requests.middleware';

/**
 * Catches everything Nest's default handler would otherwise leak straight to
 * the client (stack traces, Prisma error internals, etc.) and returns a
 * consistent { statusCode, message } shape instead. Known HttpExceptions
 * keep their own status/message; anything else becomes a generic 500 with
 * the real error logged server-side only.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const suppliedCorrelationId = request.headers['x-correlation-id'];
    const correlationId =
      typeof suppliedCorrelationId === 'string' &&
      /^[a-zA-Z0-9._-]{8,128}$/.test(suppliedCorrelationId)
        ? suppliedCorrelationId
        : randomUUID();
    response.setHeader('X-Correlation-Id', correlationId);

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message = this.publicMessage(body, status);
      this.log(exception, request, correlationId, status);
      const code = this.publicCode(body, status);
      response
        .status(status)
        .json(code ? { statusCode: status, message, code, correlationId } : { statusCode: status, message, correlationId });
      return;
    }

    // El lector del cuerpo corta lo que pasa del límite antes de llegar a Nest: no es un error del servidor.
    if ((exception as { type?: unknown } | null)?.type === 'entity.too.large') {
      this.log(exception, request, correlationId, HttpStatus.PAYLOAD_TOO_LARGE);
      response.status(HttpStatus.PAYLOAD_TOO_LARGE).json({
        statusCode: HttpStatus.PAYLOAD_TOO_LARGE,
        message: 'Lo que enviaste pesa demasiado. Usa un archivo más ligero e intenta de nuevo.',
        code: 'PAYLOAD_TOO_LARGE',
        correlationId,
      });
      return;
    }

    this.log(exception, request, correlationId, HttpStatus.INTERNAL_SERVER_ERROR);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      correlationId,
    });
  }

  /** Machine-readable error code (e.g. QUEUE_REQUIRED) so clients can react; only safe constants pass. */
  private publicCode(body: string | object, status: number): string | undefined {
    if (status >= 500 || typeof body !== 'object' || body === null) return undefined;
    const code = (body as { code?: unknown }).code;
    return typeof code === 'string' && /^[A-Z][A-Z0-9_]{2,47}$/.test(code) ? code : undefined;
  }

  private publicMessage(body: string | object, status: number): string | string[] {
    if (status >= 500) return 'Internal server error';
    if (typeof body === 'string') return enEspanol(body);
    if ('message' in body) {
      const message = (body as { message?: unknown }).message;
      if (typeof message === 'string') return enEspanol(message);
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
        return distinctMessages(message.map(enEspanol));
      }
    }
    return 'Request failed';
  }

  private log(
    exception: unknown,
    request: Request,
    correlationId: string,
    status: number,
  ): void {
    const entry = { correlationId, status, method: request.method, path: loggedPath(request.originalUrl) };
    // Un 401 o un 404 esperado no es una falla: con pila y como error tapaba los de verdad.
    if (status < 500) {
      this.logger.warn(JSON.stringify({ ...entry, detail: exception instanceof HttpException ? this.publicMessage(exception.getResponse(), status) : String(exception) }));
      return;
    }
    const detail = exception instanceof Error ? exception.stack ?? exception.message : String(exception);
    this.logger.error(JSON.stringify({ ...entry, detail }));
  }
}
