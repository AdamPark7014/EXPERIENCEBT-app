# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** `d7ca9fe` — design: corporate palette contrast + accent

## 3 líneas
Palette corporate overhaul: charcoal ink + platinum silver + **un** acento
steel-cyan. Grain bajado (~3–4 %), contraste body mejorado, CTA/portal con
acento. Servicios/contacto alineados. Deploy solo corporate en Hetzner — **OK**.

## Qué dejó el turno anterior y sigue en pie

- Branding EBT / Casa del Terror por Host (claude-code).
- `create-event-user.cjs` + altas ops@/acceso@ terror.
- SUPER_ADMIN `admin@experiencebt.com.mx` ya existe.
- Bloqueos venta: MP token/webhook, Brevo/SMTP vacíos.
- Rescate WIP admin SCSS/UI (`2ed7b39`) — **no tocado** en este turno.

## Hecho en este turno

### Commits
- `d7ca9fe` — design: corporate palette contrast + accent

### Visual (before → after)
- Mono B/N puro + grain sucio → ink `#0B0C0F` / surfaces steel-blue undertone
- Sin acento → steel-cyan `#6B9BB8` (CTA, nav active, kickers, portal edge)
- Body muddy `#b7b7b7` → cool silver `#A8B0BC` sobre charcoal
- Portal flat white stroke → gradient silver/steel + accent frame
- Grain SVG opacity 0.4 → ~0.09; washes radiales soft steel

### Tokens nuevos (`layout.module.css :root`)
| Token | Hex / valor |
|-------|-------------|
| `--ebt-bg` | `#0b0c0f` |
| `--ebt-bg-deep` | `#07080a` |
| `--ebt-surface` | `#12141a` |
| `--ebt-surface-elevated` | `#171a22` |
| `--ebt-fg` | `#f2f4f7` |
| `--ebt-muted` | `#a8b0bc` |
| `--ebt-silver` | `#c5ccd6` |
| `--ebt-silver-bright` | `#e8ecf2` |
| `--ebt-accent` | `#6b9bb8` |
| `--ebt-accent-bright` | `#8bb4c9` |
| `--ebt-cta-fg` | `#0b0c0f` |

### Archivos
- `apps/corporate/app/layout.module.css`, `layout.tsx` (themeColor)
- `apps/corporate/app/page.module.css`, `page.tsx` (SVG portal)
- `apps/corporate/components/SiteHeader.module.css`, `SiteFooter.module.css`
- `apps/corporate/app/servicios/page.module.css`, `contacto/page.module.css`

### Deploy Hetzner (solo corporate)
- Sync `apps/corporate/{app,components}` → `/opt/experiencebt/src/apps/corporate`
- Prune dangling (~217 MB); disco **85 % → 82–84 %**
- `./docker/build.sh docker/corporate.Dockerfile experiencebt-corporate:latest`
- `scripts/remote-recreate.sh corporate` → `ebt-corporate` **healthy**
- Smoke público **200**: apex, www, `/servicios`, `/contacto`
- CSS live contiene `#6b9bb8` / `#0b0c0f`

## A medias / siguiente

- Adam: secretos launch (MP, mail).
- Foto real de venue full-bleed (SVG sigue cubriendo el vacío).
- OG PNG aún del layout anterior.
- WIP admin UI rescatado en `2ed7b39` pendiente de retomar (otro turno).

## No tocar

- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `frameDeny` / `Permissions-Policy` en superficies admin.
- No `includeSubDomains` en HSTS mientras demo/panel estén en DO.
- No reintroducir `manager.demo` / `corporate.` en SAN ACME sin registro A.
- No tocar apps/web, API, Traefik/DNS.
- No devolver `icon-*.png` / `manifest.json` a `apps/admin/public/`.

---

# Turno claude-code — 2026-09-08 (paleta y contenido institucional)

## 3 líneas
El naranja de Pumpkin seguía vivo en toda la interfaz porque estaba en las
variables **de Sass**, que ningún `data-brand` puede alcanzar. Neutralizada la
escala base. El sitio corporativo pasó de 4 a 9 secciones con quiénes somos,
misión, visión, valores, proceso, público y FAQ.

## Por qué seguía saliendo naranja
`brands.scss` remapea las variables CSS (`--bl-*`) por `data-brand`, y eso
funcionaba. Pero `packages/ui/src/styles/_variables.scss` definía la escala
`$accent-*` completa en naranja Pumpkin y `$gray-*` en cremas —pese al comentario
que decía «neutros fríos»—. Esas son variables de **Sass**: se compilan dentro de
cada componente, así que ningún atributo en `<html>` podía cambiarlas. Medido
sobre la CSS servida: 73 literales cálidos activos fuera de la rama pumpkin.

## Hecho
- `_variables.scss`: `$gray-*` a neutros reales y `$accent-*` a plata.
- `theme.scss`: el tema oscuro base tenía bordes ámbar y textos crema.
- Barrido de 218 literales cálidos a tokens en 20 hojas del admin, más 53 en
  `login.module.scss`.
- `LogoMark` (chrome y login): eran una «R» genérica —en pantalla leía «RI»— y
  tres rayas tipo menú. Ahora son las marcas reales: la E en el aro y el vano
  con la rendija roja. Fuera el respaldo `PumpkinMark`.
- `InstallAppPrompt`: se descartaba en `sessionStorage`, así que volvía en cada
  pestaña nueva. Ahora `localStorage` (una vez por equipo), se descarta también
  al instalar y escucha `appinstalled`.
- Corporativo: acento azul acero `#6b9bb8` → plata, y cinco secciones nuevas.

## Verificado en producción
Literales cálidos activos en la CSS servida del admin: **73 → 35 → 0 naranja**
en el login. Apex: 9 secciones, `--ebt-accent` = `#8f959f`, página de ~2000 a
4248 px de alto.

## A medias / siguiente
- **Copy institucional sin cifras**: no hay clientes atendidos, boletos vendidos
  ni años de operación porque no están verificados. Si Adam los da, van en
  `PROPOSITO`/`PUBLICO` de `apps/corporate/app/page.tsx`.
- El sitio no tiene fotografía real, solo la marca. Falta material del cliente.
- La rama `html[data-brand='pumpkin']` sigue en `brands.scss`: está inerte en
  todos los hosts vivos, pero `apps/web` aún usa `pumpkin` como tenant.
- **Sin verificar**: en el dashboard autenticado Adam reporta cajas vacías donde
  van los títulos de grupo del sidebar. No se pudo reproducir sin iniciar sesión.

## Concurrencia
Cursor trabajó la misma rama durante todo el turno: rescató trabajo sin
commitear y reescribió `.ai/RELEVO.md` varias veces. Conviene un agente a la vez.

---

# Turno claude-code — 2026-09-08 (sitio corporativo a fondo)

## 3 líneas
El apex pasó de 9 a 12 secciones con carrusel en el hero, contacto flotante en
todas las páginas e imaginería propia. Construido con cuatro agentes en
paralelo, cada uno dueño de sus propios archivos para no pisarse.

## Cómo se hizo
Workflow de 4 agentes constructores + 4 revisores (`ebt-corporate-pro`). Regla
que hizo que funcionara: **propiedad estricta de archivos** — cada agente creaba
solo sus dos archivos nuevos y ninguno tocaba `page.tsx` ni los estilos
compartidos. La integración la hice yo al final. Con Cursor trabajando la misma
rama, dejar que varios agentes editaran los mismos archivos habría sido
destructivo.

## Hecho
- `components/HeroCarousel.tsx` — 3 diapositivas, autoavance de 6 s que se
  detiene al pasar el ratón, al enfocar y con `prefers-reduced-motion`;
  indicadores, flechas y navegación por teclado; `aria-roledescription`.
- `components/ContactDock.tsx` — contacto flotante con 6 campos etiquetados,
  validación en cliente con `aria-live`, foco atrapado, cierre con Escape.
  **Sin `createPortal`**: el app no trae `@types/react-dom` y añadirlo obligaba a
  tocar el lockfile con Cursor activo. Se monta fuera de `.shell` (que lleva
  `isolation` y `overflow-x: clip`), colgado del `<body>` desde el layout.
- `components/CapabilityShowcase.tsx` — «cómo se ve en operación» (3 bloques
  alternados con imagen) + «con qué se conecta».
- `components/TrustBlocks.tsx` — «qué garantizamos» + banda de cierre.
- `app/api/contacto/route.ts` — valida, limpia saltos de línea de los campos
  cortos (inyección de cabeceras el día que esto mande correo) y **registra en
  el log** con prefijo `CONTACTO_EBT`. Gancho listo para `CONTACT_WEBHOOK_URL`.
- `public/media/*.jpg` — 6 piezas generadas: butacas en fuga, identidades
  superpuestas, la puerta con la fila; boletos, mostrador y matriz QR.

## Decisiones que conviene conocer
- **No son fotos.** Es arte gráfico de marca. No hay banco de imágenes del
  cliente; fingir fotografía de un evento que no ocurrió no era opción.
  Sustituirlas por fotografía real del montaje mejoraría el sitio de inmediato.
- **JPEG y no PNG**: los PNG pesaban 3.4 MB en total. A calidad 86 quedan en
  188 KB sin diferencia visible — son degradados oscuros, justo donde PNG es
  ineficiente.
- **Sin cifras inventadas** en todo el copy: nada de clientes, boletos ni años.

## Verificado en producción (2026-09-08)
- 12 secciones; carrusel avanza y gestiona `aria-hidden` correctamente.
- `POST /api/contacto` válido → 200 `{ok:true}`; inválido → 400 con el detalle.
  El mensaje de prueba aparece en `docker logs ebt-corporate | grep CONTACTO_EBT`.
- Las 6 imágenes sirven 200; hero-01 ahora 44 KB (antes 770 KB).

## A medias / siguiente
- **El contacto no avisa a nadie.** `BREVO_API_KEY` y `SMTP_*` siguen vacíos en
  Hetzner, así que los prospectos solo quedan en el log del contenedor — que
  rota. Es lo más urgente del sitio: o se configura correo, o se define
  `CONTACT_WEBHOOK_URL` a un WhatsApp/Slack.
- Falta fotografía real y datos duros (clientes, volumen) que solo Adam tiene.

---

# Turno claude-code — 2026-09-08 (sitio corporativo, segunda tanda)

## 3 líneas
La portada pasó de 12 a 17 secciones y /servicios y /contacto se reescribieron
enteras. Trece agentes en dos tandas, cada uno dueño de archivos distintos.
Datos de contacto centralizados en `app/site.ts` con el teléfono real.

## El fallo que explicaba la queja
Adam veía «solo 3 secciones» donde yo medía 12. La causa: Next servía la
portada con `Cache-Control: s-maxage=31536000` — **un año**. Su navegador le
mostraba la versión vieja de días atrás. Corregido en `next.config.ts`: el HTML
revalida siempre (`max-age=0, must-revalidate`) y solo el CDN lo guarda 60 s;
los assets con hash siguen inmutables. Si algo así vuelve a pasar, mirar las
cabeceras ANTES de dudar del despliegue.

## Datos falsos que estaban publicados
- `/contacto` anunciaba `hola@experiencebt.com`: dominio equivocado y sin `.mx`.
  Estaba también en `ContactDock` como salida de emergencia cuando falla el
  envío, así que el respaldo no llevaba a ninguna parte.
- La misma página decía «podés revisar» — **voseo argentino**, no español de
  México.
- Los `alt` del carrusel describían fotografías inexistentes: uno decía
  «personal escaneando el QR de un boleto» sobre una ilustración sin personas.
  Es literalmente lo que oye quien usa lector de pantalla.

Todo corregido. Contacto ahora vive solo en `app/site.ts`:
`contacto@experiencebt.com.mx`, `+52 222 696 0350`, WhatsApp y ciudad.

## Hecho
- Secciones nuevas: `UseCases`, `Comparison` (honesta: reconoce dónde gana un
  marketplace), `EventDayTimeline`, `SecurityDetail` (sin prometer ISO/SOC2/PCI,
  que no tenemos), `Coverage`.
- `/servicios` y `/contacto` reescritas; `/contacto` con formulario real contra
  `/api/contacto`.
- `SiteHeader` fija con menú móvil accesible; `SiteFooter` con columnas.
- Imaginería de segunda generación: haces volumétricos, bruma y siluetas de
  público en vez de línea plana. JPEG: 3.4 MB → 188 KB.

## Deuda que dejo anotada
- **`apps/corporate/types/react-dom.d.ts` es un parche.** El menú móvil necesita
  `createPortal` (el panel vive en `.shell`, que lleva `isolation: isolate`, y
  desde ahí ningún z-index supera al dock colgado del body). Lo correcto es
  añadir `@types/react-dom` a `apps/corporate/package.json` y regenerar el
  lockfile; no lo hice porque la imagen usa `--frozen-lockfile` y Cursor estaba
  en la misma rama. **Al añadir la dependencia, borra ese `.d.ts`.**
- **El storefront de terror publica fechas sin confirmar**: muestra «vie–dom ·
  oct–nov 2026» y «19:00 — 22:00», y `lib/event-config.ts` las marca con
  `TODO(confirmar operador)`. Si no son las definitivas, alguien compra para la
  noche equivocada. Es el único hallazgo con riesgo comercial directo.
- Sigue sin haber fotografía real: la imaginería es generada. Con fotos del
  montaje de Casa del Terror el sitio sube otro escalón.
- El formulario **sigue sin avisar a nadie**: BREVO/SMTP vacíos. Los mensajes
  solo quedan en `docker logs ebt-corporate | grep CONTACTO_EBT`.

## Verificado en producción (2026-09-08)
Portada 17 secciones y 269 KB de HTML (antes 101 KB). `/servicios` 17 secciones.
`/contacto` con formulario, teléfono y correo correctos, sin voseo. Cero
colores fuera de marca en todo `apps/corporate`.

---

# Turno claude-code — 2026-09-08 (cierre del sitio corporativo)

## 3 líneas
Seis de dieciséis agentes murieron por límite de sesión, pero habían escrito sus
archivos antes: lo que se perdió fueron cuatro revisiones, que hice a mano.
Sitio desplegado y verificado.

## Incidente de concurrencia — revisado, nada perdido
Un agente hizo `git commit --amend` y pisó el mensaje del commit `a31adc3`
(mío). Él mismo lo detectó, recuperó el mensaje del reflog y lo restauró en
`0c1b848`. **Verificado**: `a31adc3` sigue existiendo y `0c1b848` tiene el mismo
contenido y mensaje. No se perdió trabajo.
Queda un cosmético sin arreglar: `cd0dc32` tiene el asunto `@ fix(corporate/...`
— se coló sintaxis de here-string de PowerShell. Corregirlo exige rebase, que
reescribiría commits de otro agente; no compensa.

**Lección**: los agentes de un workflow no deben commitear. En la próxima tanda
hay que decirlo explícitamente en el prompt.

## Revisiones que hice yo (las que fallaron)
`casos-de-uso`, `comparativa`, `cobertura`, `pagina-contacto`:
- Colores fuera de token: **0** en los cuatro.
- Datos inventados, `new Date()`, anchos fijos en px: ninguno.
- **Corregido**: `Coverage` y `/contacto` tenían `list-style: none` sin
  `role="list"`. En Safari con VoiceOver eso borra la semántica y deja de
  anunciarse "lista de N elementos".
- `Comparison` estaba bien resuelto: en móvil pasa a tarjetas apiladas con
  `display: block`, y como eso borra la semántica de tabla, lleva roles ARIA
  explícitos en cada `tr`, `th` y `td`. Buen trabajo del agente.

## Verificado en producción (2026-09-08)
| Página | Secciones | h2 | HTML |
|--------|-----------|-----|------|
| `/` | 17 | 22 | 270 KB |
| `/servicios` | 17 | 8 | 66 KB |
| `/contacto` | 5 | 8 | 40 KB |

Teléfono, `tel:` y WhatsApp presentes en contacto. Las 6 imágenes sirven 200.
20 `role="list"` en la portada.

## Pendiente (sin cambios respecto al turno anterior)
- `types/react-dom.d.ts` es un parche: al añadir `@types/react-dom` al
  workspace, **bórralo**.
- El storefront de terror publica fechas marcadas `TODO(confirmar operador)`.
- El formulario no avisa a nadie: BREVO/SMTP vacíos.
- Falta fotografía real; la imaginería es generada.

---

# Turno claude-code — 2026-09-08 (portada partida en páginas)

## 3 líneas
La portada tenía 17 secciones en una sola página interminable. Se repartió en
seis páginas; la home queda en 4 secciones y 53 KB (antes 270 KB). De paso se
resuelve la queja anterior de que solo existían Inicio, Servicios y Contacto.

## Cómo quedó
| Página | Secciones | HTML | Contenido |
|--------|-----------|------|-----------|
| `/` | 4 | 53 KB | carrusel, tres capas, muestra de operación, cierre |
| `/plataforma` | 7 | 147 KB | criterios, día del evento, piezas, garantías, seguridad, FAQ |
| `/casos` | 4 | 83 KB | para quién, casos por vertical, comparativa |
| `/servicios` | 17 | 65 KB | (sin cambios) |
| `/nosotros` | 5 | 60 KB | quiénes somos, propósito y valores, proceso, cobertura |
| `/contacto` | 5 | 40 KB | (sin cambios) |

## Hecho
- `components/PageSections.tsx`: las siete secciones que vivían **dentro** de
  `app/page.tsx` (Pillars, OpsCriteria, AboutUs, Purpose, Process, Audience,
  Faq) salen a componentes. Sin esto no se podían componer desde otra página.
  Se llevaron también los iconos de los pilares, que solo ellas usan.
  Comparten `page.module.css` a propósito: duplicar los estilos por página es
  la vía rápida a que se desincronicen.
- Tres páginas nuevas con su `metadata` y `canonical` propios.
- Navegación de cabecera, del pie, el `noscript` de la cabecera y el sitemap:
  los cuatro actualizados. **Si se añade otra página, hay que tocar los cuatro.**

## Verificado en producción (2026-09-08)
Las seis páginas responden 200. La navegación servida muestra los seis enlaces.
El sitemap lista las seis rutas.

## Pendiente (sin cambios)
- `types/react-dom.d.ts` es un parche; bórralo al añadir `@types/react-dom`.
- Terror publica fechas marcadas `TODO(confirmar operador)`.
- El formulario no avisa a nadie: BREVO/SMTP vacíos.
- Falta fotografía real.

---

# Turno claude-code — 2026-09-08 (fotografía real en el corporativo)

## 3 líneas
Las seis piezas generadas se sustituyeron por **fotografía real de Unsplash**,
cuya licencia permite uso comercial. El sitio pasa de arte vectorial simple a
imagen de recinto de verdad.

## Por qué así y no bajando fotos de una búsqueda
Adam pidió dos veces "sacar fotos de internet". Tomar imágenes de una búsqueda
cualquiera y publicarlas en un sitio comercial es infracción de derechos y el
reclamo cae sobre el cliente. Unsplash resuelve lo mismo sin ese riesgo: su
licencia permite uso comercial sin pedir permiso ni atribuir.

Origen y correspondencia de cada archivo en
`apps/corporate/public/media/CREDITOS.txt`.

## Hecho
- Seis fotografías: público frente al escenario, luces sobre la audiencia,
  multitud en explanada, manos con boletos, mostrador de taquilla con letreros
  luminosos, y el QR de un boleto en el teléfono en la puerta.
- **Los seis `alt` reescritos.** Describían el arte generado anterior
  ("hileras de butacas en perspectiva", "un acceso iluminado con puntos"). Dejar
  eso habría repetido exactamente el fallo que un revisor ya marcó en este
  proyecto: quien usa lector de pantalla oye una escena que no existe.
- `CREDITOS.txt` con id de Unsplash por archivo, para trazabilidad.

## Verificado
Portada servida con la fotografía de concierto y la navegación de seis enlaces.
Peso por imagen entre 56 y 300 KB.

## Siguiente paso natural
Son fotos de archivo, no de eventos de ExperienceBT. Con fotografía propia del
montaje de Casa del Terror se sustituyen y el sitio gana otra vez: una foto del
evento real vende más que una de banco.
