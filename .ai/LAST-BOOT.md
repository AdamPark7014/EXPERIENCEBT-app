# LAST-BOOT FUSION — 2026-09-08 17:01:17

Surface: **cursor**
Repo: `C:/dev/apps/NO TOCAR LIBREMENTE/EXPERIENCEBT-app`
Perfil: **generic**
Tier: **CURSOR**
Task: Check print-bridge health on :9631; restart if down/old; confirm 62mm paper and CORS

## Tools de este proyecto
- relevo
- project-index
- rg
- git
- worktree-new
- ollama:qwen2.5-coder:7b
- open-webui


## Rol
ROL: CURSOR = EJECUTOR + DIRECTOR DE WORKERS (implementa hiper-rapido y profesional).

ORDEN DE PROCESO OBLIGATORIO EN ESTE CHAT:
1. PRIMERA accion de shell (antes de editar):
   pwsh -File C:\dev\scripts\ai-os\boot-fusion.ps1 -Surface cursor -Mode text -Task "<resumen de la peticion>"
2. Respetar RELEVO (sucio → salvar -Agente cursor).
3. EXISTE .ai/EXEC-PACKET.md — LEERLO ENTERO y ejecutarlo como fuente de verdad del turno (salvo que contradiga el disco).
4. Desglosa el trabajo en instrucciones hiperdetalladas para workers:
   - LOCAL/Ollama (qwen2.5-coder:7b) → boilerplate/classify/embed
   - NO_LLM → rg/git/tests/lint/build/playwright
   - Qwen Code / otros → solo research read-only en worktree aparte
5. Un writer por worktree. Nunca 5 agentes en la misma carpeta.
6. Tras implementar: tests/typecheck → actualizar RELEVO → cerrar.
7. Si falla algo estructural: escalar a Claude (no inventar arquitectura a ciegas).

Tier detectado: CURSOR
Perfil proyecto: generic
Tools recomendados: relevo, project-index, rg, git, worktree-new, ollama:qwen2.5-coder:7b, open-webui
Open WebUI: http://127.0.0.1:3000 | Ollama: http://127.0.0.1:11434

## Pipeline
```
Claude Max/Code (CABEZA)
        │  escribe .ai/EXEC-PACKET.md
        ▼
Cursor Ultra (EJECUTOR)
        │  desglosa workers hiperdetallados
        ├── NO_LLM tools
        ├── Ollama qwen2.5-coder:7b
        ├── MCP / Playwright / Firecrawl (si aplica)
        └── tests → relevo cerrar
```

## Relevo (disco)
```
=== RELEVO Claude/Cursor - estado real del proyecto ===
Repo : C:\dev\apps\NO TOCAR LIBREMENTE\EXPERIENCEBT-app
Rama : main

--- Ultimos commits (que agente los hizo) ---
762f615  2026-09-08  [cursor     ] print-bridge ZIP standalone + CORS + job ExperienceBT-QL-62x100 + set-ql-media 62mm
8cfd9f5  2026-09-08  [rescatado-por-cursor] WIP: rescate de trabajo sin commitear (2026-09-08 16:53)
029ca81  2026-09-08  [cursor     ] print-bridge PNG full-bleed + docs Accesos QL evita 29x90
58cc5ff  2026-09-08  [cursor     ] Hetzner deploy manager+taquilla print UI; smoke 200; panel Accesos ya en DO
8fdf362  2026-09-08  [rescatado-por-cursor] WIP: rescate de trabajo sin commitear (2026-09-08 16:44)
e2d1d73  2026-09-08  [cursor     ] DO FICTI Accesos print verified live
5d0844a  2026-09-08  [cursor     ] fix(print): QL-800 defaults 62mm continuous 100mm cut + docs
967af68  2026-09-08  [cursor     ] feat(print): portable QL-800 bridge auto-detect + start script
19d5a7c  2026-09-08  [rescatado-por-cursor] WIP: rescate de trabajo sin commitear (2026-09-08 15:28)
7e71acd  2026-09-08  [rescatado-por-cursor] WIP: rescate de trabajo sin commitear (2026-09-08 15:27)
31c1afd  2026-09-08  [cursor     ] feat(print): agente local Brother QL-800 + Imprimir prueba (taquilla/admin)
c9f9e2b  2026-09-08  [cursor     ] feat(admin): deepen event workspace modules

--- Sin commitear ahora mismo ---
(limpio)

--- .ai/RELEVO.md ---
# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (cerrar) — QL-800 force 62mm continuous + Accesos no Chrome fallback

## 3 líneas
Adam veía job **«Accesos · FICTI» 29×90** = Chrome `window.print()` (SPA title),
no el puente. Windows default estaba en die-cut 29×90; GDI paper se llama **62mm**.
Puente ahora fuerza `ExperienceBT-QL-62x100` + paper `62mm`; Accesos sin fallback.

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge / shell GLOBAL↔EVENT / landings.
- Migración RBAC prod **no aplicada**.
- FICTI Accesos redeployed (ELISA) con JS `index-DUx04nJC.js`.

## Hecho en este turno

- Windows one-time: `Set-PrintConfiguration -PrintTicketXml` → **CustomMediaSize259**
  (`ContinuousLengthTape`). Script: `tools/print-bridge/set-ql-media.ps1`.
- `print-label.ps1`: match GDI `62mm` (no solo «Cinta continua»), job name fijo,
  `-RequireMediaMatch`, log paper used.
- `server.mjs`: CORS panel/localhost, JSON error claro, documentName forzado.
- Smoke local: `POST /test` → paper=`62mm`, job=`ExperienceBT-QL-62x100`.
- Accesos (ELISA): QL verde primario; Chrome demoted + warning; alert on QL fail;
  **nunca** `window.print()` fallback desde QL. Deploy DO live.

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- Adam: rotar password root DO.
- Hard-refresh Accesos y usar **solo** el botón verde QL.

## No tocar

- Android / iOS.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
- No escribir password DO en repo.



```

Arsenal: C:\Users\adpoz\Projects\ai-oss-2026
Protocolo: C:\dev\scripts\ai-os\FUSION-PROTOCOL.md
