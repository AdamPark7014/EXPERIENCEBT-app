# Mapa de paneles ExperienceBT

**Si ves “PANEL DE CONTROL / Resumen del evento” con badge “Interno admin” en `panel.experiencebt.com.mx`, estás en el panel Flask FICTI (registros/Excel).** El control de accesos Nest (escáner/zonas/informes) se **embebe** ahí: sidebar → **Control de accesos → Accesos** (iframe a `manager.demo…/embed/access`). No hay cutover DNS de `panel.` a Nest.

Ese badge solo distingue sesión interna vs promotor **dentro del Flask de gafetes**. No es el “admin interno” multi-cliente ni terror.

## Dónde abrir cada cosa (hoy)

| Qué pediste | URL viva hoy | Notas |
|-------------|--------------|--------|
| Ops terror (ventas, órdenes, escáner ENTRY/EXIT, zonas/aforo, informes acceso, staff) | https://manager.terror.experiencebt.com.mx | Nest `apps/admin` · brand Casa del Terror |
| Taquilla / reimprimir 5×8 / reenviar / editar email comprador | https://taquilla.terror.experiencebt.com.mx | Nest `apps/taquilla` |
| Storefront terror B/N/plata | https://terror.experiencebt.com.mx | Nest `apps/web` |
| **Panel FICTI + accesos embebidos** | https://panel.experiencebt.com.mx → nav **Accesos** | Flask DO; iframe Nest demo |
| Motor Nest FICTI (directo / iframe) | https://manager.demo.experiencebt.com.mx | slug `demo` · **A → Hetzner** (no toca panel.) |
| Formulario público gafetes FICTI | https://demo.experiencebt.com.mx (y a veces apex) | Flask DO |
| Admin plataforma SUPER_ADMIN (clientes, tenants, dominios, aprovisionar) | **Ninguna URL pública** | Código listo; hace falta `admin-preview` **o** cutover `admin.` (Adam por nombre) |
| `admin.experiencebt.com.mx` | Flask DO “Formulario de registro” | **No** es plataforma; cert incompleto → Chrome “No es seguro” |

Contrato embed: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md).

## Checklist feature → dónde vive

| Feature | Terror Nest | FICTI vía panel embed | Motor Nest `manager.demo` | Plataforma Nest |
|---------|-------------|----------------------|---------------------------|-----------------|
| Subdivisiones / alta clientes / hosts | — | — | — | Código; sin URL pública |
| ENTRY / EXIT / reentrada / capacidad / latency | `manager.terror…/scanner`, `/access-zones` | panel → Accesos → iframe | mismas rutas `?embed=1` | Misma app bajo host plataforma |
| Export reportes acceso (PROMOTER read-only) | `manager.terror…/access/reports` | panel → Accesos | `/access/reports?embed=1` | Idem |
| Escáner móvil / PDA | `manager.terror…/scanner/mobile` | panel → Accesos | `/scanner/mobile?embed=1` | Idem |
| KPIs registros + Excel | — | panel Flask nativo | — | — |
| Branding FICTI | — | panel / demo Flask | manager.demo | — |

## Qué no hacer sin que Adam lo diga por nombre

- Cutover DNS de `admin.`, apex, `demo.`, **`panel.`** → Hetzner (panel Flask es la UX; Nest se embebe)
- Apagar Flask DO mientras FICTI sigue operando registros ahí

## Camino mínimo (multi-evento)

1. **Ops terror:** `manager.terror…` + `taquilla.terror…`
2. **Ops FICTI:** panel Flask → **Accesos** (embed); motor `manager.demo…` con A → `5.78.215.109`
3. **Plataforma SUPER_ADMIN:** aprobar por nombre **A `admin-preview…`** + Traefik, **o** cutover `admin.`
4. Flask `panel.` / `demo.` se quedan en DO para registros/Excel

Ver también: [`PANEL-ACCESS-EMBED.md`](./PANEL-ACCESS-EMBED.md), [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`deploy/README.md`](../deploy/README.md).
