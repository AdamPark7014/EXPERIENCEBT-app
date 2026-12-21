import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { configureTextBuilder } from 'troika-three-text';
import { readSeatMap, saleZonesFromMap, type SaleZone, type SaleZoneOffer, type SeatMapData } from '@boletera/shared';
import { EventZoneStage } from '../src/EventZoneStage';
import type { Venue3DCameraHandle } from '../src/Venue3DViewer';
import { setStageFont } from '../src/theme';
import font from './font';

/**
 * El recinto 3D de la tienda dentro de las apps. Es la misma escena que la web, empaquetada en un solo archivo que
 * viaja en la app: no baja nada de internet, no cobra y no navega. Los botones, precios y la compra son de la app;
 * aquí solo se dibuja y se avisa qué zona tocó la persona.
 */

type Entrada = { mapa: unknown; ofertas: SaleZoneOffer[]; acento?: string | null; nombre?: string | null };
type Aviso =
  | { t: 'puente' }
  | { t: 'listo' }
  | { t: 'zona'; oferta: string }
  | { t: 'movio' }
  | { t: 'error'; motivo: string };

type Puente = {
  webkit?: { messageHandlers?: { recinto?: { postMessage: (m: string) => void } } };
  RecintoApp?: { aviso: (m: string) => void };
};

function avisar(a: Aviso) {
  const w = window as unknown as Puente;
  const m = JSON.stringify(a);
  w.webkit?.messageHandlers?.recinto?.postMessage(m);
  w.RecintoApp?.aviso(m);
}

// Sin hilos aparte: en la vista de la app no siempre se permiten y los rótulos son pocos.
configureTextBuilder({ useWorker: false });

type Escena = { map: SeatMapData; zones: SaleZone[]; acento: string | null; nombre: string | null };
type Vista = { zona: string | null; asiento: string | null };

const camara: { current: Venue3DCameraHandle | null } = { current: null };
let ponerEscena: (e: Escena) => void = () => {};
let ponerVista: (v: Vista) => void = () => {};
let zonas: SaleZone[] = [];

const api = {
  cargar(entrada: Entrada) {
    try {
      const map = readSeatMap(entrada.mapa);
      zonas = map ? saleZonesFromMap(map, entrada.ofertas ?? []) : [];
      if (!map || !zonas.length) return avisar({ t: 'error', motivo: 'sin-mapa' });
      ponerEscena({ map, zones: zonas, acento: entrada.acento ?? null, nombre: entrada.nombre ?? null });
    } catch (e) {
      avisar({ t: 'error', motivo: String((e as Error)?.message ?? e).slice(0, 200) });
    }
  },
  /** Sienta la cámara en una zona (por su oferta) o en una butaca; sin nada, regresa a la sala. */
  ver(oferta: string | null, asiento: string | null = null) {
    ponerVista({ zona: zonas.find((z) => z.offerId === oferta)?.zone ?? null, asiento });
  },
  girar: (sentido: number) => camara.current?.rotate((Math.PI / 8) * sentido),
  acercar: (factor: number) => camara.current?.zoom(factor),
  inicio() {
    camara.current?.reset();
    abrir();
  },
};
/** En el teléfono se abre un poco más lejos que en la web: así se ven todas las zonas con su nombre. */
const abrir = () => camara.current?.zoom(1.55);
(window as unknown as { recinto: typeof api }).recinto = api;

function Recinto() {
  const [escena, setEscena] = useState<Escena | null>(null);
  const [vista, setVista] = useState<Vista>({ zona: null, asiento: null });
  const ref = useRef<Venue3DCameraHandle | null>(null);
  ponerEscena = (e) => setEscena(e);
  ponerVista = setVista;

  useEffect(() => {
    if (!escena) return;
    let vivo = true;
    // Se avisa cuando ya hay algo pintado: la app quita su espera en ese momento, no antes.
    let cuadros = 0;
    const tic = () => {
      if (!vivo) return;
      // El mando de la cámara aparece cuando la escena ya montó (letra y materiales listos).
      camara.current = ref.current;
      if (!ref.current || ++cuadros < 4) return void requestAnimationFrame(tic);
      abrir();
      avisar({ t: 'listo' });
    };
    requestAnimationFrame(tic);
    return () => {
      vivo = false;
    };
  }, [escena]);

  if (!escena) return null;
  return (
    <EventZoneStage
      map={escena.map}
      zones={escena.zones}
      accent={escena.acento}
      sign={escena.nombre}
      className="escena"
      onPickZone={(z) => avisar({ t: 'zona', oferta: z.offerId })}
      viewFrom={vista.zona}
      viewSeat={vista.asiento}
      cameraRef={ref}
      onUserInteract={() => avisar({ t: 'movio' })}
    />
  );
}

window.addEventListener('error', (e) => avisar({ t: 'error', motivo: String(e.message).slice(0, 200) }));
document.addEventListener(
  'webglcontextlost',
  () => avisar({ t: 'error', motivo: 'webgl' }),
  true,
);

const prueba = document.createElement('canvas');
if (!(prueba.getContext('webgl2') || prueba.getContext('webgl'))) {
  avisar({ t: 'error', motivo: 'webgl' });
} else {
  setStageFont(font);
  flushSync(() => createRoot(document.getElementById('raiz')!).render(<Recinto />));
  avisar({ t: 'puente' });
}
