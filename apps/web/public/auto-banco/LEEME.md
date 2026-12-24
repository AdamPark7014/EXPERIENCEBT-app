# Banco de ambientes (14-12-2026)

40 fotos de ambiente generadas en local con ComfyUI + Z-Image (`C:\dev\tools\genera.py`), costo US$0.
Nueve escenas × 4: circo, concierto, teatro, feria, deporte, gala, sabor, charla, fiesta → `ESCENA-1..4.webp`; el circo tiene ocho (`circo-5..8`, 24-12-2026).
3200×1792 (16:9), webp de menos de 450 KB: ampliadas el 24-12-2026 con Real-ESRGAN x4plus desde 1600×896. Sin texto, logos ni caras reconocibles; revisadas a ojo una por una.
`publico-1..4.webp` (24-12-2026): recortes neutros de las propias (gradas de deporte-1 y deporte-4, público de concierto-3, sala de charla-2),
para eventos cuyo tema exacto no está en el banco. Miden menos: 3200×1003, 3200×806, 1280×1039 y 2560×1524.
Qué enseña cada foto y con qué eventos queda se declara en `packages/shared/src/banco-fotos.ts` (`bancoPara`); una foto nueva va ahí o no sale.
Segunda tanda (24-12-2026), 38 fotos con el mismo método, tamaño y peso, revisadas a ojo una por una:
`voleibol-1..5`, `basquetbol-1..4`, `box-1..5` (la 2 y la 5 solo box, no lucha), `gimnasio-1..5` (deportes bajo techo),
`escena-1..9` (teatro sin ballet: ensayo, camerino, vestíbulo, telón, butacas, escenografía, reflectores, ropa y público),
`magia-1..4` y `neutro-1..6` (trofeo, medallas, silbato, reflector, toallas y confeti: valen para cualquier deporte).
Un evento sin una sola foto del cliente junta al menos seis y arma la galería «Ambiente» (`BANCO_SIN_FOTOS`).
Faltan propias: lucha libre (máscaras), beisbol, futbol americano, natación y otros deportes de campo; hoy llevan gradas y neutras.
Para rehacer una: prompts en el scratchpad de la sesión (banco.py); Z-Image corre con cfg 1 y no obedece
negaciones («no screens» agrega pantallas): describir solo lo que debe salir.
