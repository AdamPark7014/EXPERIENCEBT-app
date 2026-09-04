# ExperienceBT plataforma — plan de fusión

**Repo cabeza:** este (`EXPERIENCEBT-app`).  
**Motor:** PUMPKIN-app (45 modelos, Mercado Pago, taquilla, scanner, worker).  
**No es el motor:** el Nest actual (una tabla `registrations`) ni BOLETERA-app (hermano; se cosecha después).

Fecha de este documento: 2026-09-03.

---

## Decisiones ya cerradas

| Tema | Decisión |
|------|----------|
| Cutover DNS apex + `admin.` | **Al final.** Hoy `@` / `www` / `admin` / `demo` / `panel` = DigitalOcean `147.182.128.128`. Terror ya está en Hetzner `5.78.215.109`. |
| Entrada casa del terror | **Turno con cupo** (slot). v1 = un `Event` PUMPKIN por ventana dentro de un `EventSeries`. |
| Roles | `admin.` = TI ExperienceBT (todos los clientes). `manager.{evento}.` = organizador de ese evento. |
| Demo FICTI | Entra al admin como **cliente**, con org + evento + registros. `demo.` y `panel.` **siguen vivos** en DO hasta que el admin los sirva. |
| Formulario Elisa | Se retira. No se toca la carpeta `EVENTO-ELISA-app` para mapear tablas (el importador vive aquí). |
| Dump gafetes | Obligatorio **antes** de apagar Flask. Bloqueado: la llave `id_ed25519_nexara_hetzner` da `Permission denied` en el droplet DO. Falta la llave de `root@147.182.128.128`. |
| Fusión | Copiar el monorepo PUMPKIN **dentro de este repo** (pnpm + turbo). El registro TS queda como paquete `apps/registro-*` para importar demo, no como home corporativa. |
| Marca corporativa | Negro / blanco / plata. Los storefronts de evento usan `TenantTheme` (terror no tiene que ser plata). |
| Cookies | **Host-only.** Quitar `COOKIE_DOMAIN=.experiencebt.com` que hoy trae `deploy/pumpkin-compose.yml`. |
| TLS | HTTP-01 por host (Traefik v2.11 + LE). Sin wildcard. Staging ACME en el primer `up`. |
| Pagos | Mercado Pago Checkout. `X-Idempotency-Key` en payments/orders/refunds. Cargo por servicio **separado vs incluido** se decide **antes** de la primera venta del evento. |
| QR v1 | Seguir el secreto HMAC de PUMPKIN. Ed25519 (pretix_sig1) es fase post-80%. |

---

## Mapa DNS real (2026-09-03)

Zona viva: **`experiencebt.com.mx`** (GoDaddy). `experiencebt.com` **no resuelve** (NXDOMAIN) — no usarlo en Traefik.

| Host | IP | Debe servir |
|------|-----|-------------|
| `@` `www` | DO 147.182.128.128 | Sitio corporativo (hoy Flask gafetes — se apaga en cutover) |
| `admin` | DO | Panel plataforma (hoy Flask/viejo; después PUMPKIN admin con rol platform) |
| `demo` `panel` | DO | Cliente FICTI — **no apagar** |
| `terror` `taquilla.terror` `manager.terror` | Hetzner 5.78.215.109 | Evento casa del terror |
| Certs LE huérfanos en Traefik | `pumpkin.` `app.` `taq.` | Stack PUMPKIN **no está corriendo**. Reciclar imágenes, no esos hosts. |

Hetzner ahora: Traefik + Nexara/Arta/Acrobat/… **cero** contenedores ExperienceBT/PUMPKIN.

---

## Arquitectura objetivo

```
GoDaddy A records
        │
        ├─ DO  (hasta cutover)     apex, www, admin, demo, panel
        └─ Hetzner Traefik :443    terror, taquilla.terror, manager.terror
                                         │
                    ┌────────────────────┼────────────────────┐
                    │                    │                    │
                 ebt-web            ebt-taquilla         ebt-manager
                 storefront              POS              organizador
                    │                    │                    │
                    └────────── ebt-api + ebt-worker ─────────┘
                                      │
                               Postgres + Redis
```

Parseo de Host: `packages/shared/src/host-routing.ts` (`parseExperienceHost`).  
Sustituye `labels[0]` de `PUMPKIN-app/apps/api/src/modules/tenant/tenant.service.ts`.

Alta de un cliente en `admin.`: crea `Organization` + `TenantTheme.subdomain` + tres hostnames + (más adelante) labels Traefik. Con ≤12 eventos/año, HTTP-01 no choca el tope LE de 50 certs/semana.

Auth: cookie host-only por app. Cruce admin↔taquilla = token de un solo uso, no cookie compartida. `serverActions.allowedOrigins` debe listar los hosts de 4 labels (`taquilla.terror.experiencebt.com`), no un solo `*.experiencebt.com` si Next lo interpreta como un nivel.

Config pública: nada de `NEXT_PUBLIC_*` que cambie por tenant; el server lee `Host` y pasa tema al cliente. API relativa `/api/...` por el mismo host.

---

## Qué se copia de PUMPKIN (orden)

1. `packages/database` (schema Prisma) + migraciones  
2. `apps/api` + `apps/worker`  
3. `apps/web` `apps/admin` `apps/taquilla`  
4. `packages/{payments,shared,venue-engine}` según imports  
5. `docker/*` Dockerfiles  
6. Parche: `parseExperienceHost` en TenantService; quitar `DEMO_TENANT_SLUG=pumpkin-zone` en prod  
7. Seed terror: org `terror`, theme subdomain `terror`, EventSeries de turnos  
8. `apps/corporate` nuevo: landing negro/blanco/plata (se publica en apex **solo** en cutover; hasta entonces `corporate.` opcional o preview por IP)

Qué se conserva de este repo: importador legacy, assets `_brand_from_flask/`, scanner Zebra TC21 (DataWedge ≥6 ms), runbooks de dump Flask.

Qué no se fusiona: BOLETERA-app entero. Solo se vuelve a cosechar worker/e2e si PUMPKIN quedó corto.

---

## Modelo de producto (terror)

- `EventSeries` = temporada / noche recurrente.  
- Cada turno = `Event` (`startsAt`/`endsAt`, `totalCapacity`, hold 10–15 min Redis que **sí** devuelve stock — el TTL solo no basta).  
- `Offer` por tipo (general, estudiante, acceso prioritario 1.5–2×).  
- Ticket any-time (si lo piden) = oferta con cuota global, `slot` nulo.  
- Capacidad: grupos 8–10, 300–640 pax/noche típico haunt; **no** forzar 300/h si el recorrido es de 200/h.

---

## Comercial / fiscal (investigación 2026-09-03)

Boleteras MX no publican un tarifario estable (Boletia 10% vs 12%+$5; Passline sin primaria). ExperienceBT como boletera propia:

- Cargo al comprador, organizador cobra el precio de cara (modelo “Separado”).  
- IVA 16% sobre el cargo, no sobre el boleto si califica LIVA 15-XIII **y** el municipio grava ≥8% (Puebla: impuesto de diversiones 8%). Confirmar con contador clave SAT (90131504 vs 90151500).  
- CFDI global de público en general.  
- Lineamientos Profeco 19-02-2026: **solo** conciertos >20k; igual hay que mostrar precio total con cargos desde el primer paso.  
- MP Checkout MX: 3.49% al instante + IVA (página oficial); el $4 fijo está confirmado en Link de Pago, **no** en la página de Checkout. Point 3.5% + IVA. Contracargos: boletos como servicio digital probablemente **fuera** del Programa de Protección (sin confirmar en fuente MP directa).  
- Retención ISR plataformas 2026: 2.5% LIF (Boletia docs aún dicen 1%).

---

## Fases hasta el 80% (luego se despliega en Hetzner)

Definición de **80%**: terror. / taquilla.terror. / manager.terror. venden y escanean turnos con MP; admin plataforma lista el cliente terror **y** el cliente demo (datos importados); corporativo maquetado (aún no en apex); Elisa fuera del producto; dump gafetes en el PC.

| Fase | Trabajo | ¿Deploy? |
|------|---------|----------|
| 0 | Este plan + `host-routing` + compose terror | Hecho 2026-09-03 |
| 1 | Copiar PUMPKIN → este repo (pnpm/turbo) | Hecho: registro en `apps/registro-*` |
| 2 | Tenant por Host de 3–4 labels; cookies host-only; CORS | Hecho: `TenantService` + `isExperienceSurfaceOrigin` |
| 3 | Seed terror + EventSeries de turnos + tema evento | Hecho: `pnpm db:seed:terror` (44 slots, 1408 boletos) |
| 4 | Landing corporativa B/N/plata | Hecho (prep en disco; preview, no apex) |
| 5 | Admin plataforma: alta de org/hosts (mínimo CRUD) | Hecho (prep en disco; preview) |
| 6 | Import demo → Organization; panel/demo siguen en DO | Hecho (prep; no toca DO) |
| 7 | Dump gafetes a PC (llave DO) + retirar canal `elisa` | Prep hecho; **dump real + llave DO pendiente** |
| 8 | Build imágenes, ACME staging, `experiencebt-platform.yml` en `/opt/experiencebt` | Prep hecho (`deploy/experiencebt-platform.yml`); **Hetzner `up` real pendiente** |
| 9 | Cutover apex+admin A → Hetzner; Flask gafetes off | Pendiente — sesión propia con rollback |

El compose listo para el paso 8 está en `deploy/experiencebt-platform.yml`. Primer `up` con `caServer` staging de Let's Encrypt.

---

## Retiro Elisa / dump (cuando haya llave DO)

1. `pg_dump` de `postgres_registro_db` / `bd_pruebas` **y** volumen de gafetes (~84 MB).  
2. Copiar a `C:\Users\adpoz\backups\experiencebt-gafetes-YYYYMMDD\`.  
3. Importar empresa/estudiante a org demo; **no** importar kind `elisa` (2 filas históricas).  
4. Quitar `ElisaRegistrationInput` y `RegistrationKind.elisa` de este repo.  
5. En DO: no `compose down -v` del volumen live. Solo dejar de servir rutas Elisa. `demo`/`panel` intactos.  
6. Carpeta `EVENTO-ELISA-app`: no borrar hasta confirmar import + backup en disco. Hay commits locales y gafetes que no están en GitHub.

---

## Verificaciones abiertas (no bloquean el 80% de terror)

- `dig CAA experiencebt.com` / `.com.mx`  
- Confirmar en mercadopago.com.mx/costos el $4 de Checkout  
- `allowedOrigins` Next 15 con 4 labels  
- Grupo real e intervalo con el operador del haunt  
- Llave SSH del droplet DO

---

## PWA ops (admin / taquilla PDA)

- Manifests: `display: standalone`, theme/background `#0a0a0a` (B/N), shortcuts a `/scanner` (manager) y `/buscar` / `/willcall` (taquilla).
- Screen Wake Lock: Next sirve `Permissions-Policy: wake-lock=(self)`. Si Traefik (u otro edge) fija un `Permissions-Policy` **sin** `wake-lock`, el hook `KeepAwake` no puede mantener la pantalla encendida — no anular ese feature en hosts manager/taquilla.
- Inputs de scan/lookup usan `font-size: 16px` mínimo para evitar zoom iOS al enfocar.
