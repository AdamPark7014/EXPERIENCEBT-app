# `@boletera/venue-stage`

Escena 3D del recinto para la **tienda**: el comprador ve el lugar del evento (escenario, pantallas,
gente en las zonas de pie, butacas del color de cada zona) y al tocar una zona va a comprar esa zona.

- **Origen:** visor 3D de Black Ticket (`packages/venue-3d` del repo propio `AdamPark7014/BOLETERA-app`,
  `main` del 13-12-2026), copiado y adaptado a ExperienceBT el 14-12-2026.
- **Cambios contra el original:** paleta sin dorado (negros neutros y plata), acento y letrero LED por
  evento (`applyStageTheme`), envoltura `EventZoneStage` que devuelve zonas (no asientos) y apaga las
  barras del visor para que la tienda ponga su propia leyenda.
- El visor de asientos del admin (Estudio 3D) sigue en `@boletera/venue-3d`; este paquete no lo toca.

```tsx
import { saleZonesFromMap } from '@boletera/shared';
import { EventZoneStage } from '@boletera/venue-stage';

<EventZoneStage map={map} zones={saleZonesFromMap(map, offers)} accent="#e4572e" sign="Show"
  onPickZone={(z) => router.push(z.href)} />
```
