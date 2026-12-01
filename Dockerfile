# ── deps: install with a full toolchain so native modules build ─────────────
FROM node:22-slim AS deps
# openssl: Prisma engines; python3/make/g++: fallback compile for better-sqlite3
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ── builder: generate Prisma client + build Next.js ─────────────────────────
FROM deps AS builder
COPY . .
# Build-time placeholder: prisma.config.ts strictly resolves DATABASE_URL even
# for `generate`; the real value is injected at runtime by docker-compose.
RUN DATABASE_URL="file:./prisma/dev.db" npx prisma generate
RUN DATABASE_URL="file:./prisma/dev.db" pnpm build

# ── runner: slim runtime; schema/migrations/seed come along for startup ─────
FROM node:22-slim AS runner
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=builder /app/prisma/migrations ./prisma/migrations
COPY --from=builder /app/prisma/seed.ts ./prisma/seed.ts
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/src ./src
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/scripts/seed-if-empty.mjs ./scripts/seed-if-empty.mjs
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
