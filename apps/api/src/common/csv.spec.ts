import { csvCell, csvRow } from './csv';

describe('csvCell', () => {
  it('neutraliza fórmulas', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('deja intacto el texto normal y los números', () => {
    expect(csvRow(['Concierto, gala', 12.5, null])).toBe('"Concierto, gala",12.5,');
  });
});
