import * as QRCode from 'qrcode';

export type QrMatrix = { size: number; isDark: (row: number, col: number) => boolean };

export function qrMatrix(data: string): QrMatrix {
  const { modules } = QRCode.create(data, { errorCorrectionLevel: 'M' });
  return { size: modules.size, isDark: (row, col) => Boolean(modules.get(row, col)) };
}

/** Puntos por módulo para que el QR ocupe cerca de la mitad del papel: se lee rápido en la puerta.
 * `max` es el módulo más grande que acepta cada lenguaje. */
export function qrCell(size: number, dots: number, max: number): number {
  return Math.min(Math.max(Math.floor((dots * 0.5) / size), 3), max);
}
