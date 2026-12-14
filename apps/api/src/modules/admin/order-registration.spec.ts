import { registrationFromPosOps } from './order-registration';

describe('registrationFromPosOps', () => {
  it('devuelve los datos del registro en español y en orden fijo', () => {
    const fields = registrationFromPosOps({
      terminalId: 'T-1',
      cardAuthCode: '123456',
      registro: {
        empresa: 'Acme',
        tipo: 'Empresarios',
        sector: ['Tecnología', 'Salud'],
        altaEnSitio: true,
        impresiones: 2,
        otros: { 'Cómo se enteró': 'Facebook' },
      },
    });
    expect(fields).toEqual([
      { label: 'Tipo de registro', value: 'Empresarios' },
      { label: 'Empresa', value: 'Acme' },
      { label: 'Sector', value: 'Tecnología, Salud' },
      { label: 'Alta en el lugar', value: 'Sí' },
      { label: 'Gafetes impresos', value: '2' },
      { label: 'Cómo se enteró', value: 'Facebook' },
    ]);
  });

  it('no enseña nada fuera del registro ni campos vacíos', () => {
    expect(registrationFromPosOps({ terminalId: 'T-1', cardLast4: '4242' })).toEqual([]);
    expect(registrationFromPosOps(null)).toEqual([]);
    expect(registrationFromPosOps({ registro: { empresa: '  ', sector: [], password: 'x' } })).toEqual([]);
  });
});
