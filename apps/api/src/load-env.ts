import { config } from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';

/**
 * Load .env before Prisma/Nest bootstrap (monorepo: api folder + repo root).
 */
export function loadEnvFiles() {
  const candidates = [
    resolve(process.cwd(), '.env.local'),
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(__dirname, '../.env'),
    resolve(__dirname, '../../.env'),
    resolve(__dirname, '../../../.env'),
  ];

  // Production containers inject DATABASE_URL/etc via Compose. Never let a
  // baked .env.local (smoke leftovers) override those. Locally, files win so
  // a stale user/machine env does not pin the wrong Postgres port.
  // Clean API images also strip .env* in docker/api.Dockerfile — no VPS
  // entrypoint-clean overlay needed after rebuild (docs/DEPLOY-ITERATE.md).
  const override = process.env.NODE_ENV !== 'production';

  const loaded: string[] = [];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const result = config({ path: file, override });
    if (!result.error) loaded.push(file);
  }

  if (!process.env.DATABASE_URL && existsSync(resolve(process.cwd(), '../../.env.example'))) {
    config({ path: resolve(process.cwd(), '../../.env.example'), override: false });
  }

  return loaded;
}

loadEnvFiles();
