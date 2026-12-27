'use client';

import { useEffect } from 'react';

/** Último recurso: falló la base de la página, así que no puede usar ni sus estilos ni sus piezas. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="es">
      <head>
        <title>No se pudo abrir el panel</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{CSS}</style>
      </head>
      <body>
        <main role="alert">
          <h1>No se pudo abrir el panel</h1>
          <p>Tus datos están a salvo. Vuelve a cargar la página; si sigue igual, avísanos.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Volver a cargar
          </button>
        </main>
      </body>
    </html>
  );
}

const CSS = `
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 1rem/1.5 system-ui, sans-serif;
    background: #fff; color: #0b0c0f; }
  main { max-width: 26rem; padding: 24px; text-align: center; }
  h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; }
  p { margin: 8px 0 24px; color: #4d535d; }
  button { min-height: 44px; padding: 0 20px; border: 0; border-radius: 8px; background: #0b0c0f; color: #fff;
    font: inherit; font-weight: 600; cursor: pointer; }
  @media (prefers-color-scheme: dark) {
    body { background: #0c0d10; color: #f4f4f5; }
    p { color: #a3aab4; }
    button { background: #f4f4f5; color: #0b0c0f; }
  }
`;
