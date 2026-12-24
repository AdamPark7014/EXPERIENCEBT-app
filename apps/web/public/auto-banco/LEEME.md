# Banco de ambientes (14-12-2026)

40 fotos de ambiente generadas en local con ComfyUI + Z-Image (`C:\dev\tools\genera.py`), costo US$0.
Nueve escenas × 4: circo, concierto, teatro, feria, deporte, gala, sabor, charla, fiesta → `ESCENA-1..4.webp`; el circo tiene ocho (`circo-5..8`, 24-12-2026).
3200×1792 (16:9), webp de menos de 450 KB: ampliadas el 24-12-2026 con Real-ESRGAN x4plus desde 1600×896. Sin texto, logos ni caras reconocibles; revisadas a ojo una por una.
Las usa `apps/web/components/auto/photo.ts` (`bankShot`) cuando el cliente no subió fotos.
Para rehacer una: prompts en el scratchpad de la sesión (banco.py); Z-Image corre con cfg 1 y no obedece
negaciones («no screens» agrega pantallas): describir solo lo que debe salir.
