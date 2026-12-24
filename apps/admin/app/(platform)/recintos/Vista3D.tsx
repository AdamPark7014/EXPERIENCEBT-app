'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@boletera/ui';
import { sectionZoneKey } from '@boletera/shared';
import type { CatalogDetail } from '@/lib/queries/venue-catalog';
import styles from './recintos.module.scss';

/** El mismo archivo que llevan las apps (packages/venue-stage/embed): lo que se ve aquí es lo que ve quien compra. */
const ESCENA = '/recinto3d.html';

type Escena = Window & {
  recinto?: {
    cargar: (e: unknown) => void;
    ver: (oferta: string | null) => void;
    girar: (sentido: number) => void;
    acercar: (factor: number) => void;
  };
  RecintoApp?: { aviso: (m: string) => void };
};

/** El recinto en 3D: se gira, se acerca y se prueba la vista desde cada zona. */
export function Vista3D({ nombre, vista }: { nombre: string; vista: NonNullable<CatalogDetail['vista3D']> }) {
  const marco = useRef<HTMLIFrameElement>(null);
  const [estado, setEstado] = useState<'armando' | 'listo' | 'error'>('armando');
  const [zona, setZona] = useState<string | null>(null);
  const zonas = [...new Map(vista.mapData.sections.map((s) => [sectionZoneKey(s.slug), s.name])).entries()];

  const cargar = useCallback(() => {
    const w = marco.current?.contentWindow as Escena | null | undefined;
    if (!w) return;
    // El archivo avisa por aquí, igual que en las apps.
    w.RecintoApp = {
      aviso: (m) => {
        const a = JSON.parse(m) as { t: string; oferta?: string };
        if (a.t === 'listo') setEstado('listo');
        if (a.t === 'error') setEstado('error');
        if (a.t === 'zona' && a.oferta) setZona(a.oferta);
      },
    };
    if (!w.recinto) return setEstado('error');
    setEstado('armando');
    setZona(null);
    const llaves = [...new Map(vista.mapData.sections.map((s) => [sectionZoneKey(s.slug), s])).entries()];
    w.recinto.cargar({
      mapa: vista.mapData,
      ofertas: llaves.map(([id, s]) => ({ id, zone: id, name: s.name, basePrice: '0', remainingQuantity: 1 })),
      acento: vista.mapData.venue?.plantilla?.colores[0] ?? null,
      nombre,
      cartel: null,
    });
  }, [nombre, vista.mapData]);

  const abierto = useRef(false);
  useEffect(() => {
    if (abierto.current) cargar();
  }, [cargar]);
  useEffect(() => {
    if (abierto.current) (marco.current?.contentWindow as Escena | null)?.recinto?.ver(zona);
  }, [zona]);

  const mando = (f: (r: NonNullable<Escena['recinto']>) => void) => () => {
    const r = (marco.current?.contentWindow as Escena | null)?.recinto;
    if (r) f(r);
  };

  return (
    <div className={styles.vista3D}>
      <div className={styles.tres}>
        <iframe
          ref={marco}
          src={ESCENA}
          title={`${nombre} en 3D`}
          onLoad={() => {
            abierto.current = true;
            cargar();
          }}
        />
        {estado === 'listo' ? null : (
          <p role="status">{estado === 'error' ? 'Este equipo no pudo abrir el 3D. Prueba en otro navegador.' : 'Armando el recinto en 3D…'}</p>
        )}
      </div>
      <div className={styles.mandos}>
        <Button variant="outline" size="sm" aria-label="Girar a la izquierda" onClick={mando((r) => r.girar(-1))}>
          ⟲
        </Button>
        <Button variant="outline" size="sm" aria-label="Girar a la derecha" onClick={mando((r) => r.girar(1))}>
          ⟳
        </Button>
        <Button variant="outline" size="sm" aria-label="Acercar" onClick={mando((r) => r.acercar(0.75))}>
          +
        </Button>
        <Button variant="outline" size="sm" aria-label="Alejar" onClick={mando((r) => r.acercar(1.33))}>
          −
        </Button>
      </div>
      <div className={styles.mandos} role="group" aria-label="Ver desde">
        <Button variant={zona ? 'outline' : 'primary'} size="sm" aria-pressed={!zona} onClick={() => setZona(null)}>
          Todo el recinto
        </Button>
        {zonas.map(([k, n]) => (
          <Button key={k} variant={zona === k ? 'primary' : 'outline'} size="sm" aria-pressed={zona === k} onClick={() => setZona(k)}>
            {n}
          </Button>
        ))}
      </div>
      {vista.uso ? (
        <p className={styles.hint}>
          Armarlo gastó {(vista.uso.entrada + vista.uso.salida).toLocaleString('es-MX')} tokens (US${vista.uso.usd.toFixed(4)}).
        </p>
      ) : null}
    </div>
  );
}
