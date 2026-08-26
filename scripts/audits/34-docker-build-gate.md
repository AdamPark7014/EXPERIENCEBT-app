# 34 — Docker API build gate (`dist/main.js`)

**Date:** 2026-07-31  
**Source:** `C:/Users/adpoz/OneDrive/Documentos/SOFTWARE/Registro-eventos-app`  
**Build host tree:** `C:/dev/Registro-eventos-app`  
**Mode:** VERIFY ONLY — **no deploy**

---

## Goal

Fail the API image build early if Nest does not emit `apps/api/dist/main.js` (common failure: wrong `rootDir` → `dist/src/main.js`). Keep `@registro/shared` entrypoints on compiled `dist`, and keep API `tsconfig` scoped to `./src` with no stray path mappings.

---

## Checks

| Item | Expected | OneDrive | `C:/dev` | Verdict |
|------|----------|----------|----------|---------|
| `infra/docker/Dockerfile.api` build stage | `test` / explicit FATAL if `apps/api/dist/main.js` or `worker.js` missing | Present (FATAL echo + exit 1) | Mirrored | **PASS** |
| `packages/shared/package.json` | `main` / `types` / `exports` → `./dist/*` | `./dist/index.js` + `.d.ts` | Same | **PASS** |
| `apps/api/tsconfig.json` | `"rootDir": "./src"` | Yes | Yes | **PASS** |
| API tsconfig paths | No `compilerOptions.paths`; `include` only `src/**/*` | No `paths`; include `src/**/*` | Same | **PASS** |
| `apps/api/tsconfig.build.json` | Extends base; excludes tests | Extends + excludes `**/*.test.ts` | Same | **PASS** |

### Dockerfile gate (build stage)

After `npm run build --workspace=apps/api`, the image build **must** fail unless:

- `apps/api/dist/main.js` exists
- `apps/api/dist/worker.js` exists

Failure messages call out the `dist/main.js` vs `dist/src/main.js` pitfall.

### Shared package entry

```json
"main": "./dist/index.js",
"types": "./dist/index.d.ts",
"exports": { ".": { "types": "./dist/index.d.ts", "require": "./dist/index.js", "default": "./dist/index.js" } }
```

### API tsconfig (relevant)

- `"outDir": "./dist"`
- `"rootDir": "./src"`
- `"include": ["src/**/*"]`
- **No** `paths` aliases that would pull non-`src` files into the emit graph

---

## Local nest build verify

Working directory: `C:/dev/Registro-eventos-app`

```bash
npm run build --workspace=@registro/shared
npm run build --workspace=apps/api
```

| Artifact | Present after build |
|----------|---------------------|
| `apps/api/dist/main.js` | **OK** |
| `apps/api/dist/worker.js` | **OK** |
| `packages/shared/dist/index.js` | **OK** |

**Exit:** both workspace builds **0**. Label: `NEST_BUILD_OK`.

No Docker image build or remote deploy was run for this audit.

---

## Mirror

| File | Sync OneDrive → `C:/dev` |
|------|--------------------------|
| `infra/docker/Dockerfile.api` | **OK** |
| `packages/shared/package.json` | **OK** |
| `apps/api/tsconfig.json` | **OK** |
| `apps/api/tsconfig.build.json` | **OK** |
| `scripts/audits/34-docker-build-gate.md` | **OK** (both trees) |

---

## Verdict

**PASS** — Dockerfile fails closed without `dist/main.js` / `worker.js`; shared resolves from `dist`; API `rootDir` is `./src` with no bad path mappings; local Nest emit layout verified on `C:/dev`.

Does **not** clear production cutover blockers in `00-GO-NOGO.md`.
