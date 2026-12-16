# Arquitectura de ExperienceBT (estándar de la plataforma)

Fecha: 2026-12-14. Pedido de Adam (11-12-2026): «armar toda la infraestructura alrededor de Experience…
homologarlo, estandarizarlo, escalarlo». Este documento es el mapa único: qué es cada pieza, dónde vive y cómo
se da de alta un cliente. El detalle de cada parte está en los documentos que se enlazan.

## 1. Las dos líneas de negocio

| Línea | Qué es | Repo | Marca |
|---|---|---|---|
| **Black Ticket** | Boletera grande: el cliente contrata y publica sus eventos en la cartelera común. | `BOLETERA-app` | Negro y dorado |
| **ExperienceBT** | Boletera a la medida: cada cliente tiene su propia tienda, su marca, su dominio y su panel, sobre una sola plataforma. | este repo | Negro y plata (`docs/IDENTIDAD-MARCA.md`) |

ExperienceBT es **una sola plataforma multi-cliente** (un código, una base, un despliegue). Un cliente nuevo
no es un servidor nuevo ni un repo nuevo: es una fila `Organization` + `TenantTheme` y sus hosts.

## 2. Mapa de hosts

| Host | Quién | Qué sirve | App |
|---|---|---|---|
| `experiencebt.com.mx`, `www.` | Público | Página corporativa (vende el servicio) | `apps/corporate` |
| `admin.experiencebt.com.mx` | Equipo ExperienceBT **y** cada cliente | Un solo panel. El equipo ve todos los clientes; cada cuenta de cliente entra con su correo y ve solo lo suyo, con su marca | `apps/admin` |
| `taquilla.experiencebt.com.mx` | Cajeros de todos los clientes | Taquilla única; cada cajero ve solo su evento | `apps/taquilla` |
| `{cliente}.experiencebt.com.mx` | Compradores | Tienda del cliente (portada, boletos, pago, sus rutas) | `apps/web` |
| `acceso.{cliente}.experiencebt.com.mx` | Puerta del evento | Escáner de acceso | `apps/admin` |
| **Dominio propio** (`feria.com.mx`, `www.feria.com.mx`) | Compradores | La misma tienda del cliente, con su dominio | `apps/web` |

Cómo se resuelve: la API lee el `Host` de cada petición (`packages/shared/src/host-routing.ts` →
`TenantService.lookup`). Un subdominio se busca por `TenantTheme.subdomain`; un dominio que no es de
`experiencebt.com.mx` se busca por `TenantTheme.customDomain` (con o sin `www`). Nada cambia por variables de
entorno por cliente: todo sale de la base.

## 3. Alta de un cliente (de punta a punta, sin código)

Todo desde `admin.experiencebt.com.mx` con una cuenta del equipo (SUPER_ADMIN):

1. **Clientes → Nuevo cliente**: nombre, marca (colores, logo, arte; la IA puede sacar la paleta del arte o de su
   página), y **dónde vende**: subdominio, dominio que ya tiene, o comprar uno.
2. La plataforma crea `Organization` + `TenantTheme`, la cuenta del administrador del cliente (contraseña temporal
   y liga de 7 días) y da de alta el DNS (GoDaddy o Cloudflare) y la ruta HTTPS en Traefik **solo cuando el DNS ya
   resuelve** (no quema intentos de Let's Encrypt). Ver `docs/IA-Y-DOMINIOS.md` §4–5.
3. En la **ficha del cliente**:
   - **Eventos**: alta real de eventos, funciones, recinto, boletos y mapa (opcional, en 3D).
   - **Página de venta**: la arma la IA desde indicaciones y fotos; borrador → publicar.
   - **Marca** y **Dónde vende** (con «Sacar de internet» sin borrar datos).
   - **Modalidad de servicio** (nuevo, §4).
   - **Equipo del cliente** (nuevo): crear y desactivar sus cuentas — Administrador, Operación, Taquilla, Acceso.
4. **Ajustes → Pagos**: pasarela del cliente o del evento, con llaves cifradas (`docs/PASARELAS.md`).
5. **Lanzamiento** (16-12-2026), arriba de la ficha: un tablero dice qué está listo y qué falta, y «Poner a la venta»
   emite los boletos, abre las funciones, publica la página y reabre la tienda en un clic. Sin este paso un evento
   dado de alta en el panel se queda en borrador y sin boletos. Código: `apps/api/src/modules/platform/launch.ts`
   (lógica pura con pruebas), `launch.service.ts` y `apps/admin/components/platform/LaunchPanel.tsx`.

El equipo interno se administra en **Equipo** (nuevo): alta y baja de cuentas SUPER_ADMIN. No se puede desactivar
uno mismo ni dejar la plataforma sin ninguna cuenta activa. Desactivar cierra sus sesiones al momento.

## 4. Modalidad de servicio: por evento o permanente

| | Por evento (paulatino) | Permanente |
|---|---|---|
| Cuándo | Se contrata un evento (feria, concierto) | El cliente se queda en ExperienceBT |
| Cobro | Comisión % + cargo fijo por boleto + cuota por evento | Comisión % + cargo por boleto + **mensualidad** + cuota de arranque |
| Dominio | Se da de baja solo N días después del último evento | No vence mientras el contrato siga; si tiene fecha de fin, vence ese día |
| Datos | Se quedan en el panel siempre | Igual |

- Se guarda en `Organization.settings.servicePlan` (sin migración). La comisión se escribe también en
  `Organization.commissionRate`, que ya usan órdenes, métricas y Contabilidad.
- Al guardar, la vigencia del dominio (`settings.domains.mode`) se ajusta sola: permanente → indefinido (o fecha de
  fin), por evento → fin del último evento + días de gracia.
- Código: `apps/api/src/modules/platform/` (`service-plan.ts` es lógica pura con pruebas), panel
  `apps/admin/components/platform/ServicePlanPanel.tsx`. Rutas `GET|PUT /admin/platform/clients/:orgId/plan`,
  `GET /admin/platform/service-plans`. Solo SUPER_ADMIN.

## 5. Por qué escala

- **Un cliente = filas, no infraestructura.** Mismas imágenes Docker para todos; el alta no requiere despliegue.
- **TLS por host con HTTP-01** y archivo de Traefik por cliente; Let's Encrypt permite 50 certificados por semana
  por dominio registrado, de sobra para el ritmo de altas. Si se llega a cientos de clientes en el mismo dominio,
  el siguiente paso es un certificado comodín `*.experiencebt.com.mx` por DNS-01 (GoDaddy/Cloudflare) y dejar
  HTTP-01 solo para dominios propios.
- **Aislamiento por cliente** en la API: `OrgAccessGuard`, `TenantScopeService` y el interceptor de tenant; cada
  consulta lleva `organizationId`. Cookies de sesión solo del host.
- **Picos de venta**: fila virtual por evento (`docs/FILA-VIRTUAL.md`), holds en Redis, worker aparte para correos y
  boletos.
- **Crecer el servidor**: hoy todo corre en un VPS (Hetzner, `deploy/experiencebt-platform.yml`). La API y la web no
  guardan estado en disco salvo `TENANT_ASSETS_DIR` (arte); para varias réplicas, mover ese arte a un bucket (S3/R2)
  y poner más contenedores `api`/`web` detrás del mismo Traefik. Postgres y Redis se separan a servicios
  administrados cuando el volumen lo pida.

## 6. Dónde está cada cosa

| Tema | Documento |
|---|---|
| Hosts y paneles | `docs/MAPA-PANELES.md` |
| Dominios, DNS, IA | `docs/IA-Y-DOMINIOS.md` |
| Pasarelas de pago | `docs/PASARELAS.md` |
| Identidad (negro y plata) | `docs/IDENTIDAD-MARCA.md` |
| Desplegar | `docs/DEPLOY-ITERATE.md` |
| Fila virtual | `docs/FILA-VIRTUAL.md` |
| Historia y pendientes | `.ai/bitacora.md` |
