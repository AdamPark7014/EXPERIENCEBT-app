/** Lo único de react-dom que usa el panel directamente. */
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';
  export function createPortal(children: ReactNode, container: Element, key?: string | null): ReactPortal;
}
