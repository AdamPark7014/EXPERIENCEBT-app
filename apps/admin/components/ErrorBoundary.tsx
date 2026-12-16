'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@boletera/ui';
import styles from './ErrorBoundary.module.scss';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Pantalla de «algo falló». Habla en claro, ofrece la salida (reintentar o volver al inicio) y deja el detalle
 * técnico plegado para quien dé soporte: a la persona no se le enseña un mensaje de programador.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error no controlado en el panel administrativo', error, info);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <main role="alert" className={styles.wrap}>
        <span className={styles.mark} aria-hidden>
          !
        </span>
        <h1>No pudimos mostrar esta pantalla</h1>
        <p>Lo que ya estaba guardado sigue a salvo. Vuelve a intentarlo; si se repite, avísanos con el detalle de abajo.</p>
        <div className={styles.actions}>
          <Button type="button" variant="outline" size="lg" onClick={() => window.location.assign('/')}>
            Ir al inicio
          </Button>
          <Button type="button" size="lg" onClick={() => window.location.reload()}>
            Reintentar
          </Button>
        </div>
        {this.state.error.message ? (
          <details className={styles.detail}>
            <summary>Detalle para soporte</summary>
            <code>{this.state.error.message}</code>
          </details>
        ) : null}
      </main>
    );
  }
}
