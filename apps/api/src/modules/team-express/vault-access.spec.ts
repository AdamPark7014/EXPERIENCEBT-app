import { canManageTeam, canSeeTeam, checkVaultPass, issueVaultPass, stationPassword, VAULT_MINUTES } from './vault-access';

const SECRET = 'secreto-de-prueba-0123456789abcdef';

describe('bóveda: quién entra', () => {
  it('administran ExperienceBT y la dirección del cliente; supervisión solo ve la lista', () => {
    expect(canManageTeam('ebt')).toBe(true);
    expect(canManageTeam('direccion')).toBe(true);
    expect(canManageTeam('supervision')).toBe(false);
    expect(canManageTeam('campo')).toBe(false);
    expect(canSeeTeam('supervision')).toBe(true);
    expect(canSeeTeam('campo')).toBe(false);
    expect(canSeeTeam('ninguno')).toBe(false);
  });
});

describe('bóveda: pase de 10 minutos', () => {
  const now = 1_800_000_000_000;

  it('abre para la misma persona y el mismo evento dentro del plazo', () => {
    const { pass, expiresAt } = issueVaultPass('u1', 'e1', SECRET, now);
    expect(expiresAt.getTime()).toBe(now + VAULT_MINUTES * 60_000);
    expect(checkVaultPass(pass, 'u1', 'e1', SECRET, now + 9 * 60_000)).toBe(true);
  });

  it('no abre vencido, para otra persona, otro evento, otra llave ni alterado', () => {
    const { pass } = issueVaultPass('u1', 'e1', SECRET, now);
    expect(checkVaultPass(pass, 'u1', 'e1', SECRET, now + 10 * 60_000 + 1)).toBe(false);
    expect(checkVaultPass(pass, 'u2', 'e1', SECRET, now)).toBe(false);
    expect(checkVaultPass(pass, 'u1', 'e2', SECRET, now)).toBe(false);
    expect(checkVaultPass(pass, 'u1', 'e1', 'otra-llave-0123456789abcdef0123', now)).toBe(false);
    const [exp, mac] = pass.split('.');
    expect(checkVaultPass(`${Number(exp) + 60_000}.${mac}`, 'u1', 'e1', SECRET, now)).toBe(false);
    expect(checkVaultPass('', 'u1', 'e1', SECRET, now)).toBe(false);
    expect(checkVaultPass('basura', 'u1', 'e1', SECRET, now)).toBe(false);
  });

  it('rechaza un pase con plazo más largo que el permitido', () => {
    const { pass } = issueVaultPass('u1', 'e1', SECRET, now + 60 * 60_000);
    expect(checkVaultPass(pass, 'u1', 'e1', SECRET, now)).toBe(false);
  });
});

describe('contraseña de estación', () => {
  it('tiene tres grupos de cuatro sin caracteres que se confunden', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = stationPassword();
      expect(p).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
      expect(p).not.toMatch(/[01ilo]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });
});
