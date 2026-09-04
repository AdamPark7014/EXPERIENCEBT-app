# Mapa de paneles ExperienceBT

**Si ves “PANEL DE CONTROL / Resumen del evento” con badge “Interno admin” en `panel.experiencebt.com.mx`, estás en el panel legacy Flask de registros FICTI — no en el admin Nest de operaciones ni en el admin de plataforma.**

Ese badge solo distingue sesión interna vs promotor **dentro del Flask de gafetes**. No es el “admin interno” multi-cliente ni el control de accesos Nest.

## Dónde abrir cada cosa (hoy)

| Qué pediste | URL viva hoy | Notas |
|-------------|--------------|--------|
| Ops terror (ventas, órdenes, escáner ENTRY/EXIT, zonas/aforo, informes acceso, staff) | https://manager.terror.experiencebt.com.mx | Nest `apps/admin` · brand Casa del Terror |
| Taquilla / reimprimir 5×8 / reenviar / editar email comprador | https://taquilla.terror.experiencebt.com.mx | Nest `apps/taquilla` |
| Storefront terror B/N/plata | https://terror.experiencebt.com.mx | Nest `apps/web` |
| KPIs registros FICTI + Excel (Empresas / Estudiantes / Elisa) | https://panel.experiencebt.com.mx | Flask DO · **solo stats de registro** |
| Formulario público gafetes FICTI | https://demo.experiencebt.com.mx (y a veces apex) | Flask DO |
| Admin plataforma SUPER_ADMIN (clientes, tenants, dominios, aprovisionar) | **Ninguna URL pública** | Código listo; hace falta `admin-preview` **o** cutover `admin.` (Adam por nombre) |
| `admin.experiencebt.com.mx` | Flask DO “Formulario de registro” | **No** es plataforma; cert incompleto → Chrome “No es seguro” |
| FICTI Nest (manager/demo, scanner Nest, gafetes Nest) | No cortado a DNS | Código + host allowlist listos; `demo.`/`panel.` siguen en DO |

## Checklist feature → dónde vive

| Feature | Terror Nest | Panel Flask FICTI | Plataforma Nest |
|---------|-------------|-------------------|-----------------|
| Subdivisiones / alta clientes / hosts | — | No | Código; sin URL pública |
| ENTRY / EXIT / reentrada / capacidad / latency | `manager…/scanner`, `/access-zones` | No (0 asistencias en resumen) | Misma app bajo host plataforma |
| Export reportes acceso (PROMOTER read-only) | `manager…/access/reports` | No | Idem |
| Escáner móvil / PDA | `manager…/scanner/mobile` | Legacy `/escanear` solo si Nest registro está desplegado (hoy no en panel DO) | Idem |
| Reenviar / editar email comprador | manager órdenes + taquilla | No (otro dominio: registros, no boletos) | — |
| Imprimir QR 5×8 + nombre | taquilla | Gafetes Flask/Nest registro (flujo distinto) | — |
| Búsqueda rápida gafete | registro-web Nest (`/gafetes`) — **no live en panel DO** | Buscar en Flask si existe ruta ops; UI resumen no la muestra | — |
| Branding B/N/plata Casa del Terror | terror / manager / taquilla | N/A (FICTI) | Corporate preview |

## Qué no hacer sin que Adam lo diga por nombre

- Cutover DNS de `admin.`, apex, `demo.`, `panel.` → Hetzner
- Apagar Flask DO mientras FICTI sigue operando registros ahí

## Camino mínimo si quieres “admin interno” Nest ya

1. **Ops terror ya:** usa `manager.terror…` + `taquilla.terror…` (sin DNS nuevo).
2. **Plataforma SUPER_ADMIN:** aprobar por nombre **A `admin-preview.experiencebt.com.mx` → `5.78.215.109`** + descomentar Traefik, **o** cutover `admin.` → Hetzner.
3. **Parity FICTI con Nest (accesos/gafetes Nest en panel):** cutover `panel.` / `demo.` (fase 9) — no es un parche de links en Flask; el HTML de panel no está en este repo.

Ver también: [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`deploy/README.md`](../deploy/README.md).
