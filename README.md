# IronHide — Voice-First Manufacturing Operations Coordination

Ironhide turns a dictated shop-floor update (typed via **Wispr Flow**) into a structured,
contextualised operational incident — with impact analysis grounded in factory records,
human-approved corrective actions and a traceable shift handover.

Built for small manufacturing businesses: the supervisor keeps speaking naturally;
Ironhide does the coordination.

## What it does

1. **Report** — dictate an update ("Machine 3 has stopped because the bearing overheated.
   The 500-unit order for Friday is affected…") into the voice-first workspace.
2. **Extract** — an AI provider (or the built-in rule-based fallback) pulls out category,
   cause, machine, quantity, deadline and urgency into a strict, validated structure.
3. **Resolve** — deterministic matching connects "Machine 3" to machine `M3` and "the
   500-unit order for Friday" to `PO-2041`; ambiguous matches ask you to decide.
4. **Analyse** — impact is recomputed live from records: affected orders and deadline
   risk, alternative machines, material shortfalls — each value labelled *From records /
   Reported / Computed / AI suggestion / Unknown*.
5. **Act** — recommended actions (maintenance, order flags, reassignment, notifications)
   require explicit human approval; approving applies a real state change and logs it.
6. **Hand over** — a copy-ready shift summary generated strictly from stored records.

The LLM never computes operational facts — all inventory math, availability checks and
state transitions are deterministic, unit-tested application code.

## Tech stack

Next.js 16 (App Router) · TypeScript strict · Tailwind CSS 4 · Prisma 7 + SQLite ·
Zod 4 · Vitest · Recharts · Radix UI primitives · Sonner · lucide-react

## Quick start (local)

Prerequisites: **Node.js 20.19+ / 22.12+ / 24+** and **pnpm** (`corepack enable`).

```bash
pnpm install                     # install dependencies
cp .env.example .env             # create your env file (works as-is, no keys needed)
npx prisma migrate dev           # create + apply the schema
npx prisma db seed               # load the demo factory data
pnpm dev                         # http://localhost:3000
```

Reset the demo to its initial state at any time:

```bash
npx prisma db seed
```

## Environment variables

Copy `.env.example` to `.env`. Nothing is required to run the demo — AI keys are optional.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | SQLite connection, e.g. `file:./prisma/dev.db` |
| `AI_PROVIDER` | Force a provider: `openai` \| `gemini` \| `openrouter` \| `rules` (default: auto-detect) |
| `OPENAI_API_KEY` / `OPENAI_MODEL` / `OPENAI_BASE_URL` | Any OpenAI-compatible endpoint |
| `GEMINI_API_KEY` / `GEMINI_MODEL` / `GEMINI_BASE_URL` | Google Gemini (OpenAI-compatible endpoint used automatically) |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` / `OPENROUTER_BASE_URL` | OpenRouter; free models such as `nvidia/nemotron-3.5-super-vl:free` work |

Auto-detection order without `AI_PROVIDER`: **OpenAI → Gemini → OpenRouter → rules**.
If a provider fails or returns invalid output, extraction silently falls back to the
deterministic rule-based extractor — reporting never breaks.

## Run with Docker

```bash
docker compose up --build
```

Then open http://localhost:3000. The container:

- applies migrations on start (`prisma migrate deploy`),
- seeds demo data **only if the database is empty** — restarting or rebuilding never
  wipes operational data,
- stores the SQLite file on the `ironhide-data` volume (`/data/ironhide.db`).

AI keys are passed through from your host `.env` automatically. To reset the demo data:

```bash
docker compose down -v && docker compose up --build   # -v also wipes the volume
```

## Demo walkthrough (2 minutes)

1. Open **Report incident** in the sidebar.
2. Dictate or paste:
   > "Machine 3 has stopped because the bearing overheated. The 500-unit order for
   > Friday is affected. We have another machine available, but maintenance needs to
   > inspect it before we move production."
3. **Analyse update** → review the extracted fields, confirm the `M3` / `PO-2041`
   matches, save.
4. On the incident page: see the impact analysis (alternative machine `M6`, deadline
   risk on `PO-2041`), then **Approve** the maintenance and reassignment actions —
   watch machine and order states actually change.
5. Open **Shift handover** — the summary now includes everything that happened.
6. Check the **Overview** dashboard: objectives, machine board and alerts all reflect
   the new state.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build / serve |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest business-logic suite (33 tests) |
| `npx prisma migrate dev` | Apply schema changes |
| `npx prisma db seed` | Reset demo data |
| `npx tsx scripts/e2e-scenarios.ts` | End-to-end scenario walkthrough (re-seed after) |
| `npx tsx scripts/test-ai-provider.ts` | Live 4-scenario test of the configured AI provider |

## Architecture

```
src/
  app/                  # routes + server actions (mutations are validated server-side)
  components/           # layout/, ui/, dashboard/, incidents/, handover/
  config/domain.ts      # domain vocabulary, status machines, transition rules
  lib/ai/               # provider abstraction, Zod schemas, rule-based fallback
  lib/db.ts             # Prisma client (lazy singleton, SQLite driver adapter)
  services/             # ALL business logic: incidents, impact, actions, handover…
  types/                # domain types shared across layers
prisma/                 # schema, migrations, seed
scripts/                # e2e scenarios, provider test, seed-if-empty
tests/                  # vitest unit tests for business logic
```

Key principle: **UI components are presentational; services own the logic.** Server
Components fetch through services; mutations go through server actions that validate
all input with Zod. Approval effects run in database transactions with activity logging.

## Testing

```bash
pnpm test        # entity resolution, inventory math, deadline risk, status
                 # transitions, extractor behaviour, AI output validation,
                 # handover rendering
```

`scripts/e2e-scenarios.ts` walks the two full demo scenarios (machine breakdown,
material shortage) against a real database, including approval state changes and
guard rails (double-approval blocked, resolution requires notes, rejection mutates
nothing). Re-seed afterwards.

## Known limitations

- Single-tenant demo: no authentication; the approving actor is a session constant.
- SQLite file database — fine for the demo, swap the Prisma datasource + adapter for
  multi-user production.
- Free-tier AI models (OpenRouter `:free`, Gemini free tier) are rate-limited; the
  rule-based fallback covers the demo scenarios when that happens.
