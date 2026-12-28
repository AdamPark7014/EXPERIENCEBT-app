import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import type { AuthenticatedUser } from '../modules/auth/auth.types';

interface Bucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class AntiAbuseInterceptor implements NestInterceptor {
  private readonly buckets = new Map<string, Bucket>();
  private readonly maximumBuckets = 50_000;

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser }
    >();
    const policy = this.policy(request);
    const recovery = policy?.name === 'password-recovery' ? this.email(request) : undefined;
    if (recovery) this.consume(`password-recovery:email:${recovery}`, 3, 15 * 60_000);
    if (policy) {
      const ip = request.ip ?? request.socket.remoteAddress ?? 'unknown';
      this.consume(`${policy.name}:ip:${ip}`, policy.ipLimit ?? policy.limit, policy.ttl);
      if (request.user?.sub) {
        this.consume(`${policy.name}:user:${request.user.sub}`, policy.limit, policy.ttl);
      }
    }
    return next.handle();
  }

  private policy(request: Request): { name: string; limit: number; ipLimit?: number; ttl: number } | undefined {
    const path = request.path.toLowerCase();
    // Los cajeros de un recinto y los compradores de una red celular salen por la misma dirección. Adivinar la
    // contraseña de una cuenta lo frena LoginProtectionService, por correo.
    if (path.includes('/auth/login')) return { name: 'login', limit: 60, ttl: 60_000 };
    if (path.includes('/auth/forgot-password')) {
      return { name: 'password-recovery', limit: 15, ttl: 15 * 60_000 };
    }
    // La configuración pública de pago (qué pasarela, llave pública) solo se lee al abrir el pago: no cuenta
    // como intento de cobro; si contara, recargar el pago unas veces dejaba al comprador sin pasarela (429).
    if (request.method === 'GET' && path.endsWith('/payments/config')) return undefined;
    // Los avisos de la pasarela llegan todos desde sus pocas direcciones: con el límite de un comprador, al abrir una
    // venta se rechazaba el aviso 21 y esos boletos esperaban a la conciliación. El aviso se comprueba con la pasarela.
    if (/\/payments\/webhooks\//.test(path)) return { name: 'webhook', limit: 1_200, ttl: 60_000 };
    // Devolver un evento cancelado son dos llamadas por compra y siempre las hace alguien con sesión.
    if (path.includes('/refund') && request.user?.sub) return { name: 'refund', limit: 120, ttl: 60_000 };
    if (path.includes('/payment') || path.includes('/refund')) {
      // Muchos teléfonos salen por la misma dirección (red celular, wifi del recinto): la IP aguanta más que la persona.
      // Al abrir una venta grande, con 60 por minuto los compradores de una misma compañía se quedaban sin poder pagar.
      return { name: 'payment', limit: 20, ipLimit: 600, ttl: 60_000 };
    }
    return undefined;
  }

  private email(request: Request): string | undefined {
    const email = (request.body as { email?: unknown } | undefined)?.email;
    return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : undefined;
  }

  private consume(key: string, limit: number, ttl: number): void {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.prune();
      this.buckets.set(key, { count: 1, resetAt: now + ttl });
      return;
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      throw new HttpException(
        {
          statusCode: 429,
          message: 'Rate limit exceeded',
          retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private prune(): void {
    if (this.buckets.size < this.maximumBuckets) return;
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
    if (this.buckets.size >= this.maximumBuckets) {
      const first = this.buckets.keys().next();
      if (!first.done) this.buckets.delete(first.value);
    }
  }
}
