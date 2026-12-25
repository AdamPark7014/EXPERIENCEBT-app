import { Anton, Bowlby_One, Fraunces, Outfit, Playfair_Display } from 'next/font/google';
import type { AutoFontPair } from '@boletera/shared';

// Las mismas letras de título que usa la tienda (`apps/web/app/layout.tsx`): el logotipo se ve aquí como saldrá allá.
const festiva = Bowlby_One({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });
const elegante = Playfair_Display({ subsets: ['latin'], weight: '700', display: 'swap', preload: false });
const moderna = Outfit({ subsets: ['latin'], weight: '700', display: 'swap', preload: false });
const urbana = Anton({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });
const editorial = Fraunces({ subsets: ['latin'], weight: '700', display: 'swap', preload: false });

export const LETRA_LOGO: Record<AutoFontPair, string> = {
  festiva: festiva.className,
  elegante: elegante.className,
  moderna: moderna.className,
  urbana: urbana.className,
  editorial: editorial.className,
};
