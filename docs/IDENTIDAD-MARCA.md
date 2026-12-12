# Identidad y marca por superficie — ExperienceBT

Regla de Adam, 12-12-2026 (sus palabras): «todo tiene que estar en temas de admin de nosotros y de taquilla de nosotros,
brandeado con nosotros, y… solamente en admin el logueo de ellos tiene que estar brandeado con ellos, con cada cliente».
«Ya no existen esos eventos, ni existieron, fueron pruebas». «No crees subdominios». El capataz
(`C:\dev\scripts\ai-os\CAPATAZ-DISENO.md` §2j) lo revisa en cada ronda.

## 1. Qué marca lleva cada superficie

| Superficie | Dirección | Marca |
|---|---|---|
| Panel de la plataforma (nosotros) | admin.experiencebt.com.mx/login | ExperienceBT; ve todos los eventos y da de alta clientes |
| Taquilla (la operamos nosotros) | taquilla.experiencebt.com.mx | ExperienceBT; el cajero elige entre los eventos de todos los clientes. Una sola; nada de `taquilla.{cliente}` (redirige 308) |
| Corporativo | experiencebt.com.mx | ExperienceBT |
| Login (todos: equipo y clientes) | admin.experiencebt.com.mx/login | ExperienceBT, universal (Adam, 12-12-2026); sin marca de evento |
| Panel del cliente, ya con sesión | admin.experiencebt.com.mx | Marca del cliente (tenantTheme); solo ve su evento |
| Tienda / sitio público del cliente | {slug}.experiencebt.com.mx o su dominio propio | Marca del cliente |

- **Nunca marcas de prueba** (Pumpkin, Casa del Terror, Pasaje Siniestro u otras) en código, íconos, manifiestos,
  paletas de respaldo ni textos. La paleta de respaldo de toda superficie de plataforma es la de ExperienceBT.
- El alta del cliente elige subdominio nuestro o dominio propio; la automatización crea DNS, rutas y certificado.
  No se crean subdominios a mano.

## 2. Tokens ExperienceBT

- Fondo `#060708` (profundo `#030304`); superficies `#0d0f13` / `#14171c`; texto `#f4f6f8`; apagado `#a3aab4`;
  plata `#c7ccd4`.
- Acento: plata cromada en degradado. **Nunca dorado** (el dorado es de Black Ticket). Acento frío `#8fd0ff` solo para
  foco y detalles.
- Fotos a color, nunca grises, con borde fino blanco al 20 % y sombra.
- Tipografía: corporativo = **Geist** (títulos 600, -0.028em) y **Geist Mono** para etiquetas en mayúsculas (0.12em);
  paneles y taquilla = **Nunito** redondeada (pedido de Adam, 12-12-2026).
- Nada menor a 0.75rem; máximo 9 tamaños por página; párrafos ≤ 33rem.
- Botones en sentence case. Principal: píldora metálica `#e3e7ec` con brillo y texto `#07080a`. Secundario: vidrio oscuro.
- Logo: boleto cromado con E calada y perforación (`apps/corporate/components/Logo.tsx`, `public/brand/ebt-mark.svg`);
  wordmark EXPERIENCE + BT en cromo. Favicons e íconos de app salen de esa marca.

## 3. Login

Profesional y sin palabras de más: pantalla dividida (foto o panel de marca a la izquierda, formulario limpio a la
derecha), un solo h1, campos y botón, nada de párrafos de venta. En el cliente, el mismo esqueleto con su marca.

## 4. Accesibilidad mínima

Objetivos táctiles ≥ 44 px, contraste ≥ 4.5:1, un solo h1, sin desborde horizontal de 320 a 1920 px (y la matriz
completa del capataz).
