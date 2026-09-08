/**
 * Declaración mínima de `createPortal`.
 *
 * PROVISIONAL. Lo correcto es añadir `@types/react-dom` a
 * `apps/corporate/package.json` — `apps/web` ya lo tiene—, pero eso obliga a
 * regenerar `pnpm-lock.yaml` de todo el monorepo, y la imagen se construye con
 * `pnpm install --frozen-lockfile`. Se hizo así para no tocar el lockfile
 * mientras otro agente trabajaba la misma rama.
 *
 * Se declara SOLO lo que el proyecto usa. En cuanto `@types/react-dom` entre en
 * el workspace, **borra este archivo**: los tipos reales son más completos y
 * este los taparía.
 *
 * El portal hace falta de verdad: el menú móvil vive dentro de `.shell`, que
 * lleva `isolation: isolate` y por tanto crea un contexto de apilamiento; desde
 * ahí ningún `z-index` puede pasar por encima del dock de contacto, que cuelga
 * directamente del `<body>`.
 */
declare module 'react-dom' {
  import type { ReactNode } from 'react';

  export function createPortal(
    children: ReactNode,
    container: Element | DocumentFragment,
    key?: string | null,
  ): ReactNode;
}
