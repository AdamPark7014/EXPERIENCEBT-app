# Mapa de paneles ExperienceBT

**Si ves “PANEL DE CONTROL / Resumen del evento” con badge “Interno admin” en `panel.experiencebt.com.mx`, estás en el panel legacy Flask de registros FICTI — no en el admin Nest de operaciones ni en el admin de plataforma.**

Ese badge solo distingue sesión interna vs promotor **dentro del Flask de gafetes**. No es el “admin interno” multi-cliente ni el control de accesos Nest.

## Dónde abrir cada cosa (hoy)

| Qué pediste | URL viva hoy | Notas |
|-------------|--------------|--------|
| Ops terror (ventas, órdenes, escáner ENTRY/EXIT, zonas/aforo, informes acceso, staff) | https://manager.terror.experiencebt.com.mx | Nest `apps/admin` · brand Casa del Terror |
| Taquilla / reimprimir 5×8 / reenviar / editar email comprador | https://taquilla.terror.experiencebt.com.mx | Nest `apps/taquilla` |
| Storefront terror B/N/plata | https://terror.experiencebt.com.mx | Nest `apps/web` |
| **Ops FICTI Nest** (escáner, zonas, informes, órdenes — evento distinto) | https://manager.demo.experiencebt.com.mx | Nest mismo `manager` · brand FICTI · slug `demo` · **requiere A → Hetzner** |
| KPIs registros FICTI + Excel (Empresas / Estudiantes / Elisa) | https://panel.experiencebt.com.mx | Flask DO · **intactos** (sin cutover) |
| Formulario público gafetes FICTI | https://demo.experiencebt.com.mx (y a veces apex) | Flask DO |
| Admin plataforma SUPER_ADMIN (clientes, tenants, dominios, aprovisionar) | **Ninguna URL pública** | Código listo; hace falta `admin-preview` **o** cutover `admin.` (Adam por nombre) |
| `admin.experiencebt.com.mx` | Flask DO “Formulario de registro” | **No** es plataforma; cert incompleto → Chrome “No es seguro” |

## Checklist feature → dónde vive

| Feature | Terror Nest | FICTI Nest (`manager.demo`) | Panel Flask FICTI | Plataforma Nest |
|---------|-------------|----------------------------|-------------------|-----------------|
| Subdivisiones / alta clientes / hosts | — | — | No | Código; sin URL pública |
| ENTRY / EXIT / reentrada / capacidad / latency | `manager.terror…/scanner`, `/access-zones` | `manager.demo…` mismas rutas | No (0 asistencias en resumen) | Misma app bajo host plataforma |
| Export reportes acceso (PROMOTER read-only) | `manager.terror…/access/reports` | `manager.demo…/access/reports` | No | Idem |
| Escáner móvil / PDA | `manager.terror…/scanner/mobile` | `manager.demo…/scanner/mobile` | Legacy `/escanear` solo Flask | Idem |
| Reenviar / editar email comprador | manager órdenes + taquilla | manager.demo órdenes (sin taquilla Nest: FICTI no vende boletos) | No (registros, no boletos) | — |
| Imprimir QR 5×8 + nombre | taquilla.terror | Gafetes Flask / Nest registro (flujo distinto) | Gafetes Flask | — |
| Branding B/N/plata Casa del Terror | terror / manager / taquilla | N/A | N/A | Corporate preview |
| Branding FICTI | — | manager.demo | panel / demo Flask | — |

## Qué no hacer sin que Adam lo diga por nombre

- Cutover DNS de `admin.`, apex, `demo.`, `panel.` → Hetzner (Flask gafetes seguiría apagado)
- Apagar Flask DO mientras FICTI sigue operando registros ahí

## Camino mínimo (multi-evento)

1. **Ops terror:** `manager.terror…` + `taquilla.terror…`
2. **Ops FICTI (evento distinto):** `manager.demo…` — Traefik labels listos; **A record** `manager.demo.experiencebt.com.mx` → `5.78.215.109` en GoDaddy (host nuevo; no toca panel.)
3. **Plataforma SUPER_ADMIN:** aprobar por nombre **A `admin-preview…`** + Traefik, **o** cutover `admin.`
4. Flask `panel.` / `demo.` se quedan en DO para registros/Excel hasta cutover fase 9

Ver también: [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`ACCESS-MULTI-HOST-SMOKE.md`](./ACCESS-MULTI-HOST-SMOKE.md), [`deploy/README.md`](../deploy/README.md).
