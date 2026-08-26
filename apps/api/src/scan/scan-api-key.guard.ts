import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

/**
 * When `SCAN_API_KEY` is set, every ScanController route requires header `x-scan-key`.
 * When unset/empty, the guard is a no-op (open scan — network-restrict in that case).
 */
@Injectable()
export class ScanApiKeyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = (this.config.get<string>('SCAN_API_KEY') ?? '').trim();
    if (!expected) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const provided = String(req.headers['x-scan-key'] ?? '');
    if (!keysMatch(provided, expected)) {
      throw new UnauthorizedException('Invalid or missing x-scan-key');
    }
    return true;
  }
}

function keysMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
