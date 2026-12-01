#!/bin/sh
set -e

echo "[entrypoint] applying database migrations…"
npx prisma migrate deploy

echo "[entrypoint] seeding demo data if the database is empty…"
node scripts/seed-if-empty.mjs

echo "[entrypoint] starting Ironhide on port ${PORT:-3000}…"
exec npx next start -p "${PORT:-3000}"
