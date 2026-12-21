import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createClient, RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: RedisClientType;
  private lastErrorAt = 0;

  constructor() {
    this.client = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });
    // Sin quien lo escuche, un corte de Redis lanza la excepción y apaga la API entera. El cliente reconecta solo.
    this.client.on('error', (error: Error) => {
      const now = Date.now();
      if (now - this.lastErrorAt < 60_000) return;
      this.lastErrorAt = now;
      console.warn(`Redis: ${error.message || error.name}`);
    });
    void this.client.connect().catch(() => {
      console.warn('Redis not available — holds will use DB only');
    });
  }

  get isReady(): boolean {
    return this.client.isReady;
  }

  async setHold(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (!this.client.isReady) return false;
    const result = await this.client.set(key, value, { NX: true, EX: ttlSeconds });
    return result === 'OK';
  }

  async del(key: string): Promise<void> {
    if (this.client.isReady) await this.client.del(key);
  }

  async get(key: string): Promise<string | null> {
    if (!this.client.isReady) return null;
    return this.client.get(key);
  }

  /** Script Lua atómico (fila virtual). Devuelve null si Redis no está disponible. */
  async eval(script: string, keys: string[], args: string[]): Promise<unknown> {
    if (!this.client.isReady) return null;
    return this.client.eval(script, { keys, arguments: args });
  }

  onModuleDestroy() {
    void this.client.quit();
  }
}


