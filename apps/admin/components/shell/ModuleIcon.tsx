import { iconColor } from './icon-tones';
import { ShellIcon, type IconName } from './icons';

/**
 * Ícono de un módulo: mosaico plano con su color y la figura en blanco (Adam, 26-12-2026, propuesta aprobada).
 * Sustituye a los 3D, que repetidos en menú, pestañas y tarjetas se veían de juguete.
 */
export function ModuleIcon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.27),
        background: iconColor(name),
        color: '#fff',
      }}
    >
      <ShellIcon name={name} size={Math.round(size * 0.66)} />
    </span>
  );
}
