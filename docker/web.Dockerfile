# syntax=docker/dockerfile:1.7
#
# Build (from repo root):
#   docker build -f docker/web.Dockerfile --ignorefile docker/.dockerignore \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api/v1 \
#     -t boletera-web .
#
# Salida única de Next (SALIDA_UNICA=1): la imagen lleva solo lo que la tienda usa al correr, sin el
# node_modules completo. El disco del servidor es chico y guarda la versión viva y su regreso.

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
RUN pnpm dlx turbo@2.9.14 prune @boletera/web --docker

FROM base AS deps
RUN apk add --no-cache python3 make g++
ENV CI=true
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
# Root postinstall runs db:generate; web prune has no @boletera/database.
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM base AS builder
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ARG NEXT_PUBLIC_WEB_URL=http://localhost:3000
# Único evento activo (Adam, 12-12-2026): el default del build es la Feria; antes «terror» pintaba Casa del Terror
# en toda ruta que usara el nombre por omisión.
ARG NEXT_PUBLIC_EVENT_SLUG=feriapuebla
ENV CI=true \
    SALIDA_UNICA=1 \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_WEB_URL=${NEXT_PUBLIC_WEB_URL} \
    NEXT_PUBLIC_EVENT_SLUG=${NEXT_PUBLIC_EVENT_SLUG}
COPY --from=deps /app/ .
COPY --from=pruner /app/out/full/ .
COPY turbo.json tsconfig.json tsconfig.packages.json ./
RUN pnpm turbo run build --filter=@boletera/web...

# La salida única no trae `static` ni `public`: van a su lado. Se copia el contenido (`/.`): si Next ya
# dejó ahí un archivo suelto, copiar la carpeta la anidaba en `public/public` y el panel perdía sus imágenes.
RUN cp -a apps/web/.next/static apps/web/.next/standalone/apps/web/.next/static \
  && mkdir -p apps/web/.next/standalone/apps/web/public && cp -a apps/web/public/. apps/web/.next/standalone/apps/web/public/ \
  && mkdir -p apps/web/.next/standalone/apps/web/.next/cache

FROM node:${NODE_VERSION}-alpine AS runner
RUN apk add --no-cache libc6-compat tini wget \
  && addgroup -g 1001 -S boletera \
  && adduser -S -u 1001 -G boletera boletera
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=boletera:boletera /app/apps/web/.next/standalone/ ./
USER boletera
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/healthz" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
