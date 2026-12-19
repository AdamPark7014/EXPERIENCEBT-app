import { esc } from './notification.processor';

describe('esc', () => {
  it('neutraliza HTML de usuario en correos', () => {
    expect(esc('<a href="https://malo">Paga aquí</a>')).toBe(
      '&lt;a href=&quot;https://malo&quot;&gt;Paga aquí&lt;/a&gt;',
    );
    expect(esc(undefined)).toBe('');
  });
});
