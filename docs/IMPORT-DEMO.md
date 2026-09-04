# Import demo FICTI / Tech Capital

Cliente de **plataforma**, no Elisa. Org `demo` (seed `pnpm db:seed:demo-client`).  
`demo.experiencebt.com.mx` y `panel.experiencebt.com.mx` **siguen en DigitalOcean** hasta el cutover.

## Qué hace cada pieza

| Paso | Dónde | Qué |
|------|--------|-----|
| 1. Seed org/evento | Postgres de **plataforma** (`packages/database`) | `Organization` `demo`, evento `demo-acreditacion`, 0 boletos |
| 2. Dump registro | Droplet DO (cuando haya llave) | Copia de la DB de gafetes a disco local |
| 3. Restore + import | Postgres de **registro** | `apps/registro-api/prisma/import-legacy.ts` → tabla `registrations` |
| 4. (Después) mapear a org demo | Plataforma | Solo `empresa` / `estudiante`. **Nunca** `kind elisa` |

El seed de plataforma **no** importa filas de gafetes. El importador vive en `apps/registro-api`, no en `EVENTO-ELISA-app`.

Zonas de acceso del venue demo: ver [`ACCESS-ZONES.md`](./ACCESS-ZONES.md) (`pnpm … prisma:seed:demo-client` crea Acreditación + VIP con gate labels).

## Prohibido

- Apagar, recortar DNS, `compose down` o tocar volúmenes de **`demo.`** / **`panel.`**.
- Entrar ni copiar esquema desde `C:\dev\apps\NO TOCAR LIBREMENTE\EVENTO-ELISA-app`.
- Importar `RegistrationKind.elisa` (unas 2 filas históricas). Para org demo usa `--skip-elisa` o `SKIP_ELISA=1`; el camino `importElisa` sigue en el script pero no debe correrse para este cliente.
- Apuntar `REGISTRO_DATABASE_URL` al Postgres live de DO ni al de plataforma (`@boletera/database`).
- `compose down -v` sobre el volumen live de gafetes.

## Variables

| Variable | Uso |
|----------|-----|
| `REGISTRO_DATABASE_URL` | Postgres **local o staging** donde restauraste el dump de registro. Úsala como `DATABASE_URL` al correr Prisma de `apps/registro-api`. |
| `DATABASE_URL` (plataforma) | Solo para `pnpm db:seed:demo-client`. Otra DB. |
| `SEED_PASSWORD` | Opcional. Default del seed: `Demo.2026`. |
| `SKIP_ELISA=1` | Omite `importElisa` / backfill Elisa (equivale a `--skip-elisa`). **Obligatorio** para imports hacia org demo. |

No mezclar las dos URLs.

## 1. Seed del cliente en plataforma

Cuando exista Postgres de plataforma y `prisma generate`:

```bash
pnpm db:seed:demo-client
```

Equivale a `pnpm --filter @boletera/database prisma:seed:demo-client`.

Crea `admin@demo.experiencebt.com.mx` (rol PROMOTER). Evento `demo-acreditacion`: capacidad 100, oferta cerrada, **cero tickets**. Las ventas del panel/demo no se replican aquí.

## 2. Dump de la DB de registro (cuando haya llave DO)

Hoy el dump está **bloqueado** (SSH al droplet `147.182.128.128` — falta la llave DO, no la de Hetzner). Runbook operador: [`DUMP-DO.md`](./DUMP-DO.md). Script: `scripts/dump-gafetes-do.ps1`.

Cuando exista la llave:

1. `pwsh -File scripts/dump-gafetes-do.ps1 -KeyPath <llave-DO>` → `pg_dump` de `postgres_registro_db` / `bd_pruebas` (`-Fc` + SQL) + media. Ver también `scripts/runbooks/migrate-live-data.md`.
2. Copia **off-box** en `C:\Users\adpoz\backups\experiencebt-gafetes-YYYYMMDD\` con checksum. No restaurar encima del volumen live.
3. Restaurar en un Postgres **staging/local** únicamente.

No hace falta apagar Flask ni `demo.`/`panel.` para sacar el dump.

## 3. Import legacy (copia del script de este repo)

Tras el restore, el importador es el de **este** repo:

`apps/registro-api/prisma/import-legacy.ts`

Desde `apps/registro-api`, con `DATABASE_URL` = `REGISTRO_DATABASE_URL` (staging):

```bash
# Dry-run primero (sin Elisa)
pnpm prisma:import-legacy -- --dry-run --skip-elisa

# Escritura: solo empresa + estudiante
pnpm prisma:import-legacy -- --skip-elisa

# Equivalente por env
SKIP_ELISA=1 pnpm prisma:import-legacy
```

Flags: `--dry-run`, `--sync`, `--backfill-payload`, `--skip-elisa` (o `SKIP_ELISA=1`).

Sin `--skip-elisa` / `SKIP_ELISA=1`, el script **sí** corre `importElisa` (camino Elisa intacto; no usarlo para org demo).

El importador **no borra** tablas Flask. Guarda `legacyNumericId` para QRs impresos (`EMPRESARIO-{id}` / `ALUMNO-{id}`).

## 4. Qué no es este runbook

- Cutover de apex / `admin.` → Hetzner (`docs/PLATAFORMA.md` fase 9).
- Retiro de código Elisa en Nest (fase 7).
- Copiar gafetes PNG del volumen (~84 MB): backup a `C:\Users\adpoz\backups\experiencebt-gafetes-YYYYMMDD\` cuando haya llave; no borrar el volumen DO.

## Comprobación rápida

- [ ] Org `demo` en plataforma, commission 0, notes del seed.
- [ ] Hosts `demo.` y `panel.` siguen resolviendo a DO y sirviendo.
- [ ] `registrations` en staging: kinds `empresa` y `estudiante` solamente.
- [ ] Cero filas `elisa` en el destino de plataforma.
- [ ] Carpeta EVENTO-ELISA-app intacta.

## Panel manager FICTI (Nest — sin cutover de panel./demo.)

El panel organizador con **Control de accesos** vive en `apps/admin` bajo la
superficie `event_manager`. Host Nest (Traefik en Hetzner):

| Host | Superficie |
|------|------------|
| `manager.demo.experiencebt.com.mx` | event_manager · brand FICTI · **A → 5.78.215.109** |
| `panel.experiencebt.com.mx` | Flask DO registros/Excel — **sin cutover** |
| `demo.experiencebt.com.mx` | Flask DO formulario público — **sin cutover** |

Seed: `admin@demo.experiencebt.com.mx` (ADMIN ops) + `promotor@demo…` (PROMOTER informes).
Default password `Demo.2026` / `SEED_PASSWORD` — **rotar**.

**GoDaddy (Adam):** crear A `manager.demo` → `5.78.215.109` (host nuevo; no mueve panel.).

**Fuerza local** (sin DNS):

```bash
# Admin en localhost con org demo
NEXT_PUBLIC_EVENT_SLUG=demo pnpm --filter @boletera/admin dev
# o en el navegador:
# http://localhost:3001/access-control?tenant=demo
# http://localhost:3001/scanner?forceManager=1
```

Rutas: `/scanner`, `/scanner/mobile`, `/access-zones`, `/access/reports`, `/orders`.
APIs: `GET/POST …/access-zones`, `GET /access/reports/scans`, `POST /access/scan`.
