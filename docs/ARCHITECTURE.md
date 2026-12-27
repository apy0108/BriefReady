# BriefReady — System Architecture Document

| Field                | Value                                         |
| -------------------- | --------------------------------------------- |
| **Product Name**     | BriefReady                                    |
| **Document Version** | 0.1.0 (Phase 0 — Draft for Approval)          |
| **Status**           | Draft — Pending Owner Approval                |
| **Current Phase**    | Phase 0: Product Documentation & Architecture |

---

## 1. Architectural Overview & Design Principles

BriefReady uses a **modular TypeScript monorepo** separating:

- **Presentation & Interactive Editing (`apps/web`)** — React + Vite + TypeScript + Tailwind CSS + shadcn/ui deployed on Cloudflare Pages.
- **Stateless Edge API & Intelligence Orchestrator (`apps/api`)** — Hono on Cloudflare Workers hosting the multi-stage Dynamic Requirement Intelligence Engine and the isolated Google Gemini API adapter.
- **Shared Contracts (`packages/*`)** — Single source of truth for TypeScript types, Zod runtime schemas, and pure deterministic utility functions shared between frontend, backend, and tests.

### Core Architectural Principles

1. **AI for understanding, code for truth:** LLMs extract meaning, surface nuances, and draft prose. Deterministic TypeScript modules validate structure, verify quotations verbatim against source text, enforce classification invariants, validate dependency graphs, and compute explainable priority scores.
2. **Modular multi-stage pipeline (no monolithic prompt):** Each pipeline stage has a focused responsibility, explicit input/output Zod schema, and testable boundary.
3. **Provider isolation:** Model-specific code lives strictly behind an `LLMProvider` interface. Gemini is the sole initial implementation, with model identifier read from configuration (never invented or hardcoded).
4. **Zero secret leakage:** All AI communication happens server-side on Cloudflare Workers.
5. **Fail closed on grounding:** Invalid schemas or unverified quotes never silently become `CONFIRMED` requirements.

---

## 2. High-Level Deployment & System Architecture

```mermaid
flowchart LR
    subgraph User["User Browser"]
        UI["BriefReady Web App\n(React + Vite + TS + Tailwind + shadcn/ui)"]
    end

    subgraph CF["Cloudflare Edge"]
        Pages["Cloudflare Pages\n(Static SPA Hosting)"]
        Worker["Cloudflare Workers\n(Hono REST API + Intelligence Engine)"]
        Secret["Worker Secrets\n(GEMINI_API_KEY)"]
        Cache["Optional Request Cache\n(Edge/In-Memory - OQ-04)"]
    end

    subgraph External["External Service"]
        Gemini["Google Gemini API\n(Structured JSON Output)"]
    end

    User -->|"HTTPS"| Pages
    Pages -->|"Serves SPA bundle"| UI
    UI -->|"HTTPS JSON (/api/v1/*)"| Worker
    Secret -.->|"Bound at runtime"| Worker
    Worker <-->|"Deduplicate unchanged inputs"| Cache
    Worker -->|"HTTPS (Isolated Adapter)"| Gemini
```

### Security & Trust Boundaries

- **Browser ↔ Worker:** Untrusted client input enters via HTTPS JSON; strictly validated by shared Zod schemas (`packages/schemas`), bounded by payload size limits, and protected by CORS allowlists.
- **Worker ↔ Gemini API:** Client request text is treated as untrusted data delimited clearly inside prompt templates to mitigate prompt injection. `GEMINI_API_KEY` never leaves the Worker runtime.
- **Gemini Output ↔ Verified Domain State:** Every LLM response is treated as untrusted output—parsed safely, validated with Zod, and verified deterministically against the original `rawRequest` before downstream use.

---

## 3. Repository & Monorepo Architecture

Planned structure (aligned strictly with the approved blueprint; no extra packages added prematurely):

```text
briefready/
├── apps/
│   ├── web/                          # React + Vite + TS + Tailwind + shadcn/ui
│   └── api/                          # Cloudflare Workers + Hono + Intelligence Engine
├── packages/
│   ├── shared-types/                 # Pure TypeScript domain types & enums
│   ├── schemas/                      # Zod schemas (API contracts, stage outputs, entities)
│   └── shared-utils/                 # Pure deterministic helpers (text norm, quote match, markdown export)
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── API_SPECIFICATION.md
│   ├── DEVELOPMENT_PLAN.md
│   └── OPEN_QUESTIONS.md
├── tests/
│   ├── fixtures/                     # Synthetic/anonymized client request test cases
│   ├── integration/                  # API + pipeline integration tests (mocked LLM)
│   └── evaluation/                   # Grounding, dynamic discovery & regression evals
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

### Structural Notes (Proposed Improvements — Require Approval Before Phase 1)

| Topic                                 | Recommendation                                                                                                                                                                                                                                             | Reasoning                                                                                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared-types` vs. `schemas` coupling | Derive TypeScript types via `z.infer<typeof Schema>` inside `packages/schemas`, and have `packages/shared-types` re-export or contain only pure non-Zod types/interfaces (or confirm whether keeping both packages separate adds unnecessary indirection). | Prevents type/schema drift between frontend and backend while honoring the planned layout. Tracked in [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md) (`OQ-07`). |
| `packages/shared-utils`               | Place pure deterministic evidence-matching and Markdown formatting helpers here so **both** `apps/api` (server verification) and `apps/web` (instant highlight offsets & zero-cost local re-verification/export) share identical logic.                    | Guarantees identical normalization and offset calculation across client and server with zero extra package overhead.                                        |
| Worker-local config                   | Include `wrangler.toml` (or `wrangler.jsonc`) and `.dev.vars.example` inside `apps/api/` in Phase 1.                                                                                                                                                       | Required for Cloudflare Workers local dev, secret bindings, and deployment.                                                                                 |

---

## 4. Shared Packages Design

| Package                 | Responsibility                                                                                                                                                                                         | Allowed Dependencies                                                        | Forbidden                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------- |
| `packages/shared-types` | Domain interfaces, enum unions (`AnalysisMode`, `RequirementStatus`, `RequirementOrigin`, `PriorityLevel`, `DependencyType`, `ContradictionType`), `LLMProvider` contract types (or UI/API pure DTOs). | None (zero runtime deps)                                                    | React, Hono, Gemini SDK, Node-only APIs               |
| `packages/schemas`      | Zod schemas for every API request/response, every pipeline stage payload, requirement/evidence/contradiction/dependency entities, and editable artifact payloads.                                      | `zod`, `@briefready/shared-types` (type-only if kept separate)              | Network calls, framework code                         |
| `packages/shared-utils` | Pure deterministic functions: text normalization & offset map, verbatim quote verifier, requirement ID generators, graph cycle checker, Markdown formatter for brief/checklist/questions/DoD.          | `@briefready/shared-types` (and optionally `@briefready/schemas` if needed) | Side effects, DOM/window globals, Node `fs`/`process` |

**Edge Compatibility Rule:** All shared packages MUST run cleanly in both **browser** (Vite) and **Cloudflare Workers** (`workerd` V8 isolate) environments—no Node-only built-ins.

---

## 5. Frontend Architecture (`apps/web`)

### Technology Choices

- **React.js + TypeScript (strict)**
- **Vite** (build & local dev proxy to local Worker)
- **Tailwind CSS** + **shadcn/ui** (accessible Radix-based primitives, restrained visual palette)

### Planned Feature-Based Module Layout (Phase 2)

```text
apps/web/src/
├── app/                 # Entrypoint, layout shell, global styles, providers
├── features/
│   ├── request-input/   # Client request editor, mode selector (Essential / Deep), validation
│   ├── analysis-view/   # Split pane: Original Request viewer + highlightable evidence spans
│   ├── requirements/    # Filterable Confirmed/Unclear/Missing cards, evidence badges, origin tags
│   ├── insights/        # Ambiguities, contradictions, dependencies, priority breakdown
│   ├── brief-editor/    # Editable Project Brief sections + copy controls
│   ├── deliverables/    # Editable checklist + add/remove/toggle + Markdown copy
│   ├── questions/       # Prioritized editable client questions + rationale + copy
│   └── dod-editor/      # Editable Definition of Done tied to requirement status
├── services/            # Typed API client wrapping /api/v1/* with AbortController & error mapping
├── state/               # Local analysis workspace state (edited vs. generated diffs, reset/restore)
└── components/          # Shared shadcn/ui primitives & domain badges (status, origin, priority)
```

### Frontend State & Editing Philosophy

- **Immutable Snapshot vs. Working Draft:** Keep the verified server `AnalysisResult` immutable as `sourceAnalysis` and maintain an editable `workingDraft` for Brief, Deliverables, Questions, and DoD. This enables:
  - Clear _"Edited"_ indicators per section.
  - Safe _"Reset to Generated"_ rollback.
  - Sending updated drafts to optional regeneration endpoints without overwriting user edits silently.
- **Persistent Original Request:** Desktop renders a side-by-side layout (collapsible/resizable source pane + tabbed analysis workspace). Clicking any verified evidence quote scrolls to and highlights the exact `[startOffset, endOffset)` range in the original request.
- **Accessibility & Visual Restraint:** Status badges combine **icon + text label + muted color** (green = Confirmed, amber = Unclear, slate/red-muted = Missing / Conflict) on white/warm off-white backgrounds with navy/charcoal/muted-blue primary accents.

---

## 6. Backend Architecture (`apps/api`)

### Runtime & Framework

- **Cloudflare Workers** + **Hono** + **TypeScript (strict)**
- Stateless request handling (no server-side database assumed in Phase 0; see `OPEN_QUESTIONS.md` `OQ-03`).

### Planned Module Layout (Phase 1+)

```text
apps/api/src/
├── index.ts                 # Hono app bootstrap, global middleware, route registration
├── env.ts                   # Typed Cloudflare Worker Env bindings (GEMINI_API_KEY, GEMINI_MODEL, ALLOWED_ORIGINS, etc.)
├── middleware/              # Request ID, structured logging (no raw request/secret logging), CORS, body limit, error handler
├── routes/                  # Thin HTTP handlers: health, analyses, brief, questions-deliverables, verify-evidence
├── orchestrator/            # Pipeline runner coordinating stages S1–S14, execution trace, cancellation, partial error policy
├── intelligence/
│   ├── s01-input-processor.ts          # Deterministic
│   ├── s02-context-understanding.ts    # AI + Zod
│   ├── s03-requirement-discovery.ts    # AI + Zod
│   ├── s04-requirement-extraction.ts   # AI + Zod
│   ├── s05-evidence-verification.ts    # Deterministic
│   ├── s06-requirement-classifier.ts   # Deterministic invariant enforcement
│   ├── s07-ambiguity-detector.ts       # AI + Deterministic lexical checks
│   ├── s08-missing-info-detector.ts    # AI + Discovery gap alignment
│   ├── s09-contradiction-detector.ts   # AI + Deterministic checks
│   ├── s10-dependency-analyzer.ts      # AI + Deterministic graph validation
│   ├── s11-priority-engine.ts          # Deterministic scoring + rationale
│   ├── s12-structured-assembler.ts     # Deterministic assembly
│   ├── s13-brief-generator.ts          # AI + Deterministic grounding check
│   └── s14-questions-deliverables.ts   # AI + Deterministic traceability check
├── llm/
│   ├── types.ts             # Provider-agnostic LLMProvider interface, request/response contracts
│   ├── gemini/              # Isolated Gemini API client, structured-JSON config, error mapper
│   ├── json-repair.ts       # Safe JSON extraction/parse helper before Zod validation
│   ├── retry.ts             # Bounded exponential backoff with jitter & Retry-After support
│   └── prompts/             # Versioned, isolated prompt builders per AI stage (delimiter-hardened)
└── utils/                   # Request hashing, response envelopes, safe timeouts
```

---

## 7. Dynamic Requirement Intelligence Pipeline

```mermaid
flowchart TD
    REQ["Raw Client Request + Analysis Mode"] --> S1

    subgraph DetA["Deterministic Preprocessing"]
        S1["S1: Input Processing\n(Normalize, segment sentences, hash, validate bounds)"]
    end

    subgraph AI_Core["AI-Assisted Dynamic Understanding"]
        S2["S2: Project Context Understanding\n(Goals, archetype cues, stakeholders, constraints)"]
        S3["S3: Dynamic Requirement Discovery\n(Project-specific RequirementArea[])"]
        S4["S4: Requirement Extraction\n(Candidate items + proposed verbatim quotes)"]
    end

    subgraph DetB["Deterministic Grounding & Gatekeeping"]
        S5["S5: Evidence Verification\n(Exact / normalized substring & offset map)"]
        S6["S6: Requirement Classification\n(Enforce CONFIRMED / UNCLEAR / MISSING invariants)"]
    end

    subgraph Deepen["Gap, Risk & Structure Analysis"]
        S7["S7: Ambiguity Detection\n(AI + vague-term lexical checks)"]
        S8["S8: Missing Info Detection\n(Dynamic area coverage gaps -> clarification ops)"]
        S9["S9: Contradiction Detection\n(Direct conflicts & constraint tensions)"]
        S10["S10: Dependency Identification\n(Directed graph + cycle/ID validation)"]
        S11["S11: Impact & Priority Analysis\n(Deterministic weighted scoring)"]
    end

    subgraph Assembly["Assembly & Grounded Generation"]
        S12["S12: Structured Analysis Assembler\n(Canonical typed domain graph)"]
        S13["S13: Project Brief Generator\n(Grounded sections + TBD segregation)"]
        S14["S14: Questions, Deliverables & DoD\n(Traceable to requirement/gap IDs)"]
    end

    S1 --> S2 --> S3 --> S4 --> S5 --> S6
    S6 --> S7
    S6 --> S8
    S6 --> S9
    S6 --> S10
    S7 --> S11
    S8 --> S11
    S9 --> S11
    S10 --> S11
    S11 --> S12
    S12 --> S13
    S12 --> S14
    S13 --> OUT["Verified AnalysisResult + Execution Trace"]
    S14 --> OUT
```

### Stage Responsibility Matrix

| Stage | Name                          | Type                         | Responsibility                                                                                                                                                                                                          | Key Output                  |
| ----- | ----------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `S1`  | Input Processing              | Deterministic                | Trim, preserve verbatim `rawRequest`, normalize line endings safely while tracking original offsets, split sentence segments, compute SHA-256 hash for dedupe/caching.                                                  | `ProcessedInput`            |
| `S2`  | Project Context Understanding | AI + Zod                     | Identify project summary, apparent objective, domain cues, user types, explicit constraints (timeline/budget/stack), and inferred context clearly labeled as inferred.                                                  | `ProjectContext`            |
| `S3`  | Dynamic Requirement Discovery | AI + Zod                     | Dynamically propose requirement areas tailored to _this_ project and `AnalysisMode` (`essential` vs. `deep`), with `relevanceReason` and `sourceCues`. Zero static category checklists.                                 | `RequirementArea[]`         |
| `S4`  | Requirement Extraction        | AI + Zod                     | Extract discrete candidate requirements per discovered area, attaching candidate status, origin, and verbatim quote candidates from `rawRequest`.                                                                       | `RawRequirementCandidate[]` |
| `S5`  | Evidence Verification         | Deterministic                | Validate every candidate quote against `rawRequest` (exact first, then safe normalized match with offset back-mapping). Strip quotes on `MISSING` items; reject fabricated/paraphrased quotes.                          | `VerifiedEvidenceReport`    |
| `S6`  | Requirement Classification    | Deterministic                | Enforce invariant rules: valid verified quote required for `CONFIRMED`/`UNCLEAR`; empty evidence enforced for `MISSING`; tag Deep AI recommendations strictly as `ai_recommendation`. Assign stable IDs (`REQ-001`, …). | `ClassifiedRequirement[]`   |
| `S7`  | Ambiguity Detection           | AI + Deterministic           | Detect vague, subjective, or unmeasurable language (`"modern design"`, `"fast"`, `"user-friendly"`, `"soon"`), explain ambiguity, verify quote, propose concrete clarifying options.                                    | `AmbiguityItem[]`           |
| `S8`  | Missing Info Detection        | AI + Deterministic           | Inspect discovered areas lacking `CONFIRMED`/`UNCLEAR` coverage and identify omitted details as clarification opportunities (never mandatory features).                                                                 | `MissingRequirementItem[]`  |
| `S9`  | Contradiction Detection       | AI + Deterministic           | Detect `DIRECT_CONFLICT` and `CONSTRAINT_TENSION` across requirements/constraints; verify both sides' quotes when present.                                                                                              | `ContradictionItem[]`       |
| `S10` | Dependency Identification     | AI + Deterministic           | Identify `BLOCKS`, `REQUIRES`, `INFORMS`, `CONFLICTS_WITH` edges between requirement IDs; deterministically remove invalid IDs, self-loops, and flag circular dependencies.                                             | `DependencyEdge[]`          |
| `S11` | Impact & Priority Analysis    | Deterministic + AI rationale | Compute explainable priority (`CRITICAL` / `HIGH` / `MEDIUM` / `LOW`) from client urgency (if verified), dependency out-degree, risk/ambiguity, and core objective relevance.                                           | `PrioritizedRequirement[]`  |
| `S12` | Structured Analysis Assembly  | Deterministic                | Merge verified entities into canonical `StructuredAnalysis` snapshot, cross-check referential integrity, and compute summary counts (confirmed/unclear/missing/rejected quotes).                                        | `StructuredAnalysis`        |
| `S13` | Project Brief Generation      | AI + Deterministic           | Draft editable Project Brief strictly from `StructuredAnalysis`. Post-check ensures no unreferenced `CONFIRMED` claims are introduced in the confirmed scope section.                                                   | `ProjectBrief`              |
| `S14` | Questions, Deliverables & DoD | AI + Deterministic           | Generate traceable Client Clarification Questions, Deliverables Checklist (confirmed vs. pending), and Definition of Done. Deterministically verify every reference ID exists in `StructuredAnalysis`.                  | `QuestionsAndDeliverables`  |

### Pipeline Call Efficiency & Cloudflare Workers Consideration

Running 10+ separate sequential HTTP calls to Gemini inside a single synchronous Worker request risks **high end-to-end latency**, **rate-limit spikes (429)**, and **Worker wall-time limits**.

To preserve **strict modular prompts/schemas without creating one monolithic prompt**, we recommend grouping AI calls into logical, bounded phases with **independent schemas and parallel execution where dependencies allow** (e.g., Phase A: `S2+S3`, Phase B: `S4`, deterministic `S5+S6`, Phase C in parallel: `S7/S8`, `S9/S10`, Phase D deterministic `S11+S12`, Phase E in parallel: `S13` and `S14`)—giving ~4–6 bounded LLM calls per full analysis instead of 11 sequential ones. Exact orchestration strategy (single request vs. streaming SSE vs. staged client-driven requests) is tracked as **`OQ-02`** in [`OPEN_QUESTIONS.md`](./OPEN_QUESTIONS.md).

---

## 8. LLM Integration Architecture

### Provider Abstraction (`apps/api/src/llm/types.ts`)

All intelligence stages depend solely on the `LLMProvider` interface—never directly on Google SDK types or Gemini REST payloads:

```ts
export interface LLMRequest<T> {
  stageId: string;
  promptVersion: string;
  systemInstruction: string;
  userContent: string;
  responseSchema: ZodType<T>;
  jsonSchema: Record<string, unknown>; // Derived or mapped for provider structured output
  temperature?: number; // Low/deterministic preferred for extraction stages
  maxOutputTokens?: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface LLMResponse<T> {
  data: T;
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  latencyMs: number;
  provider: string;
  model: string; // Returned from env/config, never hardcoded
  retried: number;
}

export interface LLMProvider {
  generateStructured<T>(request: LLMRequest<T>): Promise<LLMResponse<T>>;
}
```

### Gemini Adapter Rules

- **Sole initial provider:** `GeminiProvider` in `apps/api/src/llm/gemini/`.
- **Environment config:**
  - `GEMINI_API_KEY` (secret, required)
  - `GEMINI_MODEL` (non-secret env var — **exact model identifier MUST be verified against live Gemini API documentation for structured-JSON support before Phase 1/3 implementation**; none is hardcoded or invented here).
- **Direct REST vs. Official SDK:** Confirm Workers compatibility and bundle size before choosing `fetch` against Gemini REST API vs. `@google/genai` SDK (`OQ-05`).
- **Structured JSON Defense-in-Depth:**
  1. Request native structured JSON output (`responseMimeType: "application/json"` + response schema where supported by the verified Gemini model).
  2. Safely parse JSON (strip accidental markdown fences if present only as fallback; log parse warning).
  3. Validate strictly with the stage's Zod schema.
  4. On malformed JSON or schema mismatch: perform **at most 1 bounded repair/retry** passing the validation error summary (never an infinite loop).
- **Resilience & Rate Limits:**
  - Per-call `AbortController` timeout.
  - Safe exponential backoff with jitter on transient errors (`429`, `500`, `503`), honoring `Retry-After` headers when present.
  - Total retry budget strictly bounded per request to stay within Worker limits.
  - Never retry deterministic validation errors (e.g., `400` bad request, `401`/`403` invalid API key).
- **Deduplication & Avoiding Repeated Calls:**
  - Compute SHA-256 hash of `(normalizedRequest, mode, promptVersion, model)`.
  - Avoid redundant calls on duplicate clicks / unchanged edits (exact caching backend—none/in-memory vs. Workers KV—deferred to `OQ-04`).
  - Support regenerating `S13` (Brief) or `S14` (Questions/Deliverables) independently from `StructuredAnalysis` without re-running `S2`–`S10`.

---

## 9. Evidence Verification & Classification Engine

```mermaid
flowchart TD
    CAND["LLM Candidate Requirement\n(status, origin, quotes[])"] --> CHECK_STATUS{"status == MISSING?"}

    CHECK_STATUS -- "Yes" --> STRIP["Ensure evidence = []\nIf LLM returned quotes -> strip & log anomaly"]
    STRIP --> OUT_M["Emit MISSING\n(ai_gap_prompt or ai_recommendation)"]

    CHECK_STATUS -- "No (CONFIRMED / UNCLEAR)" --> HAS_Q{"At least 1 non-empty quote?"}
    HAS_Q -- "No" --> FAIL["Record FAILED_REJECTED\n(reason: empty_quote)"]

    HAS_Q -- "Yes" --> EXACT{"Exact substring in rawRequest?"}
    EXACT -- "Yes" --> OK_E["Record VERIFIED_EXACT\nStore rawRequest slice & offsets"]

    EXACT -- "No" --> NORM{"Normalized match in rawRequest?"}
    NORM -- "Yes" --> OK_N["Record VERIFIED_NORMALIZED\nMap offsets back to original rawRequest slice"]
    NORM -- "No" --> FAIL2["Record FAILED_REJECTED\n(reason: quote_not_found)"]

    OK_E --> EMIT["Emit CONFIRMED or UNCLEAR\nwith verified EvidenceSpan[]"]
    OK_N --> EMIT

    FAIL --> FALLBACK["Apply Policy (OQ-06):\nDowngrade to MISSING (clarification needed)\nor quarantine in audit log"]
    FAIL2 --> FALLBACK
```

### Normalization Rules (Safe Only)

Allowed normalizations for `VERIFIED_NORMALIZED` (mapped back to exact original character indices):

- Collapse consecutive whitespace / newlines to a single space.
- Normalize curly/smart quotes (`“”`, `‘’`) to straight quotes (`"`, `'`).
- Case-insensitive comparison.

**Strictly forbidden** normalizations:

- Semantic similarity / embedding match / LLM-judged "close enough" matching.
- Word substitution, stemming, or paraphrasing.
- Silently accepting hallucinated fragments.

### Classification Invariants (Enforced by Code & Tests)

1. `CONFIRMED` ⇒ `origin === 'client_explicit'` AND `evidence.length >= 1` AND every evidence entry has status `VERIFIED_EXACT` or `VERIFIED_NORMALIZED`.
2. `UNCLEAR` ⇒ `origin === 'client_unclear'` AND `evidence.length >= 1` AND every evidence entry has status `VERIFIED_EXACT` or `VERIFIED_NORMALIZED`.
3. `MISSING` ⇒ `(origin === 'ai_gap_prompt' || origin === 'ai_recommendation')` AND `evidence.length === 0`.
4. `ai_recommendation` is only emitted in `deep` mode (never presented as client-requested).

---

## 10. API Communication Pattern

- **Protocol:** HTTPS JSON REST (`/api/v1/*`).
- **Response Envelope:** Consistent `{ ok: true, data, meta }` / `{ ok: false, error }` contract (see [`API_SPECIFICATION.md`](./API_SPECIFICATION.md)).
- **Shared Validation:** Both frontend and backend import Zod schemas from `@briefready/schemas`.
- **Correlation:** Every request accepts or generates `X-Request-Id`, returned in response headers and error payloads for debugging without logging client brief text.
- **Cancellation:** Frontend passes `AbortSignal` so navigating away or cancelling aborts pending HTTP calls cleanly.

---

## 11. Error Handling Strategy

| Failure Class                            | Where Handled                    | System Behavior                                                                                                    | User-Facing Result                                                          |
| ---------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Invalid input / too short / too long     | Frontend + API Zod middleware    | Reject immediately before any LLM call (`400` / `413` / `422`).                                                    | Clear inline validation message explaining fix.                             |
| Unsupported Content-Type                 | API middleware                   | Reject with `415`.                                                                                                 | Standardized error response.                                                |
| Gemini rate limit (`429`)                | `retry.ts` + Error Mapper        | Bounded backoff with `Retry-After`; if exhausted, return `429` with `retryable: true`.                             | Clear notice asking user to retry shortly; preserves raw input.             |
| Gemini timeout / Worker abort            | `AbortController` + Error Mapper | Abort gracefully; return `504` with `retryable: true`.                                                             | Timeout message with Retry button; preserves input.                         |
| Malformed JSON / Zod mismatch            | `json-repair.ts` + stage runner  | Bounded 1× repair retry; if still invalid, return `502` (`LLM_INVALID_OUTPUT`).                                    | Safe failure message; never displays broken/unverified output.              |
| Evidence verification rejection          | `s05-evidence-verification.ts`   | Does **not** crash pipeline; strips invalid quote, records audit entry, applies fallback policy (`OQ-06`).         | Shows transparency count (e.g., _"1 unverified claim downgraded/flagged"_). |
| Partial downstream failure (`S13`/`S14`) | Orchestrator                     | Decision point tracked in `OQ-06` (fail whole call vs. return verified `S12` analysis with artifact retry button). | Clear status; zero silent fabrication.                                      |
| Unexpected internal error                | Hono `onError` handler           | Log structured error metadata + `requestId` (never secrets or full client text); return `500`.                     | Generic safe error with reference `requestId`.                              |

---

## 12. Observability, Testing & Quality Architecture

### Three-Tier Testing Strategy (`tests/`)

1. **Unit & Deterministic Stage Tests:** Test `S1`, `S5`, `S6`, `S10` graph validation, `S11` priority scoring, JSON repair, and retry logic with zero network calls.
2. **Integration Tests (`tests/integration/`):** Run the Hono Worker app and full orchestrator against a deterministic `MockLLMProvider` simulating valid outputs, hallucinated quotes, contradictions, malformed JSON, timeouts, and `429` errors.
3. **Evaluation Suite (`tests/evaluation/`):** Curated synthetic fixtures (`tests/fixtures/`) including:
   - Canonical e-commerce benchmark (from PRD §11).
   - Two distinct e-commerce requests (proving dynamic discovery divergence).
   - Vague design/marketing website request.
   - Contradictory scope/timeline request.
   - Technical/SaaS request comparing `essential` vs. `deep` modes.
   - Prompt-injection attempt embedded in a client message.

### Logging Policy (Privacy-Safe)

- **Log:** `requestId`, stage IDs, latencies, HTTP status, token counts, retry counts, verification pass/reject counts, error codes.
- **Never log:** `GEMINI_API_KEY`, full raw client requests, or generated brief content in production logs.

---

## Phase 3 Addendum — Implemented Project Understanding Engine

Implemented in Phase 3 (see [`PHASE_3_IMPLEMENTATION.md`](./PHASE_3_IMPLEMENTATION.md)):

- **API Endpoint:** `POST /api/project-understanding` (implemented using the Phase 1 `{ success, message, data }` envelope convention alongside `GET /api/health` and `GET /api`).
- **Provider Abstraction:** `LLMProvider` (`apps/api/src/providers/llm/llm-provider.interface.ts`) with isolated `GeminiProvider` (`apps/api/src/providers/llm/gemini.provider.ts`) using direct REST `fetch`, `x-goog-api-key` header, `responseMimeType: "application/json"`, `responseJsonSchema`, `AbortController` timeouts, and bounded retries for transient `429`/`5xx` errors only.
- **Modular Service:** `apps/api/src/services/project-understanding/` separates input normalization, versioned prompt building (`v1.0.0`), JSON parsing/Zod validation, and deterministic source-quote checking (`findQuoteInText` from `@briefready/shared-utils`).
- **Shared Contracts:** `packages/shared-types/src/project-understanding.ts` and `packages/schemas/src/project-understanding.ts` define `ProjectUnderstandingRequest`, `ProjectContext`, `ProjectUnderstandingResponse`, `ProjectContextItem`, `ProjectWorkflow`, `ContextualConsideration`, and `ProjectUnknown`.
- **Frontend Integration:** `AnalyzePage` submits to `POST /api/project-understanding` as the default live flow and displays `ProjectContextPanel` with `Explicit` / `Inferred` / `Unknown` provenance badges and zero fabricated requirement counts. Optional Phase 2 Demo Preview remains available behind a secondary button.
