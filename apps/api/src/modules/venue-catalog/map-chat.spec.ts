import { generateFromPlan, listZones, mapCapacity } from '@boletera/venue-engine';
import { askMapChange, toZoneOps } from './map-chat';
import { distinctColors, newPlanNotes } from './venue-catalog.service';
import { capacityFromNotes } from '../ai-studio/map/map-studio.service';

describe('chat del plano', () => {
  it('descarta lo que no es un cambio conocido y acota lo demás', () => {
    expect(
      toZoneOps([
        { op: 'borrar-todo', zone: 'VIP' },
        null,
        { op: 'capacity', zone: ' VIP ', capacity: 300.4 },
        { op: 'remove', zone: '' },
        { op: 'add', name: 'Palcos', capacity: 80, seated: true, place: 'arriba', color: 'rojo' },
      ]),
    ).toEqual([
      { op: 'capacity', zone: 'VIP', capacity: 300 },
      { op: 'add', name: 'Palcos', capacity: 80, seated: true, place: 'atras' },
    ]);
    expect(toZoneOps('x')).toEqual([]);
  });

  it('manda las zonas actuales y la conversación', async () => {
    const json = jest.fn().mockResolvedValue({ reply: 'Dejo la VIP en 300 lugares.', ops: [{ op: 'capacity', zone: 'VIP', capacity: 300 }] });
    const got = await askMapChange({ json } as never, {
      name: 'Teatro',
      capacity: 500,
      zones: [{ slug: 'vip', name: 'VIP', kind: 'seated', capacity: 500, color: '#112233', level: 0 }],
      message: 'la VIP son 300',
      history: [{ role: 'user', text: 'hola' }],
    });
    expect(got.ops).toHaveLength(1);
    expect(json.mock.calls[0][0].user).toContain('- VIP | 500 | butacas | #112233');
    expect(json.mock.calls[0][0].user).toContain('Persona: hola');
  });

  it('las zonas de antes no se confunden con el aforo que escribe la persona', () => {
    const box: [number, number][] = [[100, 200], [900, 200], [900, 800], [100, 800]];
    const map = generateFromPlan({
      capacity: 300, faithful: true, stage: { x: 300, y: 20, width: 400, height: 80 },
      zones: [{ name: 'Butacas', seated: true, capacity: 300, points: box }],
    });
    expect(capacityFromNotes(newPlanNotes('', map))).toBeNull();
    expect(capacityFromNotes(newPlanNotes('aforo 5,200', map))).toBe(5200);
  });

  it('un dibujo de un solo color deja cada zona con el suyo; si ya hay varios, no toca nada', () => {
    const left: [number, number][] = [[100, 200], [450, 200], [450, 800], [100, 800]];
    const right: [number, number][] = [[550, 200], [900, 200], [900, 800], [550, 800]];
    const make = (b: string) =>
      generateFromPlan({
        capacity: 300, faithful: true, stage: { x: 300, y: 20, width: 400, height: 80 },
        zones: [
          { name: 'A', seated: true, capacity: 150, points: left, color: '#ff8800' },
          { name: 'B', seated: true, capacity: 150, points: right, color: b },
        ],
      });
    const same = distinctColors(make('#ff8800'));
    expect(new Set(listZones(same).map((z) => z.color)).size).toBe(2);
    expect(mapCapacity(same)).toBe(300);
    const varied = make('#0088ff');
    expect(distinctColors(varied)).toBe(varied);
  });
});
