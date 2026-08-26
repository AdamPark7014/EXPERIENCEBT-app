# RELEVO

- **Último turno:** claude-code
- **Fecha:** 2026-08-26
- **Rama:** main

## Hecho en este turno
- Rescate de 101 archivos sin commitear (commit `674795b`, WIP de autoría
  desconocida): la reestructuración de Flask a monorepo TypeScript.
- Auditoría de "qué purgar". **Conclusión: no queda nada seguro que purgar.**
  - 222 archivos rastreados, sin `node_modules`, sin `__pycache__`, sin `.pyc`.
  - Los 7 `docker-compose*.yml` parecen duplicados pero **todos** están
    referenciados por scripts (entre 2 y 23 referencias cada uno). Borrar
    cualquiera rompe algo.
  - `_brand_from_flask/` (12 imágenes, 3.9 MB) no lo referencia nadie, pero
    **no es basura**: es el rescate deliberado de los assets de marca de la app
    Flask que se está retirando, y esas imágenes no existen en ningún otro sitio
    del repo. Borrarlo las pierde. Se queda.
  - El propio WIP ya había hecho la purga real: borró `backend/` entero
    (incluidos `__pycache__/`, `hola.gitignore` y `tempCodeRunnerFile.py`) y las
    imágenes sueltas de la raíz del backend.

## A medias — CUIDADO

**1. La app que sirve producción ya no está en el repo.**
El WIP borró `backend/app.py`, y según lo verificado el 2026-08-25 el contenedor
`flask_registro_app` es lo que sirve `experiencebt.com.mx` y `www` hoy. O sea:
el código fuente de la app viva sólo existe en el historial, en `988252e`.
Recuperable con `git show 988252e:backend/app.py`, pero si hay que parchear
producción en caliente, hay que saberlo. **Esto no fue una decisión mía** — venía
así en el WIP rescatado.

**2. El stack TypeScript no compila.** `npm run build` falla:
```
Static page generation for / is still timing out after 3 attempts
```
La home se queda colgada en build time — huele a un fetch al API que en local no
responde (no hay API ni BD levantados). Puede ser dependencia de entorno más que
bug, pero **sin verificarlo no hay cutover posible**.

**3. El cutover sigue sin ejecutarse, y es correcto que así sea.**
Existe `infra/docker/docker-compose.cutover.yml`. El stack TS corre en el droplet
como `registro_staging_*` desde `/opt/registro-eventos-app`, sin enrutar: ningún
`server_name` de `nginx_registro_proxy` apunta a él, no publica 3000/4000 al host
y `staging.experiencebt.com.mx` ni resuelve en DNS.

## Siguiente paso
1. Averiguar por qué `/` expira en build. Levantar API + BD en local y reintentar.
2. Sólo con el build verde: planear el cutover como sesión propia, con rollback.
3. Antes de retirar el Flask, decidir si su fuente se restaura al repo o se
   documenta explícitamente que vive en `988252e`.

## No tocar
- `_brand_from_flask/` — única copia de los assets de marca.
- Ningún `docker-compose*.yml` — todos referenciados.
- El remote es `github.com/diego212d/sistema-registro-eventos`, no de Adam.
  Hay 2 commits locales sin pushear. No pushear sin preguntarle.
