# Claude Code en este repo

@AGENTS.md

**Git: solo `main`.** Sin ramas, worktrees, PRs ni force-push; nada de `EnterWorktree` ni subagentes con `isolation: "worktree"`. Todo commit va directo a `main` y se sube con `git pull --rebase origin main && git push origin main`. Regla completa: `C:\dev\scripts\ai-os\GIT-SOLO-MAIN.md`.
# Compact instructions

Al resumir conserva siempre: lo que pidió, decidió y aprobó Adam (sus palabras y la hora); versión en producción y versión
de regreso de cada parte; lo que está a medias con sus archivos y commits; pendientes, avisos programados y qué hilo espera
qué; fallas ya investigadas y su causa. Omite salidas de comandos, código ya guardado en main y pasos terminados.
