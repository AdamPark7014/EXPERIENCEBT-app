export type PrinterLanguage = 'escpos' | 'star' | 'zpl' | 'tspl';
export type PrinterEncoding = 'cp1252' | 'cp850' | 'ascii';

/** Todo lo que cambia de una impresora a otra. Un modelo nuevo es una entrada más en `PRINTER_PROFILES`. */
export type PrinterProfile = {
  id: string;
  name: string;
  language: PrinterLanguage;
  paperMm: number;
  /** Ancho imprimible en puntos. */
  dots: number;
  /** Caracteres por renglón en la letra normal. */
  columns: number;
  cutter: boolean;
  /** `native`: lo dibuja la impresora. `image`: se manda dibujado, para las que no saben hacer QR. */
  qr: 'native' | 'image';
  encoding: PrinterEncoding;
};

const base = { cutter: true, qr: 'native', encoding: 'cp1252' } as const;

export const PRINTER_PROFILES: readonly PrinterProfile[] = [
  // 42 columnas: caben en todas las de 80 mm (las hay de 42 y de 48).
  { ...base, id: 'escpos-80', name: 'Térmica de 80 mm (la más común)', language: 'escpos', paperMm: 80, dots: 512, columns: 42 },
  { ...base, id: 'escpos-58', name: 'Térmica de 58 mm', language: 'escpos', paperMm: 58, dots: 384, columns: 32, cutter: false },
  { ...base, id: 'epson-tm-80', name: 'Epson TM-T20 / TM-m30 (80 mm)', language: 'escpos', paperMm: 80, dots: 576, columns: 48 },
  { ...base, id: 'epson-tm-t88', name: 'Epson TM-T88 (80 mm)', language: 'escpos', paperMm: 80, dots: 512, columns: 42 },
  { ...base, id: 'star-80', name: 'Star TSP100 LAN / TSP650 (80 mm)', language: 'star', paperMm: 80, dots: 576, columns: 48 },
  { ...base, id: 'zebra-80', name: 'Zebra, rollo continuo de 80 mm', language: 'zpl', paperMm: 80, dots: 576, columns: 48, cutter: false },
  { ...base, id: 'tspl-80', name: 'TSC y compatibles TSPL, rollo continuo de 80 mm', language: 'tspl', paperMm: 80, dots: 576, columns: 48, cutter: false },
];

export const DEFAULT_PROFILE_ID = 'escpos-80';

/** Ajustes propios de una impresora que pisan a su perfil, sin publicar código. */
export type PrinterSettings = Partial<Pick<PrinterProfile, 'columns' | 'cutter' | 'qr' | 'encoding'>>;

export function findProfile(id: string): PrinterProfile | undefined {
  return PRINTER_PROFILES.find((profile) => profile.id === id);
}
