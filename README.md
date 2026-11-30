# Voice-Ops — Voice-First Manufacturing Operations Coordination

Transforms a dictated shop-floor update (typed via Wispr Flow) into a structured,
contextualised operational incident with impact analysis, human-approved actions
and a traceable shift handover.

## Stack

- Next.js 16 (App Router, Server Components by default, Server Actions for mutations)
- TypeScript strict
- Tailwind CSS 4
- Prisma 7 + SQLite (driver adapter: `@prisma/adapter-better-sqlite3`)
- Zod 4 for all runtime/AI-output validation
- Vitest for business-logic tests
- AI provider abstraction: OpenAI-compatible API (`OPENAI_API_KEY`), Gemini
  (`GEMINI_API_KEY`, via Google's OpenAI-compatible endpoint), or OpenRouter
  (`OPENROUTER_API_KEY`); deterministic rule-based extractor as fallback.
  Set `AI_PROVIDER` to force one; auto-detection order: OpenAI → Gemini →
  OpenRouter → rules. The demo never depends on a key.

## Commands

```bash
pnpm install
npx prisma migrate dev     # apply schema
npx prisma db seed         # reset demo data
pnpm dev                   # develop at http://localhost:3000
pnpm build                 # production build
pnpm lint                  # eslint
pnpm test                  # vitest (business logic)
```

## Architecture

```
src/
  app/                  # routes (dashboard route group) + server actions
  components/           # layout/, ui/, incidents/, dashboard/ (presentational)
  config/domain.ts      # domain vocabulary, status machines, transitions
  lib/ai/               # provider abstraction, Zod schemas, rule-based fallback
  lib/                  # db client, utils
  services/             # business logic: incidents, impact, actions, handover...
  types/                # domain types shared across layers
prisma/                 # schema + seed
tests/                  # vitest unit tests for business logic
```

Key principle: **LLM never computes operational facts.** The AI layer only
interprets language; all entity resolution, inventory math, availability checks
and state transitions are deterministic application code (see `src/services/`).
