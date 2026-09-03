# Dump gafetes desde DigitalOcean (off-box)

Copia de seguridad de la DB y PDFs del registro/gafetes en el droplet
`147.182.128.128` hacia el PC. **No es cutover.** No apaga Flask. No toca DNS.

Script: `scripts/dump-gafetes-do.ps1`  
Siguiente paso tras un dump bueno: [`IMPORT-DEMO.md`](./IMPORT-DEMO.md)

---

## Bloqueo actual: falta la llave privada de DO

| Intentado | Resultado |
|-----------|-----------|
| `id_ed25519_nexara_hetzner` | `root@147.182.128.128` → **Permission denied** |

Esa llave es de **Hetzner**, no del droplet DigitalOcean. Hasta que exista la
clave privada correcta de `root@147.182.128.128`, el dump real no corre.

Cuando la tengas:

```powershell
pwsh -File scripts/dump-gafetes-do.ps1 -KeyPath C:\path\to\id_ed25519_DO
```

Defaults:

- `-Host 147.182.128.128`
- `-OutDir C:\Users\adpoz\backups\experiencebt-gafetes-YYYYMMDD`

No hace falta SSH desde este agente: el script lo ejecuta el operador.

---

## Contenedores / rutas (live)

Fuente: `scripts/runbooks/migrate-live-data.md`, audits `12`, `21`, `41`, `42`.

| Qué | Valor |
|-----|--------|
| Compose live | `/opt/sistema-registro-eventos` (`sistema-registro-eventos`) |
| Postgres | contenedor **`postgres_registro_db`**, DB **`bd_pruebas`**, user `postgres` |
| Volumen PG protegido | **`sistema-registro-eventos_postgres_data`** |
| App Flask | `flask_registro_app` |
| Proxy | `nginx_registro_proxy` en **80/443** (no tocar) |
| Gafetes ~84–85 MB | host `/opt/sistema-registro-eventos/gafetes_guardados` (36 PDFs) |
| Elisa ~2 GB | **dentro del contenedor** `flask_registro_app:/app/gafetes_elisa_guardados` (~724 PDFs). El dir host suele estar vacío. |

Staging Nest (`registro_staging_*`, puerto 8080) es otro stack. Este dump lee el
**live** Flask/Postgres; no restaura en ningún lado.

---

## Qué produce el script

Bajo `OutDir`:

```
db/
  bd_pruebas_<stamp>.dump    # pg_dump -Fc
  bd_pruebas_<stamp>.sql     # pg_dump plain
  bd_pruebas_<stamp>.sha256
media/
  gafetes_guardados_<stamp>.tar.gz
media-elisa-KEEP-NOT-IMPORT/
  gafetes_elisa_guardados_<stamp>.tar.gz
MANIFEST-<stamp>.txt
```

En el droplet deja una copia en `/root/backups/registro/offbox_<stamp>/`
(además del off-box al PC).

---

## Reglas de seguridad

1. **Nunca** `docker compose down -v` (ni `down` sin necesidad) en el stack live.
2. **Nunca** `docker volume rm sistema-registro-eventos_postgres_data`.
3. **Nunca** `pg_restore` apuntando a `postgres_registro_db` / volumen live.
4. Solo lectura + `pg_dump` + `tar`/`scp`. Flask sigue en 80/443.
5. No tocar `demo.` / `panel.` DNS ni volúmenes.
6. No entrar ni copiar desde `EVENTO-ELISA-app`.
7. Agents: no SSH al droplet salvo orden explícita con la llave correcta.

---

## Elisa: en disco, no importar

Las filas `Registro_elisaCarrillo` (~2) y los PDFs bajo
`media-elisa-KEEP-NOT-IMPORT/` se **guardan** como archivo.

Para el cliente demo de plataforma (`docs/IMPORT-DEMO.md`):

- Importar solo `empresa` / `estudiante`.
- **No** importar `kind elisa`.
- No borrar el tarball Elisa del PC; es respaldo, no input del seed.

---

## Checklist operador

- [ ] Llave privada DO (no Hetzner) en `-KeyPath`
- [ ] `pwsh -File scripts/dump-gafetes-do.ps1 -KeyPath ...` exit 0
- [ ] `OutDir\db\*.dump` + `.sql` + `.sha256` presentes
- [ ] `OutDir\media\gafetes_guardados_*.tar.gz` presente
- [ ] Elisa tarball en `media-elisa-KEEP-NOT-IMPORT\` (o WARN documentado)
- [ ] `docker volume ls` en DO sigue listando `sistema-registro-eventos_postgres_data`
- [ ] Siguiente: [`IMPORT-DEMO.md`](./IMPORT-DEMO.md) — restore + import en staging/local

---

## `.env` y backups en git

Ignorados (ver `.gitignore`):

- `.env`, `.env.local`, `.env.staging`
- `packages/database/.env`, `apps/api/.env` (cubiertos por `.env`; también listados explícitos)
- `backups/`

Ningún `.env` de secretos está tracked hoy (solo `.env.example`). Si en el futuro
uno apareciera tracked, **no** hacer `git rm` sin orden de Adam: documentar y
rotar secretos; el ignore solo evita re-add.
)
