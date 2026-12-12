import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  generateLayoutFromSpec,
  normalizeVenueSpec,
  specFromPromptHeuristic,
  VENUE_SPEC_JSON_SCHEMA,
  type VenueSpec,
} from '@boletera/venue-engine';
import { VenueLayoutService } from '../../venue-layout/venue-layout.service';
import { LlmClientService } from '../llm/llm-client.service';

const SYSTEM = `Eres el diseñador de mapas de asientos de ExperienceBT, una boletera mexicana.
Recibes la descripción de un recinto (texto, una foto o un plano) y la conviertes en una
especificación de secciones. No inventes coordenadas: solo describe secciones.

Reglas:
- kind: "seated" (butacas numeradas con filas), "standing" (zona de pie / pista / general sin asiento)
  o "tables" (mesas con sillas, palcos, terrazas con mesa).
- position respecto al escenario: front (pegado al escenario), center, back, balcony (nivel superior),
  left / right (laterales).
- Para seated da rows y seatsPerRow realistas (asientos por fila entre 8 y 60). Si sólo se conoce el aforo,
  pon capacity y rows/seatsPerRow en 0.
- Para standing pon capacity; para tables, tables y seatsPerTable.
- Si es una imagen de un plano, respeta el número de secciones, sus nombres y proporciones aproximadas.
- Colores hex distintos y legibles por sección; precio en MXN sólo si se menciona (si no, 0).
- Nombres de sección en español, cortos (p. ej. "Platea A", "Pista general", "Terraza Palenque").`;

@Injectable()
export class MapStudioService {
  private readonly logger = new Logger(MapStudioService.name);

  constructor(
    private readonly llm: LlmClientService,
    private readonly layouts: VenueLayoutService,
  ) {}

  /**
   * Genera un mapa desde una descripción y/o imagen. Por omisión sólo
   * previsualiza; con `save` reemplaza el mapa activo del recinto.
   */
  async generate(
    venueId: string,
    organizationId: string,
    input: { prompt?: string; imageDataUrl?: string; save?: boolean },
  ) {
    const prompt = (input.prompt ?? '').trim();
    if (!prompt && !input.imageDataUrl) {
      throw new BadRequestException('Describe el recinto o sube una imagen del plano.');
    }

    // Valida acceso al recinto antes de gastar IA.
    await this.layouts.getActiveLayout(venueId, organizationId);

    let spec: VenueSpec;
    let mode: 'ai' | 'heuristic' = 'heuristic';
    let aiError: string | undefined;
    if (this.llm.isConfigured()) {
      try {
        const raw = await this.llm.json<VenueSpec>({
          proceso: 'ebt-mapa-recinto',
          system: SYSTEM,
          user:
            (prompt ? `Descripción del recinto:\n${prompt}\n` : '') +
            (input.imageDataUrl ? 'La imagen adjunta es el plano o una foto del recinto.' : ''),
          images: input.imageDataUrl ? [{ dataUrl: input.imageDataUrl }] : [],
          schema: VENUE_SPEC_JSON_SCHEMA,
          maxTokens: 8000,
        });
        spec = normalizeVenueSpec(raw);
        mode = 'ai';
      } catch (err) {
        aiError = (err as Error).message;
        this.logger.warn(`Mapa con IA falló, uso heurística: ${aiError}`);
        spec = specFromPromptHeuristic(prompt);
      }
    } else {
      if (!prompt) {
        throw new BadRequestException(
          'Leer un plano desde imagen necesita la IA del servidor; describe el recinto con texto.',
        );
      }
      spec = specFromPromptHeuristic(prompt);
    }

    const result = generateLayoutFromSpec(spec);
    let saved = false;
    if (input.save) {
      await this.layouts.saveMap(venueId, organizationId, result.mapData);
      saved = true;
    }
    return {
      mode,
      ...(aiError ? { aiError } : {}),
      spec,
      ...result,
      saved,
    };
  }
}
