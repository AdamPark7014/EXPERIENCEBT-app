# Mapa de paneles ExperienceBT

**Si ves “PANEL DE CONTROL / Resumen del evento” con badge “Interno admin” en `panel.experiencebt.com.mx`, estás en el panel Flask FICTI (registros/Excel).** El control de accesos Nest (escáner/zonas/informes) se **embebe** ahí: sidebar → **Control de accesos → Accesos** (iframe **same-origin** `/embed/access`). No hay cutover DNS de `panel.` a Nest.

Ese badge solo distingue sesión interna vs promotor **dentro del Flask de gafetes**. No es el “admin interno” multi-cliente ni terror.

## Dónde abrir cada cosa (hoy)

| Qué pediste | URL viva hoy | Notas |
|-------------|--------------|--------|
| Ops terror (ventas, órdenes, escáner ENTRY/EXIT, zonas/aforo, informes acceso, staff) | https://manager.terror.experiencebt.com.mx | Nest `apps/admin` · brand Casa del Terror |
| Taquilla / reimprimir 5×8 / reenviar / editar email comprador | https://taquilla.terror.experiencebt.com.mx | Nest `apps/taquilla` |
| Storefront terror B/N/plata | https://terror.experiencebt.com.mx | Nest `apps/web` |
| **Panel FICTI + accesos embebidos** | https://panel.experiencebt.com.mx → nav **Accesos** | Flask DO; iframe Nest same-origin `/embed/access` |
| Motor Nest FICTI (vía panel) | https://panel.experiencebt.com.mx/embed/access | nginx → Hetzner; tenant demo · **no** `manager.demo` |
| Formulario público gafetes FICTI | https://demo.experiencebt.com.mx (y a veces apex) | Flask DO |
| Admin plataforma SUPER_ADMIN (clientes, tenants, dominios, aprovisionar) | **Ninguna URL pública** | Código listo; hace falta `admin-preview` **o** cutover `admin.` (Adam por nombre) |
| `admin.experiencebt.com.mx` | Flask DO “Formulario de registro” | **No** es plataforma; cert incompleto → Chrome “No es seguro” |
| `manager.demo.experiencebt.com.mx` | **NXDOMAIN** | No usar; Traefik label existe pero sin A/ACME |

Contrato embed: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md).

## Checklist feature → dónde vive

| Feature | Terror Nest | FICTI vía panel embed | Plataforma Nest |
|---------|-------------|----------------------|-----------------|
| Subdivisiones / alta clientes / hosts | — | — | Código; sin URL pública |
| ENTRY / EXIT / reentrada / capacidad / latency | `manager.terror…/scanner`, `/access-zones` | panel `/scanner?embed=1`, `/access-zones?embed=1` | Misma app bajo host plataforma |
| Export reportes acceso (PROMOTER read-only) | `manager.terror…/access/reports` | panel `/access/reports?embed=1` | Idem |
| Escáner móvil / PDA | `manager.terror…/scanner/mobile` | panel `/scanner/mobile?embed=1` | Idem |
| KPIs registros + Excel | — | panel Flask nativo | — |
| Branding FICTI | — | panel (Flask + Nest tenant demo) | — |

## Qué no hacer sin que Adam lo diga por nombre

- Cutover DNS de `admin.`, apex, `demo.`, **`panel.`** → Hetzner (panel Flask es la UX; Nest se embebe same-origin)
- Apagar Flask DO mientras FICTI sigue operando registros ahí
- Depender de A `manager.demo` (opcional; no es el camino actual)

## Camino mínimo (multi-evento)

1. **Ops terror:** `manager.terror…` + `taquilla.terror…`
2. **Ops FICTI:** panel Flask → **Accesos** (embed same-origin `/embed/access`)
3. **Plataforma SUPER_ADMIN:** aprobar por nombre **A `admin-preview…`** + Traefik, **o** cutover `admin.`
4. Flask `panel.` / `demo.` se quedan en DO para registros/Excel

Ver también: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md), [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`deploy/README.md`](../deploy/README.md).
