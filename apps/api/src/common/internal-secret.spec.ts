import { internalSecretMatches } from './internal-secret';

describe('internalSecretMatches', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('acepta solo la llave exacta', () => {
    process.env.INTERNAL_API_SECRET = 'k'.repeat(40);
    expect(internalSecretMatches('k'.repeat(40))).toBe(true);
    expect(internalSecretMatches('k'.repeat(39))).toBe(false);
    expect(internalSecretMatches(undefined)).toBe(false);
  });

  it('nunca acepta la llave de ejemplo del repositorio', () => {
    process.env.INTERNAL_API_SECRET = 'REPLACE_ME_local_dev_internal_api_secret';
    expect(internalSecretMatches('REPLACE_ME_local_dev_internal_api_secret')).toBe(false);
  });
});
