import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptState {
  failures: number;
  blockedUntil: number;
  lastFailure: number;
}

/** Fallos permitidos antes de esperar: por correo+IP y por cuenta en todas las IP. */
const PER_IP_FREE_ATTEMPTS = 5;
const PER_ACCOUNT_FREE_ATTEMPTS = 20;

@Injectable()
export class LoginProtectionService {
  private readonly attempts = new Map<string, AttemptState>();
  private readonly maximumEntries = 20_000;

  assertAllowed(email: string, ipAddress: string): void {
    this.assertKey(this.key(email, ipAddress));
    // La misma cuenta atacada desde muchas IP también se frena.
    this.assertKey(this.accountKey(email));
  }

  private assertKey(key: string): void {
    const state = this.attempts.get(key);
    if (!state) return;
    const now = Date.now();
    if (now - state.lastFailure > 24 * 60 * 60 * 1000) {
      this.attempts.delete(key);
      return;
    }
    if (state.blockedUntil > now) {
      throw new HttpException(
        {
          statusCode: 429,
          message: 'Too many failed attempts. Try again later.',
          retryAfterSeconds: Math.ceil((state.blockedUntil - now) / 1000),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  recordFailure(email: string, ipAddress: string): void {
    this.prune();
    this.bump(this.key(email, ipAddress), PER_IP_FREE_ATTEMPTS);
    this.bump(this.accountKey(email), PER_ACCOUNT_FREE_ATTEMPTS);
  }

  private bump(key: string, freeAttempts: number): void {
    const previous = this.attempts.get(key);
    const failures = (previous?.failures ?? 0) + 1;
    const penaltySeconds =
      failures < freeAttempts
        ? 0
        : Math.min(15 * 60, 30 * 2 ** Math.min(failures - freeAttempts, 5));
    this.attempts.set(key, {
      failures,
      blockedUntil: Date.now() + penaltySeconds * 1000,
      lastFailure: Date.now(),
    });
  }

  recordSuccess(email: string, ipAddress: string): void {
    this.attempts.delete(this.key(email, ipAddress));
    this.attempts.delete(this.accountKey(email));
  }

  private accountKey(email: string): string {
    return `${email.trim().toLowerCase()}:*`;
  }

  private key(email: string, ipAddress: string): string {
    return `${email.trim().toLowerCase()}:${ipAddress}`;
  }

  private prune(): void {
    if (this.attempts.size < this.maximumEntries) return;
    const oldest = [...this.attempts.entries()].sort(
      (left, right) => left[1].lastFailure - right[1].lastFailure,
    );
    for (const [key] of oldest.slice(0, Math.ceil(this.maximumEntries / 10))) {
      this.attempts.delete(key);
    }
  }
}
