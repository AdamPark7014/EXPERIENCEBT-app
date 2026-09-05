# Mapa de paneles ExperienceBT

## Fronteras (no mezclar)

| Stack | Dónde | Qué |
|-------|--------|-----|
| **FICTI panel** | DO `panel.experiencebt.com.mx` | Flask login/registros/Excel + Accesos React; APIs Accesos = **TS/Hono** |
| **FICTI registro** | DO `demo.experiencebt.com.mx` | Formulario público + escáner `/escanear` → API TS |
| **Terror / boletera** | Hetzner `manager.terror` / `taquilla.terror` / `terror.` | Nest ExperienceBT — **solo** Casa del Terror |

**No** proxyar Nest bajo `panel.`. **No** meter FICTI en Hetzner. **No** `manager.demo` para FICTI.

Si ves “PANEL DE CONTROL / Resumen del evento” con badge “Interno admin” en `panel.`, estás en el **Flask FICTI** (sesión interna vs promotor). No es el admin Nest multi-cliente ni terror.

## Dónde abrir cada cosa (hoy)

| Qué | URL | Notas |
|-----|-----|--------|
| Ops terror | https://manager.terror.experiencebt.com.mx | Nest admin · Casa del Terror |
| Taquilla terror | https://taquilla.terror.experiencebt.com.mx | Nest POS |
| Storefront terror | https://terror.experiencebt.com.mx | Nest web |
| **Panel FICTI** | https://panel.experiencebt.com.mx | Flask registros + React Accesos; `/api/accesos/*` = TS |
| **Registro FICTI** | https://demo.experiencebt.com.mx | Flask formulario + `/escanear`; PDA APIs = TS |
| Admin plataforma SUPER_ADMIN | **Sin URL pública** | Código listo; cutover `admin.` solo si Adam lo nombra |
| `admin.experiencebt.com.mx` | Flask DO formulario | **No** es plataforma |
| `manager.demo…` | NXDOMAIN | No usar para FICTI |

## Feature → dónde vive

| Feature | Terror (Hetzner Nest) | FICTI (DO) |
|---------|----------------------|------------|
| Escáner / reingreso | `manager.terror…/scanner` | `panel…/accesos/escanear` + `demo…/escanear` |
| Zonas / aforo | `manager.terror…/access-zones` | `panel…/accesos/zonas` |
| Informes acceso | `manager.terror…/access/reports` | `panel…/accesos/reportes` |
| Buscar + gafete 5×8 | registro-web / taquilla | `panel…/accesos/buscar` |
| KPIs registros + Excel | — | `panel.` nativo |
| Formulario gafetes | — | `demo.` |

## Qué no hacer sin que Adam lo diga por nombre

- Cutover DNS de `admin.`, apex, `demo.`, `panel.` → Hetzner
- Embebido Nest / proxy nginx panel → `manager.terror`
- Apagar Flask DO mientras FICTI opera registros ahí

## Camino mínimo

1. **Terror:** `manager.terror…` + `taquilla.terror…`
2. **FICTI:** `panel.` (ops) + `demo.` (registro / escáner)
3. Plataforma SUPER_ADMIN: solo si Adam nombra cutover

Ver también: [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`deploy/README.md`](../deploy/README.md).
