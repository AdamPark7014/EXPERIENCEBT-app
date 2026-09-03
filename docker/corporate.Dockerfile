# syntax=docker/dockerfile:1.7
#
# Build (from repo root):
#   docker build -f docker/corporate.Dockerfile --ignorefile docker/.dockerignore \
#     -t experiencebt-corporate .
#
# Prefer: ./docker/build.ps1 -Dockerfile docker/corporate.Dockerfile -Tag experiencebt-corporate
#
# Marketing landing (`apps/corporate`). No API URL bake-in — static site.
# BLOCKER: apps/corporate/next.config.ts may have no `output: 'standalone'`.
# This image uses `next start` (full node_modules + .next), same as web/admin.

ARG NODE_VERSION=22
ARG PNPM_VERSION=10.30.3

FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION
RUN apk add --no-cache libc6-compat tini \
  && corepack enable \
  && corepack prepare "pnpm@${PNPM_VERSION}" --activate
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.9.14 prune @experiencebt/corporate --docker

FROM base AS deps
RUN apk add --no-cache python3 make g++
ENV CI=true
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM base AS builder
ENV CI=true \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/ .
COPY --from=pruner /app/out/full/ .
COPY turbo.json tsconfig.json tsconfig.packages.json ./
RUN pnpm turbo run build --filter=@experiencebt/corporate...

# deploy omits gitignored .next; overlay after deploy
RUN pnpm --filter=@experiencebt/corporate deploy --legacy --prod /deploy \
  && cp -a apps/corporate/.next /deploy/.next \
  && if [ -d apps/corporate/public ]; then cp -a apps/corporate/public /deploy/public; fi \
  && cp apps/corporate/next.config.ts /deploy/next.config.ts

FROM node:${NODE_VERSION}-alpine AS runner
RUN apk add --no-cache libc6-compat tini wget \
  && addgroup -g 1001 -S boletera \
  && adduser -S -u 1001 -G boletera boletera
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3010 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=boletera:boletera /deploy/ ./
USER boletera
EXPOSE 3010
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3010}/" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3010"]
