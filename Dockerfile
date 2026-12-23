# ── Dependencias ─────────────────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --fund=false

# Operational runtime needs tsx for idempotent seeding and admin commands,
# but does not need build, lint, or test dependencies.
FROM deps AS prod-deps
RUN npm prune --omit=dev

# ── Build Stage ──────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG BUILD_REVISION
ENV NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION=$BUILD_REVISION
# Next collects API route data at build time, and the database module requires
# a URL even though the production database must only be provided at runtime.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build npm run build

# ── Production Stage ─────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
ARG BUILD_REVISION
ENV NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION=$BUILD_REVISION
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/src ./src
COPY --from=builder /app/drizzle ./drizzle
COPY --from=builder /app/scripts ./scripts
# Dumps canónicos de seed (db/seed/*.sql): readDumpStatements los resuelve desde
# cwd /app para que `npm run db:seed-reference-catalogs` funcione in-container
# (docs/deployment.md). No excluir db/ de la imagen.
COPY --from=builder /app/db ./db
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
# tsconfig.cli.json: los CLI db:bootstrap/db:seed/db:seed-config lo pasan a tsx con
# --tsconfig para resolver el marcador server-only (stub en scripts/stubs/). Sin este
# archivo, docker-entrypoint.sh con AUTO_MIGRATE_ON_BOOT=true aborta el arranque.
COPY --from=builder /app/tsconfig.cli.json ./tsconfig.cli.json
COPY --from=builder /app/postcss.config.mjs ./postcss.config.mjs
COPY --from=builder /app/eslint.config.mjs ./eslint.config.mjs
COPY --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["sh", "./docker-entrypoint.sh"]
