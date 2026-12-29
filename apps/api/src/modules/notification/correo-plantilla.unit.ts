import { aTexto, boton, colorBoton, datos, fechaEvento, resumenBoletos } from './correo-plantilla';

describe('correo-plantilla', () => {
  it('la fecha sale en la hora del evento y la madrugada cuenta como el día anterior', () => {
    // Feria: 22 abr 10:00 a 10 may 02:00, hora de Puebla.
    expect(fechaEvento('2027-04-22T16:00:00Z', '2027-05-10T08:00:00Z')).toBe('Del 22 de abril al 9 de mayo de 2027');
    // Concierto que acaba a la 1 a. m.: un solo día.
    expect(fechaEvento('2027-09-18T02:00:00Z', '2027-09-18T07:00:00Z')).toMatch(
      /^Viernes 17 de septiembre de 2027, 0?8:00\sp\.\s?m\.$/,
    );
    expect(fechaEvento('2027-09-18T02:00:00Z', null, 'America/Cancun')).toMatch(/0?9:00\sp/);
    expect(fechaEvento(null)).toBe('');
  });

  it('el botón solo usa un color que se lea con letra blanca', () => {
    expect(colorBoton('#ffb700', '#b80c09')).toBe('#b80c09');
    expect(colorBoton('#ffb700', null)).toBe('#171717');
    expect(colorBoton('red;x', undefined)).toBe('#171717');
  });

  it('agrupa por zona y nombra los asientos', () => {
    expect(
      resumenBoletos([
        { section: 'General' },
        { section: 'General' },
        { section: 'VIP', row: 'A', seatNumber: '3' },
      ]),
    ).toEqual(['2 × General', '1 × VIP (asiento A-3)']);
  });

  it('escapa los datos y la versión en texto conserva el enlace', () => {
    expect(datos([['Dónde', '<b>x</b>'], ['Nada', '']])).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(datos([['Nada', null]])).toBe('');
    expect(aTexto(boton('Ver', 'https://a.mx/o?a=1&b=2'))).toBe('Ver: https://a.mx/o?a=1&b=2');
  });
});
