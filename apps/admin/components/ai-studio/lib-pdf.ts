/**
 * Páginas de un PDF como imágenes, en el navegador. pdf.js (Apache-2.0) vive en `public/pdfjs` y solo se baja cuando
 * alguien adjunta un PDF: así no pesa en el panel ni en la imagen del servidor.
 */
type PaginaPdf = {
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvas: HTMLCanvasElement; viewport: unknown; background?: string }): { promise: Promise<void> };
};
type DocumentoPdf = { numPages: number; getPage(n: number): Promise<PaginaPdf> };
type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(o: Record<string, unknown>): { promise: Promise<DocumentoPdf>; destroy(): Promise<void> };
};

let modulo: Promise<PdfJs> | null = null;
function cargar(): Promise<PdfJs> {
  modulo ??= (async () => {
    const url = '/pdfjs/pdf.min.mjs';
    const m = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as PdfJs;
    m.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    return m;
  })();
  modulo.catch(() => {
    modulo = null;
  });
  return modulo;
}

export async function paginasDePdf(file: File, maximo: number, lado = 1920): Promise<{ paginas: HTMLCanvasElement[]; total: number }> {
  let pdfjs: PdfJs;
  try {
    pdfjs = await cargar();
  } catch {
    throw new Error(`No se pudo abrir ${file.name}. Súbelo como imagen.`);
  }
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await tarea.promise;
    const paginas: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maximo); n += 1) {
      const pagina = await doc.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const viewport = pagina.getViewport({ scale: lado / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await pagina.render({ canvas, viewport, background: '#ffffff' }).promise;
      paginas.push(canvas);
    }
    return { paginas, total: doc.numPages };
  } catch (error) {
    throw new Error(
      (error as { name?: string }).name === 'PasswordException'
        ? `${file.name} tiene contraseña. Súbelo sin ella o como imagen.`
        : `No se pudo leer ${file.name}. Súbelo como imagen.`,
    );
  } finally {
    void tarea.destroy();
  }
}
