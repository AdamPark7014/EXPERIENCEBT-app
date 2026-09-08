# LAST-BOOT FUSION — 2026-09-08 16:53:24

Surface: **cursor**
Repo: `C:/dev/apps/NO TOCAR LIBREMENTE/EXPERIENCEBT-app`
Perfil: **generic**
Tier: **CURSOR**
Task: Brother QL-800: forzar 62mm en print-bridge + UI Accesos sin fallback Chrome + default Windows + deploy DO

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
c8d212b  2026-09-08  [cursor     ] feat(admin): Cmd-K EVENT ranking + breadcrumbs hub title
61371d9  2026-09-08  [cursor     ] fix(admin): redirect ES event workspace paths to EN canon

--- Sin commitear ahora mismo ---
?? tools/print-bridge/pnpm-lock.yaml

!! 1 archivo(s) sin commitear. Es trabajo del turno ANTERIOR.
!! NO los reescribas. Antes de tocar nada, ejecuta:
!!     pwsh -File C:\dev\scripts\relevo\relevo.ps1 salvar

--- .ai/RELEVO.md ---
# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (cerrar) — print-bridge PNG + Accesos QL docs

## 3 líneas
print-bridge acepta **PNG** en `/print-label` (media 62mm continua). FICTI Accesos
usa ese camino para evitar el remap Chrome→29×90. Docs QL-800 actualizados.

## Qué dejó el turno anterior y sigue en pie

- WIP print-bridge / shell GLOBAL↔EVENT / landings.
- Migración RBAC prod **no aplicada**.
- FICTI DO Accesos redeployed este turno (repo ELISA).

## Hecho en este turno

- `tools/print-bridge`: `pngBase64` → temp PNG → GDI full-bleed + media continua.
- `docs/IMPRESORA-QL800.md`: flujo Accesos A (agente) / B (Chrome) + preferencias Windows.

## A medias / siguiente

- Filtrado órdenes por `eventId`.
- Agent 6 ES→EN middleware.
- Migración RBAC prod.
- QR en etiqueta texto del puente (Accesos ya manda PNG con QR).
- Adam: rotar password root DO.

## No tocar

- Android / iOS.
- Corporativo / `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.
- No escribir password DO en repo.



```

Arsenal: C:\Users\adpoz\Projects\ai-oss-2026
Protocolo: C:\dev\scripts\ai-os\FUSION-PROTOCOL.md
