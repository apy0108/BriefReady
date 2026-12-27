# BriefReady

AI-powered project requirement analysis and brief generation platform. Transforms unstructured client requests into structured, evidence-backed, and editable project briefs.

> **Current Status:** Phase 1 complete (monorepo setup, shared packages, Hono/Cloudflare Workers API shell, React/Vite/Tailwind/shadcn/ui frontend shell, and automated baseline tests). Gemini API integration and the dynamic intelligence engine are **not** implemented yet.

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
│   └── api/            # Hono + TypeScript (Cloudflare Workers)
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

## Prerequisites

- **Node.js** `>= 20`
- **pnpm** `>= 9`

---

## Local Development Setup

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Configure local environment files:**

   - Frontend (`apps/web/.env`):
     Copy `apps/web/.env.example` to `apps/web/.env`:
     ```env
     VITE_API_BASE_URL=http://localhost:8787
     ```
   - Backend (`apps/api/.dev.vars`):
     Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars`:
     ```env
     GEMINI_API_KEY=
     ALLOWED_ORIGINS=http://localhost:5173
     ```
     _(Never commit `.env` or `.dev.vars`. `GEMINI_API_KEY` is reserved for Phase 3+ and unused in Phase 1.)_

3. **Start frontend and backend together:**

   ```bash
   pnpm dev
   ```

   - **Frontend (Vite):** `http://localhost:5173`
   - **Backend (Wrangler):** `http://localhost:8787`
   - **Health Check:** `http://localhost:8787/api/health`

4. **Verify connectivity:**

   Open `http://localhost:5173`. The **API Status** badge in the top header should report **Connected**.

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
| `pnpm test`         | Runs Vitest unit and integration tests                                    |

---

## Current API Endpoints (Phase 1)

| Method | Path          | Purpose                                                                        |
| ------ | ------------- | ------------------------------------------------------------------------------ |
| `GET`  | `/api`        | Basic API metadata response                                                    |
| `GET`  | `/api/health` | Health check returning `{ success: true, message, data: { status, service } }` |

---

## Security Notes

- Keep all secrets exclusively on the backend (`apps/api/.dev.vars` locally, Cloudflare Worker secrets in production).
- Never place API keys in `VITE_*` variables or frontend code.
- Request logging records only method, path, status, duration, and `X-Request-Id`—never headers, bodies, or secrets.
