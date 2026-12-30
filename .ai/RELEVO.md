# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-12-30
- **Rama:** main
- **HEAD:** (ver git log)
- **Tarea:** el estado vivo está en `.ai/bitacora.md` («Pendientes vivos» y últimas entradas). Aquí solo lo que el
  siguiente agente debe saber antes de tocar algo; no repitas la bitácora.

## A medias / siguiente

- Nada a medias fuera de «Pendientes vivos» de la bitácora.

## No tocar

- `tools/print-bridge` y workspace de evento web.
- `demo.` / `panel.` en DigitalOcean (FICTI).
- No `git reset --hard` / `git checkout --` / `git clean` / `git stash drop`.
- No migraciones en producción sin respaldo y luz verde de Adam.
- Imágenes: solo nombres `experiencebt-*`; no volver a usar `pumpkin-*`.
- No recrear `ebt-worker` sin comprobar antes que `experiencebt-worker:latest` existe en el servidor.

Turnos anteriores: `.ai/bitacora/relevo-hasta-2026-12-30.md`.
