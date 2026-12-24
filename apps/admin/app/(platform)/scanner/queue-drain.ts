/**
 * Envío de la cola sin conexión, sin React ni red para poder probarlo.
 *
 * - `done`: el servidor ya decidió (entró o fue rechazado); sale de la cola.
 * - `retry`: no hubo respuesta útil; se queda y se intenta el siguiente.
 * - `pause`: sesión vencida o demasiados envíos; se queda y se deja de enviar.
 */
export type SendOutcome = 'done' | 'retry' | 'pause';

type Deps<T> = {
  read: () => T[];
  write: (items: T[]) => void;
  send: (item: T) => Promise<SendOutcome>;
};

/** Devuelve una función que vacía la cola y dice cuántos quedaron. Si ya hay un envío en curso, se une a él. */
export function createQueueDrain<T extends { id: string }>({ read, write, send }: Deps<T>): () => Promise<number> {
  let running: Promise<number> | null = null;

  const run = async (): Promise<number> => {
    // Una fila antigua sin id recibe uno nuevo en cada lectura: se guarda para que quede fijo.
    write(read());
    const attempted = new Set<string>();
    for (;;) {
      // Se relee en cada vuelta: mientras se envía pueden entrar lecturas nuevas.
      const item = read().find((row) => !attempted.has(row.id));
      if (!item) break;
      attempted.add(item.id);
      const outcome = await send(item);
      if (outcome === 'done') write(read().filter((row) => row.id !== item.id));
      if (outcome === 'pause') break;
    }
    return read().length;
  };

  return () => {
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  };
}
