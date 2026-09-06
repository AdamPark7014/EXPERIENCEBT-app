# Mapa de paneles ExperienceBT

## Fronteras (no mezclar)

| Stack | Dónde | Qué |
|-------|--------|-----|
| **FICTI panel** | DO `panel.experiencebt.com.mx` | Flask login/registros/Excel + Accesos React; APIs Accesos = **TS/Hono** |
| **FICTI registro** | DO `demo.experiencebt.com.mx` | Formulario público + escáner `/escanear` → API TS |
| **Terror / boletera** | Hetzner `5.78.215.109` | Nest ExperienceBT — Casa del Terror + plataforma |
| **Apex / platform** | Hetzner (fase 9) | Landing boletera + admin multi-evento |

**No** proxyar Nest bajo `panel.`. **No** meter FICTI Accesos en Hetzner. `demo.` / `panel.` permanecen en DO.

## Dónde abrir cada cosa (hoy)

| Qué | URL | Notas |
|-----|-----|--------|
| Landing boletera | https://experiencebt.com.mx | Corporate Nest (`ebt-corporate`) |
| **Admin plataforma** (todos los eventos) | https://admin.experiencebt.com.mx | Nest `platform_admin` · SUPER_ADMIN |
| Storefront terror | https://terror.experiencebt.com.mx | Nest web |
| Taquilla terror | https://taquilla.terror.experiencebt.com.mx | Nest POS |
| Manager organizador | https://manager.terror.experiencebt.com.mx | Nest `event_manager` · chrome «Panel del organizador» |
| **Admin terror** (boletera ops evento) | https://admin.terror.experiencebt.com.mx | Nest `event_admin` · mismo container · chrome «Ops boletera del evento» |
| **Acceso terror** | https://acceso.terror.experiencebt.com.mx | Nest `event_access` · chrome «Control de accesos» |
| **Panel FICTI** | https://panel.experiencebt.com.mx | DO · Flask + React Accesos |
| **Registro FICTI** | https://demo.experiencebt.com.mx | DO · formulario + `/escanear` |

## Feature → dónde vive

| Feature | Terror (Hetzner Nest) | FICTI (DO) |
|---------|----------------------|------------|
| Escáner / reingreso | `acceso.terror…` o `manager.terror…/scanner` | `panel…/accesos/escanear` + `demo…/escanear` |
| Zonas / aforo | `acceso.terror…/access-zones` | `panel…/accesos/zonas` |
| Informes acceso | `…/access/reports` | `panel…/accesos/reportes` |
| Órdenes / eventos / staff | `manager.terror` / `admin.terror` | — |
| Todos los clientes | `admin.experiencebt.com.mx` | — |
| KPIs registros + Excel | — | `panel.` nativo |
| Formulario gafetes | — | `demo.` |

## DNS canónico

| Host | IP |
|------|-----|
| apex, `www`, `admin`, `terror`, `manager.terror`, `taquilla.terror`, `admin.terror` | `5.78.215.109` |
| `acceso.terror` | `5.78.215.109` (crear A si falta) |
| `demo.`, `panel.` | `147.182.128.128` (DO — no mover) |

## Qué no hacer

- Mover `demo.` / `panel.` a Hetzner mientras FICTI opera ahí
- Embebido Nest / proxy panel → `manager.terror` para FICTI
- Apagar Flask DO de registros FICTI sin plan de migración

Ver también: [`CHECKLIST-VENTA-TERROR.md`](./CHECKLIST-VENTA-TERROR.md), [`deploy/README.md`](../deploy/README.md), [`PLATAFORMA.md`](./PLATAFORMA.md).
