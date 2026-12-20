# App pública (comprador) · ronda 9: de «app de la Feria» a boletera premium multicliente

Adam (20-12-2026): «la app de plano yo creo es como un 4 de 10, le falta mil cosas… analiza y ejecuta todo lo que falte
para ser una boletera premium» y «contemplando el sistema de personalización customizable para clientes múltiples… no
solo como una boletera sino el tema de personalización y automatización con IA».

Esta ronda **no reemplaza** la ronda 8 (`app-publica-ronda-8.md`: total con cargos, fila virtual, estados de orden,
llave, recibo, recuperar, avisos locales, contacto). La ronda 8 es la base para la apertura de la Feria (15-01-2027).
La ronda 9 cambia la **arquitectura**: la app deja de estar escrita para un solo evento y pasa a pintarse con los
datos y la marca de cualquier cliente de ExperienceBT, con la página que su IA ya genera en el panel.

Todo lo de aquí se comprobó leyendo `apps/api`, `apps/web` y `packages/shared` en `main` (20-12-2026). Donde la API
no alcanza, se marca **[API NUEVA]** o **[API CAMBIO]**: requieren desplegar con el sí de Adam.

**Regla de oro de la ronda:** la Feria no puede verse ni comportarse distinto por este cambio. Primero se mete la Feria
al modelo nuevo como «cliente 1» con capturas idénticas; después se abren los demás clientes.

---

## 0. Resumen en una pantalla

- **Hoy:** un evento escrito en código (`data/Catalogo.kt`, `Data/Catalogo.swift`), un host fijo
  (`feriapuebla.experiencebt.com.mx`), un color fijo (rosa Feria), un ícono, copy fijo. Cada cliente nuevo = programar.
- **La plataforma ya tiene** casi todo para no programar por cliente: marca por Host (`/tenant/current`), página
  armada por IA en JSON validado (`/tenant/storefront-page`), cartelera, filtros y sugerencias por Host
  (`/discovery/*`), mapa de zonas e inventario en vivo (`/inventory/:eventId/*`), apartados por zona o asiento,
  precios con cargos, códigos, fila virtual, lista de espera, sesión nativa con refresh (`X-Client-Platform`),
  recuperar boletos por correo (desplegado 20-12) y QR dinámico.
- **Lo que falta en la API para el «10»:** cartelera entre clientes (para la app marketplace), asistente IA para el
  comprador, push, y dos arreglos de fuga de datos en `search/trending` y `discovery/events/:slug` (§2.9).
- **Ola 1 (esta):** casco nativo guiado por datos + marca del cliente con contraste automático + inicio de varios
  eventos + detalle de evento + secciones de la página IA en nativo + cartera de varios hosts + builds por cliente.

---

## 1. Inventario de la app hoy (Android = iOS)

| Área | Hoy | Dónde |
|---|---|---|
| Evento | Uno. `GET /discovery/events/feria-puebla-2027` + copy editorial fijo (atracciones, vivencias, cifras, FAQ, beneficios) | `data/Catalogo.kt`, `data/Api.kt` |
| Host / API | `Catalogo.feria.host` → `https://$host/api/v1` | `EventoCatalogo.apiBase` |
| Marca | `Tema.kt`: neutros + acento `#E6007E` / `#FF3FA4`, cromo en pase y marca. Inter Tight / Inter / JetBrains Mono | `ui/theme/Tema.kt`, `UI/Tema.swift` |
| Pestañas | Inicio · Comprar · Mis boletos · Info | `ui/App.kt` |
| Compra | Una oferta, cantidad, hoja de datos, apartado → orden → Mercado Pago/CentumPay en Custom Tab/SFSafari; fila virtual | `AppModelo.kt`, `ui/fila/` |
| Cartera | Órdenes locales con QR dinámico, recuperar por correo, detalle | `data/Cartera.kt`, `ui/wallet/` |
| Enlaces | `https://feriapuebla…/orders/*` (App Links / Universal Links) y `experiencebt://orden` | `AndroidManifest.xml`, `project.yml` |
| Build | Un `applicationId` / bundle `mx.experiencebt.boletos`, sin flavors ni xcconfig | `app/build.gradle.kts`, `ios/project.yml` |

**No existe:** más de un evento, más de un host, marca de otro cliente, página IA, búsqueda, categorías, mapa,
asientos, códigos, temporizador de apartado visible, favoritos, compartir evento, cuenta, push, asistente.

---

## 2. Lo que la plataforma ya ofrece (contratos exactos)

### 2.1 Cómo se resuelve el cliente (tenant)

- **Por el Host de la petición**, no por cabecera propia. `requestPublicHost()` toma `X-Forwarded-Host` (primero) o
  `Host` (`apps/api/src/modules/tenant/request-host.ts`). **No existe `x-tenant`.**
- `TenantService.lookup(host)` (`tenant.service.ts`): `*.experiencebt.com.mx` → `tenantTheme.subdomain` o
  `organization.slug`; dominio propio (`feriadepuebla.mx`, con o sin `www.`) → `tenantTheme.customDomain`;
  `experiencebt.com.mx`, `www`, `admin.*` → **null → 404 «Tenant not found»**. Loopback → org demo.
- Consecuencia para la app: **cada cliente se habla en su propio host**: `https://{host}/api/v1/...`. El cliente
  HTTP debe ser **por host**, no global. Traefik solo enruta `/api` en los hosts declarados
  (`deploy/experiencebt-platform.yml`: `admin` y `feriapuebla`) y en los que genera el panel
  (`ai-studio/domains/traefik-routes.ts` crea el router `{base}-api`). **Verificar** que cada cliente nuevo tenga su
  router `/api` antes de agregarlo a la app.
- Pasarela de cobro: `GET /payments/config?eventId=` también se resuelve por Host (pasarela de **esa** organización).
  Por eso, aunque `POST /orders` deduce la org por `eventId`, **toda la compra de un evento va por el host de su
  cliente**.
- Sin host: `orders/:publicId/passes`, `orders/:publicId?token=`, `orders/:publicId/status`, `inventory/:eventId/*`,
  `orders/mine` (cuenta global, ver 2.7). `POST /orders/recover` sí es por host.

### 2.2 Marca del cliente

`GET /tenant/current` (Host; 60/min) → `TenantCurrentResponse`:

```
{ id, name, slug, coverUrl,
  theme: { primaryColor, secondaryColor, accentColor|null, logoUrl, faviconUrl, wordmarkLogoUrl, displayName,
           wordmark, supportEmail, description, themeColor, heroMode, eventTemplate, featureFlags (JSON libre),
           subdomain, customDomain, panelTitle, boxofficeTitle, … } | null }
```

`GET /tenant/brand?slug=|?org=` → mismo cuerpo, sin depender del Host (lo usa el panel central). Sirve a la app
marketplace para pintar la marca de un evento sin hablar con su host.

`GET /tenant/assets/:orgId/:file` → bytes con `Cache-Control: public, max-age=31536000, immutable` (el nombre lleva
hash). Las URLs de logo/portada pueden venir **relativas** (`/api/v1/tenant/assets/...`): resolver contra el host.

**No hay** en la marca: tipografía, radio, modo claro/oscuro. La tipografía y la superficie las da la página IA
(`page.theme.fontPair`, `page.theme.surface`), ver 2.3.

### 2.3 Página de venta armada por IA (la «ficha»)

`GET /tenant/storefront-page?slug={subdominio|slug}[&preview=token]` (600/min) → `PublicStorefrontPage`
(`tenant/storefront-page.service.ts`):

```
{ page: StorefrontPage | null,      // null = el cliente aún no publica; usar la página básica (ver 4.4)
  preview: boolean,
  facts: { orgName, eventName, eventSlug|null, startsAt, endsAt, timezone, showtimes[] ("HH:MM"),
           venue: { name, city, state, address, mapsUrl } | null,
           offers: [{ zone, name, price, description, available }] },
  brand: { name, wordmark, logoUrl, primary, secondary, accent|null },   // primary por omisión #1f2a5c
  assets: { "cover": url, "photo:0": url, … },
  tracking: { metaPixelId, tiktokPixelId, ga4Id, gtmId } }   // la app NO carga píxeles web
```

`StorefrontPage` (`packages/shared/src/storefront-page.ts`, `STOREFRONT_PAGE_VERSION = 1`):

- `theme: { fontPair: festiva|elegante|moderna|urbana|editorial, surface: claro|oscuro, hero: dividida|foto|cartel,
  motif: papel-picado|confeti|rayos|ondas|estrellas|ninguno, scene?: circo|concierto|teatro|feria|deporte|gala|sabor|charla|fiesta }`
- `hero: { kicker, titleLight, titleBold, intro, secondaryLabel, secondaryTarget (id de sección), image: {asset, alt}|null }`
- `sections[]`, unión por `type`: `stats` · `highlights` (variant a|b) · `feature` (variant a|b, flip) · `schedule` ·
  `tickets` (perks, upcoming) · `arrive` (hours, transport, faq, notice) · `final` · `lineup` · `gallery` · `band` · `marquee`
- `info?: { about[], audience, program[{time,title,detail}], transport[{title,detail}], rules[], faq[{q,a}], stats[],
  host, services[{title,detail}] }` → rutas «El evento», «Cómo llegar», «Preguntas» de la web (`AUTO_ROUTES`).
- `seo`, `sources`, `pending` (no se muestran).
- Íconos: solo `AUTO_ICONS` (30: mic, music, ticket, seat, qr, clock, calendar, pin, bus, car, parking, shield, star,
  food, drink, family, kids, ferris, flame, camera, gift, heart, sparkle, trophy, mask, accessible, info, pet, leaf, store).
- Imágenes: nunca URL libre; `asset` = `cover` | `photo:N` → `assets[...]`.
- **Precios, fechas, sede y boletos nunca salen de la ficha**: salen de `facts` / discovery.
- Validada en el servidor con las reglas del capataz (`validateStorefrontPage`, `PAGE_LIMITS`).

**Límite importante:** la ficha es **por organización** y describe su **evento principal** (`facts.eventSlug`: el
próximo no cancelado). Un cliente con 10 eventos tiene una ficha; los otros 9 eventos solo tienen los datos de
discovery (título, descripción, imagen, sede, ofertas).

Pares tipográficos de la web (`apps/web/app/layout.tsx`, todos OFL en Google Fonts):

| `fontPair` | Titular | Texto |
|---|---|---|
| festiva | Bebas Neue 400 | Space Grotesk |
| elegante | Playfair Display 700 | DM Sans |
| moderna | Outfit | Manrope |
| urbana | Anton 400 | Archivo |
| editorial | Fraunces | Instrument Sans |

Colores con contraste: `autoThemeTokens(brand, surface)` y `ensureContrast()` en el mismo archivo (texto ≥ 7:1 sobre
fondo, botón ≥ 4.5:1 con su letra, acento de texto ≥ 4.5:1; botón = primer color con saturación HSL ≥ 0.28 entre
accent → secondary → primary, si no coral `#e8473b`). **La app lo porta tal cual** (ver 4.2).

### 2.4 Cartelera, búsqueda y sede (por Host)

| Ruta | Parámetros | Respuesta (campos que usa la app) |
|---|---|---|
| `GET /discovery/events` | `q` ≤120, `city`, `category` (`MUSIC, SPORTS, THEATER, COMEDY, CONFERENCE, WORKSHOP, FESTIVAL, FAMILY, STANDUP, CINEMA, OTHER, ALL`), `venueSlug`, `when` (`ALL, WEEK, WEEKEND, MONTH`), `from`/`to` ISO, `limit` 1–100 (40), `cursor` (= `id` del último) | **arreglo** de `{ id, slug, title, description, image, bannerImage, posterAspect, startsAt, endsAt, doorsAt, status, sale, salesStartAt, salesEndAt, category, genre, currency, minPrice, maxPrice, venue {name, city, slug}, organization {name, slug}, offerCount, offers[{id, name, zone, basePrice (texto), remainingQuantity, isAvailable}] }`. Sin `nextCursor`: si llegan `limit` filas, pedir otra página con `cursor = última.id`. Solo `SCHEDULED, LIVE, RESCHEDULED` y ya anunciados. |
| `GET /discovery/events/:slug` | — | Evento completo + `venue` (todas las columnas: lat/long, address, phone, website), `organization {id, name, slug, logoUrl, bannerUrl, verified}`, `offers` disponibles, `seatMap { snapshotData }`, `salePhases`, `series {id, name, kind}`, `sale`, `queueEnabled`, `saleMode` (`general`/`map`), `storefront { maxPerOrder, buyerFields, metaDescription, hashtag, legalText, tracking }`, y columnas del evento (`transferAllowed`, `refundable`, `holdExpiration`, `maxTicketsPerOrder`, `metadata`…). |
| `GET /discovery/checkout-fields/:slug` | id o slug | `{ holderName: bool, holderId: bool, questions: [{label, required}], maxPerOrder }` |
| `GET /discovery/facets` | — | `{ cities: [{name, count}], categories: [{key, count}] }` |
| `GET /discovery/suggest` | `q` (≥ 2 letras), `limit` ≤ 12 | `[{ id, slug, title, startsAt, category, venue {name, city}, subtitle }]` |
| `GET /discovery/venues` · `/venues/:slug` | `limit` ≤ 60, `city` | sedes con `eventCount`; detalle con `events[]` |

`sale` (todas): `{ state: DRAFT|ANNOUNCED|PRESALE|ON_SALE|PAUSED|CLOSED|CANCELLED|PAST, canPurchase, message|null
(aviso del promotor, manda), countdownTo|null, requiresCode, nextChangeAt|null, activePhase {id, name, kind}|null }`.

`/search/*` (Host, `OptionalJwtAuthGuard`): `events?q&city&category&limit`, `facets`, `autocomplete?q`,
`trending?limit` (orden por compras de 7 días), `recommendations` (con sesión: misma categoría de la última compra;
sin sesión: trending). Son heurísticas SQL, no IA. **No usar `trending`/`recommendations` hasta 2.9-1.**

### 2.5 Mapa, inventario y apartados (por `eventId`, sin Host)

- `GET /inventory/:eventId/map` → `snapshotData` del mapa publicado (404 si no hay). `readSeatMap()` +
  `saleZonesFromMap(map, offers)` (`packages/shared/src/event-seat-map.ts`) → zonas `{ zone, offerId, name, color,
  kind: seated|standing|tables, price, remaining, soldOut, center{x,y}, outline[[x,y]], outlines[] }`. Liga: **slug de
  la sección = `offer.zone`**. Portar esta función (pura) a Kotlin/Swift con pruebas de vector.
- `GET /inventory/:eventId/availability` → `{ tickets: [{id, seatId, offerId, status, section, row, seatNumber}],
  activeHolds, statusCounts }`. `GET /inventory/:eventId/stream` (SSE) para vivo; respaldo: sondeo 10 s.
- `POST /inventory/holds` `{ eventId, seatIds?[], offerId?, quantity?, sessionId?, saleCode? }` +
  `x-queue-pass` → `{ holds[], expiresAt }`. `POST /inventory/holds/best-available` `{ eventId, offerId, quantity,
  contiguous?, sessionId?, saleCode? }` → `+ seats[{seatId, section, row, seatNumber, label}], mode: RESERVED|GA`.
  `DELETE /inventory/holds/:id?sessionId=`. Apartado web: **900 s** (o `event.holdExpiration`).
- `GET /3d/events/:eventId/interactive` existe pero trae `price: 0` y secciones con geometría ficticia: **no usar**.
  `POST /3d/.../recommendations` es solo personal.

### 2.6 Precio, códigos, fila, espera

Contratos completos en la ronda 8 §2 y §4: `POST /pricing/calculate-cart`, `POST /campaigns/validate-code
{code, eventId, userId}` → `{valid, discount, discountType, reason?}`, `promotionCode` en `POST /orders`,
`POST /queue/:eventId/join` y `GET /queue/:eventId/status?ticket=`, `POST /waitlist/join`.
`POST /orders` acepta además `attendees[]` (`{ name, idNumber, answers[] }`, mismo orden que los boletos) y
`items[]` (`OrderLineItemDto`) para varias ofertas en una orden.

### 2.7 Cuenta y compras

- Nativo soportado: con `X-Client-Platform: android|ios`, `POST /auth/login|register|refresh` devuelven
  `{ accessToken, user, refreshToken, expiresIn }` y `refresh` acepta `{ refreshToken }` en el cuerpo sin CSRF
  (`auth/native-client.ts`). Access 15 min, refresh 30 días, rotación con gracia de 30 s.
- **Usuarios globales** (correo único en toda la plataforma, rol `CUSTOMER`, sin organización) y `GET /orders/mine`
  **no filtra por cliente**: una cuenta ve sus compras de todos los clientes → base natural de la cartera
  multicliente. Limitaciones de la ronda 8 §3 siguen (sin verificación de correo, compras como invitado no salen).
- `POST /orders/recover {email}` (desplegado 20-12): por host; 202 siempre.

### 2.8 IA en la plataforma hoy

- **Puerta IA** (`ai-studio/llm/llm-client.service.ts`): proyecto `experiencebt`, **US$10/mes, 30 rpm**, tope
  16000 tokens de salida; modelo por omisión `claude-sonnet-5-5` en el servidor. Precios registrados: Haiku 5.5
  US$0.10/0.50, Sonnet 5.5 US$2/10 por millón.
- IA que ya existe, toda del lado del personal: estudio de página (genera y edita la ficha, ~US$0.01 con Haiku,
  ~US$0.055 con Sonnet), mapa desde plano, marca desde link/imagen, dominios, `ai-engine` (pronósticos, anomalías,
  fraude, resúmenes; roles `PROMOTER/ADMIN`).
- **No existe nada para el comprador**: `conversations` es la mesa del evento entre personal y promotor
  (`JwtAuthGuard + EventScopeGuard`), no un chat de soporte. No hay FAQ bot ni asistente.

### 2.9 Hallazgos de API (arreglar antes de que la app los use)

1. **[API CAMBIO, P1]** `GET /search/trending` y `/search/recommendations` no aplican `announcedFilter` (salen eventos
   con anuncio programado) y devuelven `event` con `include` completo (todas las columnas, incluida `metadata` con
   ajustes del promotor). Proyectar como `listEvents` y filtrar anunciados.
2. **[API CAMBIO, P1]** `GET /discovery/events/:slug` no filtra `status` (un `DRAFT` sale si se adivina el slug) y
   devuelve `venue` completo y `seatMap.snapshotData` entero (pesado en móvil). Filtrar `PUBLIC_STATUSES` y aceptar
   `?lite=1` sin `seatMap` (la app lo pide aparte en `/inventory/:eventId/map`).
3. **[API CAMBIO, P2]** `listEvents` sin `nextCursor`: aceptable (la app usa el último `id`).

---

## 3. Comparativa (lo que un comprador espera)

| Función | TM | DICE | Fever | Eventbrite | AXS | SeatGeek | App hoy | Ola |
|---|---|---|---|---|---|---|---|---|
| Inicio con cartelera, destacados, «esta semana» | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | 1 |
| Búsqueda con sugerencias, filtros (fecha, ciudad, categoría) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | 1 |
| Detalle con cartel, cartelera/lineup, sede, mapa, FAQ, políticas | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | parcial | 1 |
| Marca del organizador en su evento | – | – | ✓ | ✓ (páginas) | ✓ | – | – | 1 (diferenciador) |
| Mapa de zonas / asientos, mejor disponible | ✓ | – | parcial | parcial | ✓ | ✓ | – | 2 |
| Precio final con cargos desde el inicio | ✓ (MX por ley) | ✓ | ✓ | ✓ | ✓ | ✓ | ronda 8 | 2 |
| Temporizador del apartado | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | 2 |
| Códigos de preventa / promo | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | 2 |
| Apple Pay / Google Pay | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | P2 (depende pasarela) |
| Fila virtual | ✓ | – | – | – | ✓ | – | ✓ | — |
| Lista de espera | ✓ | ✓ | ✓ | ✓ | – | – | – | 2 |
| Favoritos / seguir organizador / «avísame» | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | solo calendario | 2 |
| Cuenta y cartera en varios teléfonos | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | 3 |
| QR rotativo sin señal | ✓ SafeTix | ✓ | – | – | ✓ | ✓ | ✓ | — |
| Wallet del sistema | ✓ | – | ✓ | ✓ | ✓ | ✓ | – | Saltar (QR rotativo) |
| Transferir boletos | ✓ | ✓ | – | ✓ | ✓ | ✓ | – | Saltar hasta pase por boleto |
| Push (apertura, cambios, día del evento) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | locales | 3 |
| Recomendaciones «para ti» | ✓ | ✓ | ✓ | ✓ | – | ✓ | – | 3 |
| Asistente / ayuda conversacional | parcial | ✓ (chat) | ✓ (chat) | parcial | – | – | – | 3 (IA) |
| Compartir evento | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | solo Info | 1 |
| Accesibilidad (lector, letra grande, contraste) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | todas |
| Inglés | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | – | P2 |
| Reseñas | – | – | ✓ | – | – | – | – | Saltar |

Lo que ninguno tiene y ExperienceBT sí puede: **cada cliente con su marca y su página generada por IA, publicada desde
el panel y vista en la app sin sacar versión nueva**. Ese es el argumento de venta.

---

## 4. Arquitectura de personalización multicliente

### 4.1 Una base de código, «ConfigCliente» en tiempo de ejecución

Modelo en la app (Kotlin `data/cliente/ConfigCliente.kt`, Swift `Data/Cliente/ConfigCliente.swift`):

```
ConfigCliente {
  host: String                        // "feriapuebla.experiencebt.com.mx"
  orgId, slug, nombre, wordmark?, logoUrl?, portadaUrl?
  marca: { primario, secundario, acento? }          // de /tenant/current.theme (o storefront-page.brand)
  soporte: { correo? }                              // theme.supportEmail
  pagina: StorefrontPage?                           // /tenant/storefront-page
  hechos: StorefrontEventFacts                      // facts
  imagenes: Map<String,String>                      // assets, ya absolutas
  banderas: { app.* de theme.featureFlags }         // ver abajo
  obtenidaEn: Instant, version: Int (de esquema local)
}
```

- **Carga:** al abrir, en paralelo `GET /tenant/current` y `GET /tenant/storefront-page?slug={theme.subdomain ?? slug}`
  contra el host del cliente. Cache en archivo por host (`clientes/{host}.json`); estrategia *stale-while-revalidate*:
  pintar con la copia y refrescar en segundo plano; refrescar si la copia tiene > 6 h o al volver a primer plano con
  > 30 min. Sin red y sin copia: usar la **copia empaquetada** (`assets/cliente.json` / `Resources/cliente.json`) que
  trae cada build (la Feria la trae siempre).
- **Banderas en `featureFlags`** (JSON libre ya expuesto, sin migración): `app.busqueda`, `app.mapa`,
  `app.asistente`, `app.listaEspera`, `app.codigos` (booleanos), `app.pestanas` (orden), `app.inicio`
  (`evento`|`cartelera`). Ausente = valor por omisión del casco. La app ignora llaves desconocidas.
- **[API NUEVA, P1]** `GET /tenant/app-config` (Host, 60/min): una sola llamada con lo de arriba + `etag`, para
  reducir latencia del primer arranque. Ola 1 funciona sin ella (dos llamadas).
- **Cliente HTTP por host**: `ApiCliente(host)` reemplaza al `Api` global; cada evento, orden y apartado lleva su
  `host`. Cabeceras comunes: `X-Client-Platform`, `Accept-Language: es-MX`, `User-Agent: ExperienceBT-Boletos/{ver}
  ({android|ios})`. Hosts permitidos: lista blanca de la build (`*.experiencebt.com.mx` + dominios del cliente); nunca
  seguir un host que venga en un enlace sin estar en la lista.

### 4.2 Marca del cliente sobre el canon «Cromo y escenario» (contraste automático)

El canon de la ronda 6 es el **casco neutro por omisión**: neutros, un solo acento, cromo como firma. El cliente solo
cambia **un papel**: el acento. Nunca cambia neutros, semánticos, tipografía de interfaz ni el QR.

| Token | ExperienceBT (por omisión) | Con marca del cliente | Regla |
|---|---|---|---|
| `fondo`, `superficie`, `superficie2`, `linea`, `texto`, `apagado` | canon ronda 6 | **iguales** | Neutros nunca se tiñen en el casco. |
| `acento` (primario, foco, selección) | canon: neutro tinta `#0B0D10` / `#F4F6F8` en marketplace; rosa en Feria | `brandAction` = primer color con saturación HSL ≥ 0.28 entre `accent → secondary → primary`; si ninguno, el del canon | Igual que `autoThemeTokens`. |
| `sobreAcento` | blanco | blanco si contraste(acento, #fff) ≥ 4.5, si no `#111111` | Botón ≥ 4.5:1 con su letra. Si ninguno pasa, `ensureContrast(acento, sobreAcento, 4.5)`. |
| `acento` en oscuro | `#FF3FA4` | `ensureContrast(brandAction, superficie oscura #111316, 4.5)` aclarando | Mismo tono, más luz. |
| `acentoTexto` (enlaces, cifras resaltadas) | = acento | `ensureContrast(acento, superficie, 4.6)` | Texto de acento ≥ 4.5:1. |
| `foco` (anillo) | acento | acento si ≥ 3:1 contra `fondo`, si no `texto` | WCAG 2.4.11/1.4.11. |
| `exito`, `aviso`, `error` | canon | **iguales** | Un rojo de marca nunca se confunde con error: si `brandAction` está a ΔE < 12 de `error`, se usa `error` solo con ícono + texto (ya lo hace el canon). |
| Superficie del evento (héroe y cabecera del pase) | foto + velo negro | `deep` = `ensureContrast(mix(primary, #05060a, .35), #fff, 9)`; texto blanco | Plano, sin degradados (`degradado-morado`). |
| Cromo | pase, marca | **marketplace:** se queda en el filo del pase (firma ExperienceBT). **Marca blanca:** filo del pase = `deep` plano | Nunca dorado. |
| QR | fondo blanco, módulos negros | **igual siempre** | El lector del torniquete manda. |

Reglas adicionales:
- **Un solo color de marca por pantalla**, en el primario. Nada de barras, pestañas o íconos de color (lección ronda 6).
- Barra inferior siempre monocroma.
- `page.theme.surface = oscuro` **no** fuerza oscuro en la app: el usuario elige Claro/Oscuro/Sistema (regla de Adam:
  claro por omisión). Solo el héroe del evento puede ir sobre `deep`.
- Logo: `wordmarkLogoUrl` > `logoUrl` > `wordmark` en Inter Tight 800 > `name`. Si el logo es oscuro sobre fondo
  oscuro (luminancia media < 0.2 en modo oscuro) mostrar sobre placa `superficie2` redondeada.
- **Implementación:** portar `hexToRgb`, `luminance`, `contrastRatio`, `mix`, `saturation`, `ensureContrast` y la
  parte de `autoThemeTokens` que se usa (`action`, `onAction`, `accentInk`, `deep`) a `ui/theme/MarcaCliente.kt` y
  `UI/MarcaCliente.swift`. **Prueba de vector:** un script en `packages/shared` genera `marca-vectores.json` (20
  marcas: grises, amarillo, rojo, cian, negro, Feria, `#1f2a5c`…) y las dos apps comparan su salida con ese archivo.

### 4.3 Tipografía del cliente

- La interfaz (botones, listas, datos, pase) **siempre** Inter / Inter Tight / JetBrains Mono (canon).
- **Solo los titulares del evento** (héroe y títulos de sección de la página IA) usan el titular del `fontPair`.
  Empaquetar los 5 titulares (Bebas Neue, Playfair Display 700, Outfit 700, Anton, Fraunces 700; ~600 KB en total,
  OFL) y nunca los de texto. Marca blanca: empaquetar solo el suyo.
- Límite de tamaño: titulares condensados (Bebas, Anton) en mayúsculas solo si ≤ 24 letras (regla
  `mayusculas-largas` de la web); si no, Inter Tight 800 en frase.

### 4.4 Página IA en nativo: catálogo de secciones

Pantalla «Evento» del evento principal = héroe + secciones de `page.sections` en orden, más pestañas internas
«Resumen · El evento · Cómo llegar · Preguntas» con `page.info`. Para eventos sin ficha (o `page = null`) se arma la
**página básica** igual que `basicPage(sf)` de la web (`apps/web/lib/tenant-page.ts`): héroe con portada, boletos,
cómo llegar y FAQ genérica. Componentes nuevos en `ui/evento/secciones/` y `UI/Evento/Secciones/`:

| `type` | Componente nativo | Notas |
|---|---|---|
| hero | `HeroEvento`: imagen (`cover`), kicker en etiqueta, `titleLight + titleBold` en **un** bloque, intro 3 líneas máx. (ver más), fecha en mono desde `facts` | Primario: «Comprar boletos» / «Avisarme cuando abra» según `sale`. Secundario (texto): `secondaryLabel` → desplaza a `secondaryTarget`. |
| stats | Fila de 3–4 cifras (valor mono, etiqueta 13) + `note` apagada | |
| highlights | a: carrusel horizontal de tarjetas con ícono; b: lista numerada con foto | 3/4/6 elementos. |
| feature | Tarjeta foto 16:9 + título con `accent` en `acentoTexto` + datos con ícono | `flip`/variantes no aplican en móvil. |
| schedule, lineup | Lista agrupada por día (fecha mono «sáb 25 abr»); lineup: los dos primeros en grande | Si `entries` vacío, no se pinta. |
| tickets | Perks con palomitas + **ofertas reales** de discovery con precio final + `upcoming` como chips «Próximamente» | Nunca precio de la ficha. |
| arrive | Tarjeta «Cómo llegar» (sede de `facts.venue`, «Abrir en Mapas» con `mapsUrl`), horario, transporte, acordeón FAQ, `notice` en franja informativa | |
| gallery | Carrusel de `photo:N` no usadas, visor a pantalla completa con zoom | ≥ 3 fotos o no se pinta. |
| band | Imagen a lo ancho con frase sobre velo | |
| marquee | Fila de chips estática (sin movimiento automático) | Movimiento reducido: siempre estático. |
| final | Tarjeta de cierre con el primario | Se omite si la barra fija de compra ya está visible. |
| **desconocido** | **No se pinta**; se registra `seccion_desconocida:{type}` en el log local | La app nunca falla por una sección nueva. |

- `page.version > 1` → la app usa la página básica + `info` si se puede leer, y muestra la página web en «Ver más en
  la web». Nunca un error.
- Validación local defensiva: recortar textos a `PAGE_LIMITS` (por si una ficha vieja viene larga), ignorar imágenes
  cuyo `asset` no exista en `assets`, ícono desconocido → `star`.
- Íconos: tabla `AUTO_ICONS` → Material Symbols Rounded (Android) / SF Symbols (iOS) en `ui/evento/IconoAuto.kt`,
  `UI/Evento/IconoAuto.swift` (ej. `ferris` → `attractions` / `ferriswheel`; `accessible` → `accessible` /
  `figure.roll`; `parking` → `local_parking` / `parkingsign`).
- Motivo y escena ilustrada (`motif`, `scene`): **P2**. En Ola 1 la superficie `deep` plana basta.
- Vista previa: un enlace `experiencebt://vista-previa?host=…&token=…` abre la ficha borrador
  (`?preview=`) solo en builds de depuración/TestFlight interno, para que el cliente vea su página en el teléfono.

### 4.5 Dos modos de distribución, un código

**(a) App ExperienceBT (marketplace).** Una app en las tiendas con los eventos de todos los clientes que acepten
salir. **La API no lo permite hoy**: todo discovery es por Host y el host corporativo da 404. Se necesita:

**[API NUEVA, P1 de Ola 3]** `GET /api/v1/marketplace/events` servido en `experiencebt.com.mx/api` (agregar el router
en Traefik):
- Query: los mismos de `DiscoveryEventsQueryDto` (`q, city, category, when, from, to, limit, cursor`).
- Alcance: organizaciones con `settings.marketplace.listed === true` (sin migración, decisión por cliente en el panel)
  y `settings.storefront.offline !== true`.
- Fila = fila de `listEvents` + `tenant: { host, slug, name, logoUrl, brand: { primary, secondary, accent } }`, donde
  `host` = `customDomain` (si tiene router `/api`) o `{subdomain}.experiencebt.com.mx`.
- Más `GET /marketplace/facets` y `GET /marketplace/suggest` con el mismo alcance. Throttle 120/min.
- La app usa `tenant.host` para todo lo demás (detalle, compra, pago): **cero cambios** en el resto de la API.

**(b) Marca blanca por cliente.** Mismo código, host fijo, ícono, nombre y colores propios. Cambios exactos:

Android (`apps/mobile-public/android/app/build.gradle.kts`):
```
flavorDimensions += "cliente"
productFlavors {
  create("experiencebt") { dimension = "cliente"; applicationId = "mx.experiencebt.boletos"
    resValue("string", "app_name", "ExperienceBT")
    buildConfigField("String", "MODO", "\"marketplace\"")      // o "cliente" mientras no exista la API (a)
    buildConfigField("String", "HOST_FIJO", "\"\"")
    manifestPlaceholders["hostEnlaces"] = "*.experiencebt.com.mx" }
  create("feria") { dimension = "cliente"; applicationId = "<decide Adam>"
    resValue("string", "app_name", "Feria de Puebla")
    buildConfigField("String", "MODO", "\"cliente\"")
    buildConfigField("String", "HOST_FIJO", "\"feriapuebla.experiencebt.com.mx\"")
    manifestPlaceholders["hostEnlaces"] = "feriapuebla.experiencebt.com.mx" }
}
```
- Por cliente: `src/<cliente>/res/mipmap-*/ic_launcher*` (ícono adaptativo), `src/<cliente>/res/values/colors.xml`
  (`splash_fondo`, `splash_icono`), `src/<cliente>/assets/cliente.json` (copia empaquetada de 4.1),
  `src/<cliente>/res/font/` (solo su titular). `AndroidManifest.xml`: `android:host="${hostEnlaces}"` en el
  `intent-filter` de App Links (Android acepta `*.` comodín). Esquema propio por cliente:
  `${applicationId}` como `android:scheme` en lugar de `experiencebt` fijo.
- Firma: un keystore de subida por app (en `C:\dev\secrets\experiencebt-app\<cliente>\`, nunca en el repo).

iOS (`apps/mobile-public/ios/project.yml` + `ios/Clientes/<cliente>.xcconfig`):
```
// Clientes/Feria.xcconfig
PRODUCT_BUNDLE_IDENTIFIER = <decide Adam>
INFOPLIST_KEY_CFBundleDisplayName = Feria de Puebla
ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon-Feria
EBT_MODO = cliente
EBT_HOST_FIJO = feriapuebla.experiencebt.com.mx
CODE_SIGN_ENTITLEMENTS = Clientes/Feria.entitlements   // applinks:feriapuebla.experiencebt.com.mx
DEVELOPMENT_TEAM = <del cliente o de ExperienceBT, ver decisión>
```
- XcodeGen: `targetTemplates` `Boletos` + un target por cliente (`Boletos-ExperienceBT`, `Boletos-Feria`) con
  `configFiles` apuntando a su xcconfig y recursos `Clientes/<cliente>/` (íconos, `cliente.json`, fuente).
  `Info.plist`: `EBTModo = $(EBT_MODO)`, `EBTHostFijo = $(EBT_HOST_FIJO)`, `CFBundleURLSchemes = $(PRODUCT_BUNDLE_IDENTIFIER)`.
  Marketplace: `applinks:*.experiencebt.com.mx` (iOS acepta comodín de subdominio).
- Web: `apps/web/lib/app-links.ts` hoy tiene un `APP_ID` fijo. **[WEB CAMBIO, P0 de Ola 1]**: `assetlinks.json` y
  `apple-app-site-association` deben listar la app marketplace **y** la app de marca blanca del host
  (`theme.featureFlags.app.androidId/iosId` o variables por host).
- CI (`.github/workflows/mobile-public.yml`): matriz `cliente: [experiencebt, feria]`; capturas por cliente en
  `boletos-{android,ios}-capturas-{cliente}-{n}`. Alta de un cliente nuevo = carpeta de recursos + flavor/target +
  `cliente.json`, sin tocar código.
- **Ojo App Store 4.2.6:** Apple rechaza apps hechas desde plantilla publicadas por el proveedor de la plantilla en
  nombre de varios clientes; cada app de marca blanca debe subirse **desde la cuenta de desarrollador del cliente**
  (Google Play tiene una regla parecida de contenido repetitivo). Decisión de Adam (§8).

### 4.6 IA en la app

**Con lo que ya existe (sin API nueva):**
1. **Página IA del cliente en nativo** (4.4): el cliente la genera y publica en el panel, la app la muestra al
   siguiente arranque. Es la automatización más visible y cuesta cero en la app.
2. **Copy de la app desde la ficha:** beneficios (`tickets.perks`), FAQ (`info.faq` + `arrive.faq`), cómo llegar
   (`info.transport`), reglas (`info.rules`), «para quién» (`info.audience`). Esto reemplaza el copy fijo de
   `Catalogo.kt` (atracciones, vivencias, cifras, preguntas).
3. **Orden de la cartelera:** «Lo más buscado» con `search/trending` **después** de 2.9-1.

**[API NUEVA, Ola 3, P1] Asistente del evento** («Pregúntale a {evento}»):
- `POST /api/v1/assistant/ask` (Host → org; sin sesión). Cuerpo: `{ eventSlug?, question (≤ 300), history?
  [{role, text}] (≤ 6), orders? [{ publicId, token }] (≤ 5, las de la cartera), locale: "es-MX" }`.
- Respuesta: `{ answer (≤ 120 palabras), actions: [{ type: "abrir_boleto"|"comprar"|"como_llegar"|"contacto"|"recuperar",
  publicId? }], sources: ["faq:3", "facts.venue", "order:ABC123"], confidence: "alta"|"baja", usage? }`
  (structured outputs).
- Contexto que arma el servidor (la IA no busca en internet ni llama herramientas abiertas): `facts`, `page.info`
  (faq, rules, transport, services, program), `storefront.legalText`, políticas del evento (`refundable`,
  `transferAllowed`, reingreso), y **por cada orden con token válido** (`auth/order-capability.ts`): estado, folio,
  cantidad y fechas — nunca llaves HMAC, códigos ni datos de otro comprador. Sin token válido → no hay datos de orden.
- Reglas del prompt: responder solo con el contexto; si no está, `confidence: baja` + acción «contacto»; nunca
  prometer reembolsos ni inventar precios; precios solo de `facts.offers`/discovery.
- Modelo: `claude-haiku-5-5`, effort low, `cacheSystem: true` (el contexto del evento se repite). Costo estimado
  ~3 000 tokens de entrada (90 % en caché) + 250 de salida ≈ **US$0.0002 por pregunta** → 10 000 preguntas ≈ US$2.
- Límites: `@Throttle` 10/min por IP; 40/día por `X-Device-Id` (UUID de instalación, en hash); por organización
  `settings.assistant.monthlyUsd` (por omisión US$2) medido con `usageCostUsd`; global con variable
  `ASSISTANT_ENABLED`. Al pasar cualquier tope → 429 `{ code: "ASSISTANT_LIMIT" }` y la app cae a la **búsqueda local
  en FAQ** (coincidencia de palabras sobre `info.faq` y `arrive.faq`, sin red) + «Contactar soporte».
- Caché: respuestas sin datos de orden por `(orgId, pregunta normalizada)` 24 h en Redis.
- Puerta IA: hoy US$10/mes y 30 rpm **compartidos con el estudio de páginas**: proyecto aparte
  `experiencebt-asistente` o subir el tope (decisión de Adam).
- Registro: guardar pregunta (sin correo ni folio), `confidence` y si terminó en «contacto», para que el panel muestre
  al promotor «Preguntas que tu FAQ no responde» y la IA del estudio las agregue a la ficha → el ciclo se automatiza.

**[API NUEVA, Ola 3, P2]** Avisos push redactados por IA en el panel (el promotor escribe «abre la preventa mañana»,
la IA propone título/cuerpo dentro de límites, el promotor aprueba). Depende de push (§5, 3.3).

---

## 5. Backlog por olas

Formato: **Prioridad** · Pantallas · Estados · Copy (es-MX) · API · Bordes. P0 = sin esto no es premium; P1 = suma
fuerte; P2 = después; Saltar = con razón.

### Ola 1 — casco guiado por datos, marca blanca, varios eventos

Objetivo: cualquier cliente con su host, marca y ficha se ve bien en la app sin programar; la Feria queda idéntica.
Orden: 1.1 → 1.2 → 1.8 → 1.3 → 1.4 → 1.5 → 1.6 → 1.7 → 1.9 → 1.10 → 1.11 → 1.12.

**1.1 ConfigCliente y API por host — P0**
- Código: `data/cliente/` (`ConfigCliente`, `RepositorioCliente` con cache y copia empaquetada), `ApiCliente(host)`;
  `Catalogo.kt`/`.swift` se reducen a «copia empaquetada de la Feria» (`cliente.json`) y se borran los textos fijos.
- Estados: cargando sin copia (esqueleto del inicio, nunca pantalla en blanco > 300 ms); con copia (pinta de
  inmediato); host caído con copia (pinta + nada más); sin copia ni red: «No pudimos cargar {nombre}. Revisa tu
  conexión.» + «Reintentar».
- API: `GET /tenant/current`, `GET /tenant/storefront-page?slug=`. 404 «Tenant not found» en un host de la lista →
  registrar y usar la copia empaquetada (no tumbar la app).
- Bordes: `theme = null` (cliente sin personalización) → canon neutro; `brand.primary = #1f2a5c` por omisión →
  tratar como «sin marca» si `theme` es null; URLs relativas de imágenes → absolutas con el host.
- Prueba: la Feria con la copia empaquetada y sin red produce las mismas capturas que la ronda 8.

**1.2 Marca del cliente con contraste automático — P0**
- Código: `ui/theme/MarcaCliente.kt` / `UI/MarcaCliente.swift` (4.2), `CompositionLocal`/`Environment` con los tokens;
  el tema actual recibe `acento`, `sobreAcento`, `acentoTexto`, `foco`, `deep` desde la marca.
- Estados: claro/oscuro/sistema × con/sin marca.
- Prueba: vectores compartidos (4.2) en `testDebugUnitTest` y XCTest; capturas con 3 marcas de prueba (amarilla
  `#FFD400`, negra `#000000` + gris, roja `#D0021B`) y la Feria. Capataz: ningún texto < 4.5:1.

**1.3 Inicio: evento único o cartelera — P0**
- Regla: `app.inicio` o, sin bandera, por conteo de `GET /discovery/events?limit=40`: 1 evento → Inicio = héroe del
  evento (como hoy); ≥ 2 → cartelera.
- Cartelera, de arriba abajo: título grande con logo del cliente; tarjeta «Tu próximo acceso» si hay boleto vigente
  (pase miniatura + «Abrir QR»); **Destacado** (evento principal `facts.eventSlug`, cartel 4:5 o `posterAspect`, fecha
  mono, precio «Desde $350» con cargos de 1.6, pastilla de venta); fila de chips de categoría desde `/discovery/facets`
  (solo las que tienen eventos, «Todo» primero); «Esta semana» (`when=WEEK`, carrusel, se oculta si vacío);
  «Próximos» (lista con tarjeta horizontal: cartel 72×96, título 2 líneas, «vie 16 may · Auditorio Metropolitano»,
  «Desde $450»), paginada por `cursor`.
- Categorías es-MX: MUSIC «Conciertos», SPORTS «Deportes», THEATER «Teatro», COMEDY «Comedia», STANDUP «Stand-up»,
  CONFERENCE «Conferencias», WORKSHOP «Talleres», FESTIVAL «Festivales», FAMILY «Familiar», CINEMA «Cine», OTHER «Más».
- Pastillas de venta (de `sale`): ON_SALE «A la venta» (éxito), PRESALE «Preventa» (acento), ANNOUNCED «Muy pronto»,
  PAUSED «Venta en pausa», CLOSED «Venta cerrada», CANCELLED «Cancelado» (error), PAST oculto; `sale.message` manda
  sobre el texto; `remainingQuantity` total < 10 % → «Últimos boletos».
- Estados: cargando (esqueleto de 3 tarjetas), vacío («{nombre} aún no tiene eventos a la venta. Te avisamos cuando
  publique uno.» + «Avisarme» local), error con copia (pinta copia + franja «Sin conexión · Actualizado hace 2 h»).
- Jalar para actualizar.

**1.4 Detalle de evento genérico — P0**
- Entrada: tarjeta de la cartelera, enlace `https://{host}/events/{slug}` (App Links), búsqueda.
- API: `GET /discovery/events/:slug` (con `?lite=1` cuando exista) + `GET /discovery/checkout-fields/:slug` al comprar.
- Contenido: cartel/portada (`bannerImage` > `image` > `cover`), título, fecha y hora en mono con zona
  `America/Mexico_City` («sáb 25 abr 2027 · 20:30»; si `endsAt` en otro día «22 abr – 9 may»), `doorsAt` «Puertas
  19:00», sede con «Cómo llegar» (lat/long o dirección → Mapas), organizador (`organization.name`, insignia
  «Verificado» si `verified`), descripción con «Ver más», boletos (ofertas con precio final, agotadas al final con
  «Agotado»), políticas (filas: «Reembolsos: No» si `refundable` false; «Transferible: No» si `transferAllowed` false;
  `storefront.legalText` en hoja «Términos del evento»), si es el evento principal → secciones IA (1.5).
- Barra fija inferior: «Desde $450» mono + primario según `sale`: `canPurchase` → «Comprar boletos»;
  `requiresCode` → «Tengo un código» (Ola 2); ANNOUNCED/PRESALE sin código → «Avisarme» (aviso local a
  `salesStartAt`/`nextChangeAt`/`countdownTo`); CLOSED/PAUSED → texto de `sale.message` sin primario; agotado →
  «Unirme a la lista de espera» (Ola 2).
- Acciones de barra superior: compartir (`https://{host}/events/{slug}`), calendario.
- Bordes: `CANCELLED`/`RESCHEDULED` → franja arriba («Este evento fue cancelado. Si compraste, te escribiremos al
  correo de tu compra.» / «Cambió de fecha. Tus boletos siguen siendo válidos.»); evento sin imagen → `deep` con
  título; 404 → «Este evento ya no está disponible» + «Ver otros eventos».

**1.5 Secciones de la página IA en nativo — P0**
- Catálogo de 4.4 con pestañas internas «Resumen · El evento · Cómo llegar · Preguntas» (las tres últimas solo si
  `info` trae contenido).
- Prueba: fichas reales de producción de la Feria y de 2 clientes de prueba (`pruebapayasos`, `prueba-noche`)
  guardadas como fixtures; una ficha con `type: "video"` inventado no rompe; capturas 360×780 y 430×932.

**1.6 Comprar genérico (varias ofertas, campos por boleto, tope) — P0**
- Generaliza «Comprar» de la Feria: lista de ofertas con selector por oferta (48 dp), suma total con
  `pricing/calculate-cart` (ronda 8 4.1) usando `items[]`, tope `maxPerOrder ?? maxTicketsPerOrder ?? 10` con
  aviso «Máximo 6 boletos por compra».
- Si `checkout-fields` pide datos: paso «Datos de los asistentes» (un bloque por boleto: «Boleto 1 · General»;
  «Nombre completo» si `holderName`; «Identificación» si `holderId`; cada `question.label` con «(opcional)» si no es
  requerida; límites `ATTENDEE_LIMITS` 120/30/200) → `attendees[]` en `POST /orders`.
- La compra de un evento usa **su host** para `payments/config`, holds, orden y fila.
- La pestaña «Comprar» desaparece en modo cartelera (se compra desde el detalle); en modo evento único se queda.

**1.7 Info y soporte desde la config — P0**
- Info lee: `soporte.correo` (`theme.supportEmail`) → «Escribir a soporte»; si no hay, contacto de ExperienceBT;
  términos/privacidad → `https://{host}/terminos` y `/privacidad`; «Preguntas» desde `info.faq`; «Cómo llegar» desde
  `facts.venue` + `info.transport`. Fila «Acerca de esta app»: «{nombre} · Boletos con ExperienceBT».

**1.8 Cartera de varios eventos y hosts — P0**
- `OrdenGuardada` gana `host`, `eventoSlug`, `eventoTitulo`, `inicia`, `marca` (copia de colores para pintar sin red).
  Migración: entradas viejas → `host = feriapuebla.experiencebt.com.mx`.
- Mis boletos: «Próximos» (agrupado por evento, el más cercano arriba) y «Pasados» (plegado). El pase toma la marca
  de su evento (cabecera `deep`, logo del cliente), el QR no cambia.
- Recuperar por correo (ronda 8 4.6): en marketplace, preguntar «¿De qué evento?» (lista de clientes de la
  cartelera) porque `/orders/recover` es por host.

**1.9 Enlaces de cualquier host — P0**
- App Links / Universal Links con comodín `*.experiencebt.com.mx` (marketplace) o el host fijo (marca blanca), rutas
  `/orders/*` y `/events/*`. `leerEnlace` valida el host contra la lista blanca; esquema propio por app.
- **[WEB CAMBIO]** `app-links.ts`: listar varias apps (4.5) y agregar `/events/*` a `APP_PATHS`.

**1.10 Builds por cliente — P0**
- Flavors y xcconfig de 4.5 con dos clientes: `experiencebt` (modo cliente apuntando a la Feria hasta que exista la
  API de marketplace) y `feria`. CI con matriz y capturas por cliente.

**1.11 Búsqueda — P1 (P0 en marketplace)**
- Ícono de lupa en la cartelera (solo si hay ≥ 6 eventos o `app.busqueda`). Pantalla: campo con foco, recientes
  (locales, 8), sugerencias con `GET /discovery/suggest?q=` (debounce 250 ms, ≥ 2 letras), resultados con
  `GET /discovery/events?q=` y filtros en hoja: Fecha (Hoy · Este fin · Este mes · Elegir fechas → `from/to`), Ciudad
  (`facets.cities`), Categoría. Sin resultados: «No encontramos “{q}”. Prueba con el nombre del artista o la sede.»

**1.12 Accesibilidad y acabado — P0 (todas las olas)**
- Lector de pantalla: tarjeta de evento se lee «{título}, {fecha}, {sede}, desde {precio}, {estado}»; secciones IA con
  encabezados semánticos; imágenes con `alt` de la ficha. Letra del sistema hasta 2.0. Objetivos ≥ 48. Movimiento
  reducido sin carruseles automáticos.

### Ola 2 — compra premium

**2.1 Mapa de zonas — P0** (eventos con `saleMode = map`)
- API: `GET /inventory/:eventId/map` + `readSeatMap`/`saleZonesFromMap` portados; disponibilidad con `availability` y
  SSE `stream` (respaldo sondeo 10 s).
- Pantalla «Elige tu zona»: plano 2D (Canvas / SwiftUI `Canvas`) con contornos `outlines` rellenos del color de zona
  al 85 % (agotada en `superficie2` rayada), zoom y arrastre, escenario arriba; lista debajo sincronizada
  («VIP · $1,200 · Quedan 34»). Tocar zona → hoja con precio final, cantidad y «Continuar». Lector de pantalla: la
  lista es la vía principal; el plano es decorativo con resumen.
- Bordes: mapa sin zonas ligadas → caer a lista de ofertas; zona `soldOut` no seleccionable.

**2.2 Asientos numerados y «Mejor disponible» — P1**
- Zona `seated`: vista de asientos con estado (`available`/`held`/`sold`/`blocked`), selección hasta el tope →
  `POST /inventory/holds { eventId, seatIds }`; botón «Mejores lugares disponibles» →
  `POST /inventory/holds/best-available { eventId, offerId, quantity, contiguous: true }` → muestra
  «Sección B · Fila 4 · Asientos 11–12» con «Aceptar» / «Buscar otros» (libera con `DELETE /inventory/holds/:id`).
- 409/asiento tomado: «Alguien apartó ese lugar hace un momento. Elige otro.» y refrescar disponibilidad.

**2.3 Temporizador del apartado — P0**
- Tras el apartado: barra superior «Tus boletos están apartados · 14:32» (mono) con `expiresAt`; a 2 min, aviso
  háptico + «Te quedan 2 minutos»; al vencer: hoja «Se liberaron tus boletos» + «Volver a intentarlo». Al salir de la
  compra: `DELETE /inventory/holds/:id?sessionId=` (con `sessionId` UUID por compra).

**2.4 Códigos (promoción y preventa) — P0**
- Campo plegable «¿Tienes un código?» (ronda 8 5.2) y, si `sale.requiresCode`, el código es el primer paso:
  «Esta preventa necesita un código» → `saleCode` en holds; error del apartado → «El código no es válido para esta
  preventa.»

**2.5 Lista de espera — P1** (ronda 8 §6, ahora en el detalle de cualquier evento agotado).

**2.6 Favoritos y avisos por evento — P1**
- Corazón en tarjeta y detalle (local, por `host+slug`); pestaña/filtro «Guardados». Al guardar un evento ANNOUNCED o
  PRESALE: aviso local en `salesStartAt`/`nextChangeAt` («{evento} ya está a la venta»). Sin API.

**2.7 Funciones y horarios — P1**
- Eventos con `facts.showtimes` o `series`: selector de función/día antes de las ofertas («Elige día y hora»), chips
  con fecha mono.

**2.8 Métodos de pago — P1 / Apple Pay y Google Pay — P2**
- SPEI/OXXO como ronda 8 5.3. Pago nativo del sistema solo si la pasarela del cliente (CentumPay / Mercado Pago)
  acepta el token de Apple/Google Pay por API; hoy el cobro es una página de la pasarela. Investigar con CentumPay.

**2.9 Compartir y calendario por evento — P0 (barato)**: en detalle y cartelera (toque largo).

### Ola 3 — cuenta, IA, push, marketplace

**3.1 Cuenta y cartera entre teléfonos — P1** (ronda 8 5.1 + **[API]** `DELETE /auth/me`, `emailVerified`, logout
nativo). Con cuenta global, `GET /orders/mine` trae compras de **todos** los clientes → la cartera multicliente se
llena sola. Iniciar sesión con Apple obligatorio si se agrega Google.

**3.2 Asistente del evento — P1** (4.6). Entrada: botón «Pregúntale a {evento}» en el detalle y en Info, y «¿Necesitas
ayuda?» en el boleto. Pantalla de chat nativa: sugerencias iniciales desde las 3 primeras `info.faq`; respuestas con
botones de acción; pie fijo «Respuestas generadas con IA a partir de la información del evento. Para tu compra,
también puedes escribir a soporte.» Sin red o 429: búsqueda local en FAQ.

**3.3 Push remoto — P1** **[API NUEVA]**: `POST /devices { token, platform, host, topics[] }` y
`DELETE /devices/:token`; envío desde el worker con FCM (Android) y APNs (iOS); temas: `evento:{id}:venta`,
`orden:{publicId}` (cambios de estado, «Hoy es tu evento»). Necesita proyecto Firebase y llave APNs de Adam.

**3.4 Modo marketplace — P1** con `GET /marketplace/*` (4.5-a). Inicio con cartelera de todos los clientes listados,
filtro por ciudad cercana (sin GPS: ciudad elegida), «Organizadores» que sigues.

**3.5 «Para ti» — P1**: orden local de la cartelera por categorías y organizadores de la cartera y favoritos (sin IA
ni costo); con sesión, `search/recommendations` tras 2.9-1.

**3.6 Inglés — P2**: textos de la app en `strings.xml`/String Catalog ya separados; la ficha IA solo está en
español (pedir a la IA del estudio una versión `en` sería API nueva).

**3.7 Widgets / Live Activity — P2** (ronda 8 §6). **Transferencias — Saltar** hasta que exista pase por boleto
(`GET /tickets/:id/pass`). **Wallet del sistema — Saltar** (no rota HMAC). **Reseñas — Saltar** (sin moderación;
riesgo legal). **Onboarding de tutorial — Saltar**.

---

## 6. Cambios fuera de la app que pide esta ronda

| # | Cambio | Ola | Tamaño |
|---|---|---|---|
| 1 | **[WEB]** `app-links.ts` con varias apps y `/events/*` | 1 | chico |
| 2 | **[API]** `discovery/events/:slug`: filtrar estados públicos + `?lite=1` | 1 | chico |
| 3 | **[API]** `search/trending|recommendations`: anunciados + proyección pública | 1 (antes de usarlas) | chico |
| 4 | **[API]** `GET /tenant/app-config` (una llamada) | 1–2 | chico |
| 5 | **[API]** `GET /marketplace/events|facets|suggest` + `settings.marketplace.listed` en el panel + router Traefik en `experiencebt.com.mx/api` | 3 | medio |
| 6 | **[API]** `POST /assistant/ask` + topes + panel «Preguntas sin respuesta» | 3 | medio |
| 7 | **[API]** `POST/DELETE /devices` + envío FCM/APNs en el worker | 3 | medio |
| 8 | **[API]** `DELETE /auth/me`, `emailVerified`, logout con `refreshToken` en el cuerpo (ronda 8 §7) | 3 | chico |
| 9 | Verificar router `/api` de Traefik para cada cliente que entre a la app | 1 | operación |

Todos requieren desplegar con el sí de Adam.

## 7. Cómo se mide el 10

- Capturas de CI por cliente: Feria (idéntica a ronda 8), cliente con ficha IA completa, cliente sin ficha (página
  básica), cliente con marca amarilla y con marca negra; claro y oscuro; 360×780 y 430×932; letra 2.0.
- Pruebas unitarias: vectores de marca (4.2), parseo de `StorefrontPage` (sección desconocida, versión 2, imagen
  inexistente), `saleZonesFromMap` portado con el mismo vector que `packages/shared`, migración de cartera sin host,
  paginación por `cursor`, decisión «evento único / cartelera».
- Capataz visual y de contraste: ningún texto < 4.5:1 en ninguna marca de prueba; un solo color de marca por pantalla.
- Prueba de cliente nuevo: dar de alta un cliente en el panel, generar y publicar su ficha, agregar su host a la
  lista y su carpeta de build: aparece en la app **sin tocar código Kotlin/Swift**.

## 8. Decisiones que solo Adam puede tomar

1. **Qué es la app que ya existe (`mx.experiencebt.boletos`, aún sin publicar):** ¿la app ExperienceBT (marketplace,
   ícono ExperienceBT, varios clientes) o la app de la Feria con su nombre e ícono? Recomendación: publicar
   `mx.experiencebt.boletos` como **ExperienceBT** en modo cliente apuntando a la Feria para el 15-01, y la de marca
   blanca solo cuando un cliente la pague.
2. **Cuenta de tiendas de las apps de marca blanca:** Apple 4.2.6 exige que cada app hecha desde plantilla se publique
   desde la cuenta de desarrollador **del cliente**. ¿Se ofrece así (el cliente paga su cuenta de US$99/año y nos da
   acceso) o solo se ofrece la app ExperienceBT?
3. **Qué clientes salen en la app ExperienceBT** (marketplace): ¿opt-in por cliente (`settings.marketplace.listed`) o
   todos por omisión? ¿Cobra distinto salir en el marketplace?
4. **Cuánto puede cambiar un cliente la app:** recomendación = solo el color del botón principal, su logo y el
   titular de su evento (contraste automático); nada de fondos, letras de interfaz ni barra. ¿De acuerdo?
5. **Asistente IA del comprador:** ¿se construye? Si sí: proyecto aparte en la Puerta IA o subir el tope actual
   (US$10/mes, 30 rpm, compartido con el estudio de páginas), y tope por cliente (propuesta US$2/mes incluido).
6. **Push remoto:** crear proyecto de Firebase y llave APNs (cuentas de Adam).
7. **Desplegar los cambios de API/web de §6** (cada uno con su respaldo).
8. **Inglés:** ¿hace falta para algún cliente (turismo, conciertos internacionales) o se queda en P2?
