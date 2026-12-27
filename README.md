# BriefReady

AI-powered project requirement analysis and brief generation platform. Transforms unstructured client requests into structured, evidence-backed, and editable project briefs.

> **Current Status:** Phase 3 complete (live Google Gemini API Project Understanding Engine behind `POST /api/project-understanding`, isolated `LLMProvider`/`GeminiProvider`, shared Zod context schemas, deterministic quote-provenance guard, and connected React frontend). Requirement discovery, classification, and live brief generation begin in Phase 4+.

---

## Documentation

- [Product Requirements Document (`docs/PRD.md`)](./docs/PRD.md)
- [System Architecture (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)
- [API Specification (`docs/API_SPECIFICATION.md`)](./docs/API_SPECIFICATION.md)
- [Development Plan (`docs/DEVELOPMENT_PLAN.md`)](./docs/DEVELOPMENT_PLAN.md)
- [Open Questions (`docs/OPEN_QUESTIONS.md`)](./docs/OPEN_QUESTIONS.md)

---

## Repository Structure

```text
briefready/
├── apps/
│   ├── web/            # React + TypeScript + Vite + Tailwind CSS + shadcn/ui (Cloudflare Pages)
│   │   └── src/
│   │       ├── components/   # common, layout, analysis, requirements, brief, deliverables, questions, dod, ui
│   │       ├── pages/        # AnalyzePage, AnalysisPage, BriefPage, DeliverablesPage, QuestionsPage, DefinitionOfDonePage
│   │       ├── mocks/        # E-commerce, Portfolio, and AI Agricultural App fixtures + exact offset helper
│   │       ├── services/     # api-client.ts (Phase 1 health), analysis-service.ts, mock-analysis-service.ts
│   │       ├── hooks/        # useBackendHealth, useClipboard, useWorkspace
│   │       ├── lib/          # utils, validation, formatters
│   │       ├── types/        # api.ts, domain.ts
│   │       └── styles/       # Centralized Tailwind v4 & CSS variable design tokens
│   └── api/            # Hono + TypeScript (Cloudflare Workers — unchanged from Phase 1)
├── packages/
│   ├── shared-types/   # Common API TypeScript types
│   ├── schemas/        # Shared Zod validation schemas
│   └── shared-utils/   # Minimal reusable URL/origin helpers
├── docs/               # Phase 0 product & architecture documentation
└── tests/
    ├── fixtures/       # Synthetic test fixtures
    ├── integration/    # Cross-package schema & utility tests
    └── evaluation/     # Reserved for intelligence evaluation suite (Phase 4+)
```

---

## Implemented Screens (Phase 2)

1. **Analyze Request** — Multiline request input, validation, character counter, clear button, sample loaders, **Essential / Deep** mode selector, and loading/error states.
2. **Project Analysis** — Dynamic project overview, requirement summary strip, key insights, verbatim Original Client Request with inline **Confirmed** (green) and **Unclear** (amber) highlights, filterable/expandable requirement cards.
3. **Project Brief** — 11 editable sections distinguishing confirmed items, suggested criteria, and `"To be confirmed"` fields, with local session save, reset draft, section copy, and full brief copy.
4. **Deliverables Checklist** — Completion progress bar, toggle complete/pending, edit, add/remove manual deliverables, and Markdown copy.
5. **Client Questions** — Priority-grouped (**High / Medium / Low**) editable questions with rationale, add/delete, individual copy, and copy-all.
6. **Definition of Done** — Editable acceptance criteria with verification method, status labels (`Confirmed by request`, `Suggested criterion`, `To be confirmed`), checklist toggles, and copy.

---

## Local Development Setup

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Configure local environment files:**

   - Frontend (`apps/web/.env`): Copy `apps/web/.env.example` → `apps/web/.env` (`VITE_API_BASE_URL=http://localhost:8787`)
   - Backend (`apps/api/.dev.vars`): Copy `apps/api/.dev.vars.example` → `apps/api/.dev.vars` and set your own Gemini API key:
     ```env
     GEMINI_API_KEY=your_actual_key_here
     GEMINI_MODEL=gemini-3.8-flash
     ALLOWED_ORIGINS=http://localhost:5173
     ```
     _(Never commit `.dev.vars` or expose `GEMINI_API_KEY` in frontend code or `VITE_*` variables.)_

3. **Start frontend and backend together:**

   ```bash
   pnpm dev
   ```

   - **Frontend (Vite):** `http://localhost:5173`
   - **Backend (Wrangler):** `http://localhost:8787`
   - **Health Check:** `http://localhost:8787/api/health`

---

## Available Scripts

| Command             | Description                                                               |
| ------------------- | ------------------------------------------------------------------------- |
| `pnpm dev`          | Builds shared packages and starts both `web` and `api` dev servers        |
| `pnpm dev:web`      | Starts the React/Vite frontend only (`http://localhost:5173`)             |
| `pnpm dev:api`      | Starts the Hono/Cloudflare Workers backend only (`http://localhost:8787`) |
| `pnpm build`        | Builds shared packages, frontend bundle, and Worker dry-run bundle        |
| `pnpm typecheck`    | Runs strict TypeScript checks across all workspace packages and apps      |
| `pnpm lint`         | Runs ESLint across the repository                                         |
| `pnpm format`       | Formats files with Prettier                                               |
| `pnpm format:check` | Checks formatting without modifying files                                 |
| `pnpm test`         | Runs Vitest unit, schema, API, and React UI tests                         |

---

## Security & Demo Mode Notes

- **Demo Mode:** Phase 2 uses a mock analysis service (`apps/web/src/services/mock-analysis-service.ts`). No live AI calls or database writes occur yet.
- **No fabricated highlights:** Custom text entered outside the 3 curated fixtures is preserved verbatim without fake evidence highlights.
- **Secret isolation:** Keep all secrets exclusively on the backend (`apps/api/.dev.vars` locally, Cloudflare Worker secrets in production). Never expose API keys in `VITE_*` variables.
