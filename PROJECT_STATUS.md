# PROJECT STATUS

## Phase 0 — Foundation ✅
- Next.js 16.4.6 + React 19 + TS strict + Tailwind 4 scaffolded (pnpm).
- Prisma 7 + SQLite via driver adapter; `prisma/migrations/*_init` applied.
- Seed script (`prisma/seed.ts`): Shree Balaji Precision Components — 6 machines,
  5 production orders, 6 materials, 5 employees, 2 historical incidents + 2 actions.
- `pnpm build` passes; lint config from scaffold.
- Decision: SQLite instead of Postgres for the prototype (zero external services,
  identical Prisma API; swap `datasource` + adapter to move to Postgres).
- Decision: AI provider abstraction (OpenAI-compatible protocol) with three
  providers — OpenAI, Gemini, OpenRouter — plus a deterministic rule-based
  extractor as first-class fallback; no API key is required for the demo.
  `AI_PROVIDER` env var forces a provider; invalid/failed LLM output always
  degrades gracefully to rules with a UI warning.

## Phase 1 — Design system & app shell ✅
- Design tokens in `src/app/globals.css` (light industrial theme).
- UI kit: `src/components/ui/*` (card, badge, status badge, button, empty state,
  stat card, evidence badge, page header, skeleton, table primitives).
- App shell: sidebar navigation + topbar + responsive layout
  (`src/components/layout/`, `src/app/(dashboard)/layout.tsx`).

## Phase 2 — Data model, services ✅
- Schema: Factory, Employee, Machine, ProductionOrder, Material, OrderMaterial,
  Incident, IncidentOrder, RecommendedAction, ActivityLog (see prisma/schema.prisma).
- Service layer: machine/production/inventory/incident/action/handover services +
  entity resolution + impact analysis (all deterministic).
- Seed repeatable; verified counts.

## Phase 3 — Voice-first incident reporting ✅
- `/incidents/new`: large dictated-text input (Wispr Flow compatible — plain
  textarea), example prompts, server-action extraction, editable review screen,
  ambiguity resolution, save.
- Extraction via `src/lib/ai`: Zod-validated structured output; OpenAI-compatible
  provider when key present; rule-based extractor fallback for demo scenarios.

## Phase 4 — Contextual intelligence & impact analysis ✅
- Entity resolution (machines by code/name/aliases; orders by number, product,
  quantity and deadline hints) with multi-match ambiguity handling.
- Impact analysis: affected orders, alternative machines, material coverage,
  deadline risk — facts vs risks vs unknowns, labelled with evidence badges.
- Incident detail page shows traceable evidence linking analysis to records.

## Phase 5 — Actions & approval workflow ✅
- Recommendation engine per category (deterministic).
- Approve / reject / edit via server actions with real state changes
  (machine status, order flags/hold/reassignment, notification log entries).
- Activity timeline per incident; dashboard metrics update from live data.
- Guardrails: no double approval, rejected actions mutate nothing, status
  transitions validated against `INCIDENT_STATUS_TRANSITIONS`.

## Phase 6 — Incident management & shift handover ✅
- `/incidents` list with category/status/priority filters + sorting.
- `/incidents/[id]` detail with impact, actions, activity history, resolution.
- `/handover`: generated summary strictly derived from records, copyable.

## Phase 7 — QA & polish ✅
- Vitest unit tests: entity resolution, impact analysis, inventory math,
  action effects, incident transitions, handover generation, AI schema validation.
- E2E scenario walkthroughs verified against the running app (breakdown +
  material shortage), including dashboard/handover reflection.
- Known issues listed below.

## Phase 8 — UI refinement: premium industrial operations cockpit ✅
- New warm light-mode token system (`src/app/globals.css`): paper background,
  deep-blue accent, navy control-tower surfaces, Geist Mono for operational
  identifiers (INC-/PO-/M-/MAT- codes).
- Rebuilt UI kit: Card with accent top-rule variant + kicker labels, dot-style
  StatusBadge/StatusPill, tighter radii (rounded-lg/md), refined buttons
  (incl. navy variant), tables with sunken header rows and min-width (no
  column clipping), StatCard with mono numerals and top rule.
- Navy sidebar: distinct control-tower identity, active item = raised row +
  accent bar; verified exact-match for `/` and prefix match for sections;
  mobile top bar with pill nav.
- Dashboard redesigned around operational awareness: stat strip → critical
  alerts (severity bars, navigable) → machine status board (per-machine state
  tiles with load + service dates) → incident feed table → delivery exposure
  with urgency meters + audit-trail timeline.
- Incident reporting redesigned as a voice-first workspace: navy header,
  3-step Wispr Flow instructions, focused textarea with inner shadow and
  ready-state counter, processing overlay, example dictation chips, and a
  "What the system identifies" context panel. No fake microphone UI.
- Consistency pass across incidents list/detail, production, machines,
  inventory, handover, settings: mono identifiers, refined form fields,
  rounded-lg surfaces, consistent empty/error/loading states.
- Verified: tsc clean, eslint clean, 33/33 tests pass, production build OK,
  all routes 200, active-nav/machine-board/alerts/report-workspace markers
  confirmed in rendered HTML, demo data re-seeded to clean state.

## Phase 9 — Gamified operations cockpit (implementable subset) ✅
- New deps (each justified): sonner (toasts), recharts (charts),
  @radix-ui/react-alert-dialog (consequential-action confirmations),
  @radix-ui/react-tooltip (accessible tooltips).
- shadcn-style wrappers on our own tokens: AlertDialog, Tooltip, Toaster
  (src/components/ui/).
- New dashboard sections, all from real data:
  - Order-completion ring (aggregate active-order quantities) with an honest
    "shift-level tracking not recorded" note (no per-shift logs in schema).
  - Operational objectives panel: outstanding/approved actions + open
    incident follow-ups, linked to incidents, with deterministic progress
    notes computed from linked order quantities; pending items visibly
    "needs approval".
  - Machine status board upgraded: clickable tiles → new /machines/[id]
    detail page (orders, incident history, profile); open-incident indicator
    with accessible tooltip per machine.
  - Resolution-consistency heatmap (8 weeks, incident resolved/day) with
    legend and an explicit note that handovers/on-time/output are not
    recorded and therefore not shown.
  - Reported-vs-resolved incident flow chart (Recharts, 14 days) — honest
    substitute for the production trend chart (no time-series output data).
  - Activity feed upgraded to a typed icon timeline (reported / approved /
    rejected / reassigned / resolved / machine events).
- Handover copy now confirms via toast; action approve/reject/complete use
  AlertDialog confirmations + success/error toasts; incident status changes
  toast on success/failure.
- Explicitly deferred (requires schema/backend work, documented in chat):
  per-shift production logs & shift progress targets, production trend /
  machine utilisation charts, handover completion records, action
  dependencies, on-time delivery tracking.
- Verified: tsc, eslint, 33/33 tests, production build (incl. new route),
  e2e scenario script (approvals/rejections/guards intact), all routes 200,
  demo data re-seeded.

## Phase 10 — Packaging: env template, docs, Docker ✅
- `.env.example` documenting every variable (DB, AI providers, AI_PROVIDER selector).
- README rewritten: quick start, env table, Docker instructions, 2-minute demo
  walkthrough, commands, architecture, testing, limitations.
- Docker: multi-stage Dockerfile (node:22-slim + openssl + native-build deps),
  docker-compose.yml with a persistent volume for the SQLite file, entrypoint that
  runs `prisma migrate deploy` + seeds only when the DB is empty (restarts never
  wipe data), AI keys passed through from host .env.
- Fix found via containerised build: DB-backed pages were being prerendered with
  build-time data — all data-backed routes are now `force-dynamic` (correctness fix,
  also required for a clean Docker build).
- Verified live: `docker compose up --build` → migrate → seed-once → all pages 200
  with live data; container restart skips seeding and preserves data.

## Known limitations
- Single-tenant demo: no auth/users beyond seeded employees (actor names are
  session constants).
- Rule-based extractor covers natural phrasings of the six categories; an
  LLM key unlocks open-ended phrasing.
- SQLite file DB — not for concurrent multi-user production use.
