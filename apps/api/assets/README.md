# Badge static assets

| File | Source (legacy) | Used by |
|------|-----------------|---------|
| `gala-de-estrellas.png` | `backend/GALA DE ESTELLAS.png` | `BadgeService.generateSimplePdf` |

Resolved at runtime via `resolveBadgeAssetPath()` (dist-adjacent / cwd / monorepo layouts).
Dockerfile.api copies this folder into the runner image.
