import { inferScene } from '@boletera/shared';

describe('inferScene', () => {
  it.each([
    ['Noche de Rock de Prueba 2027', 'Un escenario enorme bajo las luces', 'concierto'],
    ['Festival de Prueba IA 2027', 'Una tarde de fiesta en familia para niños y grandes', 'concierto'],
    ['Show de Payasos Chispitas', 'Dos funciones en el escenario', 'circo'],
    ['Feria de Puebla 2027', 'Conciertos, comida y juegos mecánicos', 'feria'],
    ['Cena de Año Nuevo', 'Banda en vivo', 'gala'],
    ['Aniversario', '', 'fiesta'],
  ])('%s → %s', (name, detail, scene) => {
    expect(inferScene(name, detail)).toBe(scene);
  });
});
