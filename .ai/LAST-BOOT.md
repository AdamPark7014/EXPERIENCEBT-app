# LAST-BOOT FUSION — 2026-09-08 15:27:32

Surface: **cursor**
Repo: `C:/dev/apps/NO TOCAR LIBREMENTE/EXPERIENCEBT-app`
Perfil: **generic**
Tier: **CURSOR**
Task: Fix Brother QL-800 print: Accesos boleto 29x90 vs 62mm continuous, 4-page sprawl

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
31c1afd  2026-09-08  [cursor     ] feat(print): agente local Brother QL-800 + Imprimir prueba (taquilla/admin)
c9f9e2b  2026-09-08  [cursor     ] feat(admin): deepen event workspace modules
c8d212b  2026-09-08  [cursor     ] feat(admin): Cmd-K EVENT ranking + breadcrumbs hub title
61371d9  2026-09-08  [cursor     ] fix(admin): redirect ES event workspace paths to EN canon
17857c4  2026-09-08  [cursor     ] feat(admin): EN event workspace + design density tokens
5272b07  2026-09-08  [cursor     ] feat(admin): shell GLOBAL vs EVENT MODE nav
31c2d63  2026-09-08  [cursor     ] feat(admin): role landings via SurfaceResolver web
33141f7  2026-09-08  [cursor     ] feat(admin): event workspace shell + dual nav
1dd3840  2026-09-08  [cursor     ] docs: Experience web IA audit GLOBAL vs EVENT
494f7a7  2026-09-08  [cursor     ] fix(auth): resolve eventId from X-Event-Id header
1db872c  2026-09-08  [cursor     ] fix(auth): JwtStrategy event-scoped effective permissions
e37113d  2026-09-08  [cursor     ] test(auth): effective permissions + RolesGuard/EventScope specs

--- Sin commitear ahora mismo ---
 M apps/admin/lib/print-agent.ts
 M apps/taquilla/app/ajustes/page.tsx
 M apps/taquilla/lib/thermal.ts
 M package.json
 M tools/print-bridge/.env.example
 M tools/print-bridge/package.json
 M tools/print-bridge/server.mjs
?? .ai/EXEC-PACKET.md
?? .ai/FUSION-STATE.json
?? .ai/LAST-BOOT.md
?? tools/print-bridge/start.cmd
?? tools/print-bridge/start.ps1

!! 12 archivo(s) sin commitear. Es trabajo del turno ANTERIOR.
!! NO los reescribas. Antes de tocar nada, ejecuta:
!!     pwsh -File C:\dev\scripts\relevo\relevo.ps1 salvar

--- Alcance de esos cambios ---
 apps/admin/lib/print-agent.ts      |  78 +++++++++++++++--
 apps/taquilla/app/ajustes/page.tsx |   3 +
 apps/taquilla/lib/thermal.ts       |  94 ++++++++++++++++++--
 package.json                       |   1 +
 tools/print-bridge/.env.example    |  11 ++-
 tools/print-bridge/package.json    |   3 +-
 tools/print-bridge/server.mjs      | 173 +++++++++++++++++++++++++++++++------
 7 files changed, 317 insertions(+), 46 deletions(-)

--- .ai/RELEVO.md ---
# RELEVO

- **Último turno:** cursor
- **Fecha:** 2026-09-08
- **Rama:** main
- **HEAD:** (ver commit de cierre) — feat(print): agente local QL-800 + Imprimir prueba

## 3 líneas
Agente local `tools/print-bridge` (127.0.0.1:9631) imprime etiquetas vía spooler
Windows `Brother QL-800`. Botón «Imprimir prueba» en taquilla Ajustes y admin
Dispositivos. Docs: `docs/IMPRESORA-QL800.md`. No toca Hetzner.

## Qué dejó el turno anterior y sigue en pie

- HEAD previo: `c9f9e2b` — deepen event workspace modules (Agent 5).
- Shell GLOBAL↔EVENT, landings, workspace EN, density tokens.
- JwtStrategy event-scoped permissions; login/`/me` org-level.
- Migración prod RBAC **no aplicada**.
- Corporativo Hetzner estable; bloqueos venta MP/Brevo.

## Hecho en este turno

- Disco: Windows tiene **Brother QL-800** (USB002), no Epson LabelWorks.
- Stack previo: taquilla ESC/POS + Web Serial + puente referenciado pero **sin** `tools/print-bridge`; face 5×8 Chrome; gafetes PDF.
- Nuevo: `tools/print-bridge` (server.mjs + print-label.ps1 + .env.example).
- `thermal.ts`: `printTestLabelViaBridge` + health enriquecido.
- UI: taquilla `/ajustes` «Imprimir prueba»; admin `/access/devices`.
- Smoke local: `POST /test` → paper `62mm x 29mm` OK.

## A medias / siguiente

- Filtrado órdenes por `eventId` en API (list select aún sin `event.id`).
- Agent 6: 301 ES→EN en middleware; no romper `acceso.*`.
- Migración RBAC prod pendiente de Adam.
- Alta/edición team por evento en web.
- QL: ajustar `LABEL_*` al rollo DK real si 62×29 no es el cargado; QR en etiqueta aún no.

## No tocar

- Android / iOS (salvo que Adam lo pida).
- FICTI (`demo.` / `panel.` en DigitalOcean).
- Corporativo (salvo que Adam lo pida).
- `apps/api` auth.
- No `git reset --hard` / stash drop.
- No migraciones prod.

---

# Turnos corporativos anteriores (referencia; no retomar aquí)

Ver historial git `412701f`…`d7ca9fe` y commits corporate del 2026-09-08.
Pendientes corporativos que siguen vivos: BREVO/SMTP vacíos, `types/react-dom.d.ts`
parche, fechas terror `TODO(confirmar operador)`, fotos propias del venue.



```

Arsenal: C:\Users\adpoz\Projects\ai-oss-2026
Protocolo: C:\dev\scripts\ai-os\FUSION-PROTOCOL.md
