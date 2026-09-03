export {
  POSICION_EMPRESA,
  AREA_RESPONSABILIDAD,
  PRODUCTOS_INTERES,
} from './options';

export type {
  RegistrationKind,
  EmpresaRegistrationInput,
  EstudianteRegistrationInput,
  /** @deprecated Public ELISA registration is retired. */
  ElisaRegistrationInput,
  RegistrationPublic,
  ScanResult,
  ScanFiltro,
} from './types';

export { BADGE_COLORS, PLACEHOLDER_CANJE_LEYENDA } from './types';

export {
  DEFAULT_ROOTS,
  eventHostnames,
  normalizeHost,
  parseExperienceHost,
} from './host-routing';
export type { HostSurface, ParsedHost } from './host-routing';
