# BriefReady — Development Plan

| Field                | Value                                                                      |
| -------------------- | -------------------------------------------------------------------------- |
| **Product Name**     | BriefReady                                                                 |
| **Document Version** | 0.1.0 (Phase 0 — Draft for Approval)                                       |
| **Status**           | Draft — Pending Owner Approval                                             |
| **Current Phase**    | **PHASE 0** (Active — Do NOT proceed to Phase 1 without explicit approval) |

> **Phase-Gate Rule:** Each phase ends with a review checkpoint and explicit owner approval before the next phase begins. Do not implement features outside the active approved phase.

---

## Hackathon Traceability Key

- **`DIFF-01`**: Evidence-backed requirement classification
- **`DIFF-02`**: Dynamic context-aware requirement discovery
- **`DIFF-03`**: Safe and editable project brief generation
- **R1 / R2 / R3**: Hackathon judging round alignment

---

## Overview of All 12 Phases (Phase 0 – Phase 11)

| Phase  | Milestone Name                                | Primary Deliverable                                                                         | Status                    |
| ------ | --------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------- |
| **0**  | Product Documentation & Architecture          | Approved `docs/` specification set                                                          | **In Progress (Current)** |
| **1**  | Project Setup & Infrastructure                | Monorepo, tooling, CI-ready checks, Worker/Web shells, Gemini config verification           | Locked (Needs Approval)   |
| **2**  | Frontend UI/UX Development                    | Clean accessible React workspace with mocked contract data                                  | Locked                    |
| **3**  | Dynamic Project Understanding Engine          | `LLMProvider`, Gemini adapter, `S1` Input Processing, `S2` Context Understanding            | Locked                    |
| **4**  | Dynamic Requirement Discovery Engine          | `S3` Dynamic Discovery & `S4` Requirement Extraction (`DIFF-02`)                            | Locked                    |
| **5**  | Evidence Verification & Classification Engine | Deterministic `S5` Evidence Verification & `S6` Classification (`DIFF-01`)                  | Locked                    |
| **6**  | Essential & Deep Analysis                     | Mode-scoped discovery, `S7` Ambiguity, `S8` Missing, `S9` Contradiction, `S10` Dependencies | Locked                    |
| **7**  | Impact & Priority Engine                      | Deterministic `S11` weighted Priority Engine & `S12` Structured Analysis Assembler          | Locked                    |
| **8**  | Project Brief Generation                      | `S13` Grounded editable Project Brief & `/brief` regeneration (`DIFF-03`)                   | Locked                    |
| **9**  | Deliverables & Client Questions               | `S14` Traceable Deliverables, Client Questions, DoD & `/questions-deliverables` (`DIFF-03`) | Locked                    |
| **10** | Integration, Testing & Debugging              | End-to-end wiring, evaluation suite, security/a11y audit, bug fixes                         | Locked                    |
| **11** | Deployment & Hackathon Submission             | Cloudflare Pages + Workers deploy, public repo polish, demo & submission pack               | Locked                    |

---

## Phase 0 — Product Documentation & Architecture _(Current)_

**Objective:** Establish shared product understanding, system architecture, API contracts, engineering standards, roadmap, and unresolved decisions before writing code.

- [x] `P0.1` Inspect workspace directory (`e:\BriefReady` verified empty).
- [x] `P0.2` Draft `docs/PRD.md` covering all required product specifications.
- [x] `P0.3` Draft `docs/ARCHITECTURE.md` with Mermaid diagrams, pipeline, LLM abstraction, and error handling.
- [x] `P0.4` Draft `docs/API_SPECIFICATION.md` with proposed endpoints, schemas, validation, and error codes.
- [x] `P0.5` Draft `docs/DEVELOPMENT_PLAN.md` covering Phases 0–11.
- [x] `P0.6` Draft `docs/OPEN_QUESTIONS.md` capturing unresolved decisions and assumptions.
- [ ] `P0.7` **Gate:** Review all docs for consistency and receive explicit owner approval of Phase 0 + key open questions to unlock Phase 1.

**Acceptance Criteria:**

- All 5 documents exist in `docs/`, agree on enums/schemas/endpoints/phases, contain zero invented Gemini model IDs, and no application code has been written.

---

## Phase 1 — Project Setup & Infrastructure

**Objective:** Initialize the strict TypeScript `pnpm` monorepo with working frontend and Worker dev shells, shared packages, linting/test tooling, and verified environment configuration.

- [ ] `P1.1` Initialize Git repository, `.gitignore` (blocking `.env`, `.dev.vars`, `dist`, `node_modules`, `.wrangler`), `package.json`, `pnpm-workspace.yaml`, base strict `tsconfig.base.json`, and root `README.md`.
- [ ] `P1.2` Scaffold `packages/shared-types`, `packages/schemas` (with Zod), and `packages/shared-utils` matching the approved resolution of `OQ-07`.
- [ ] `P1.3` Scaffold `apps/web` (React, TypeScript, Vite, Tailwind CSS, shadcn/ui base setup) with clean theme tokens (white/off-white + navy/charcoal/muted-blue).
- [ ] `P1.4` Scaffold `apps/api` (Cloudflare Workers, Hono, `wrangler.toml`/`.jsonc`, `.dev.vars.example`) implementing only `GET /api/v1/health`, CORS, `X-Request-Id`, body limits, and error middleware.
- [ ] `P1.5` **Verify available Google Gemini API model identifier** and its structured-JSON output compatibility (resolving `OQ-01` and `OQ-05`); document verified model in `.dev.vars.example` / config docs without committing any API key.
- [ ] `P1.6` Configure Vitest (or approved runner), ESLint/typecheck scripts at workspace root, and `tests/` subdirectories (`fixtures/`, `integration/`, `evaluation/`).

**Acceptance Criteria:**

- `pnpm install`, `pnpm typecheck`, `pnpm build`, and `pnpm test` succeed across the workspace.
- `apps/api` responds `200 OK` on `GET /api/v1/health` with `GEMINI_API_KEY` absent (`configured: false`) and present (`configured: true`).
- `apps/web` starts cleanly and renders a placeholder shell with zero console errors.
- No secrets committed; `git status` confirms `.dev.vars` / `.env` are ignored.

---

## Phase 2 — Frontend UI/UX Development

**Objective:** Build the complete, clean, responsive, accessible BriefReady interface against typed mock fixture data matching `@briefready/schemas` so UX can be reviewed before LLM integration.

- [ ] `P2.1` Build layout shell, header, privacy/disclosure notice (client text sent to Gemini API), and empty-state onboarding screen.
- [ ] `P2.2` Build client request input panel with character counter, inline validation feedback, **Essential / Deep** mode selector, and sample demo prompt loader (synthetic examples).
- [ ] `P2.3` Build split-pane analysis workspace keeping the **original client request persistently visible** alongside tabbed analysis views (collapsible/tabbed on mobile).
- [ ] `P2.4` Implement click-to-highlight quote jumping from any requirement/ambiguity/contradiction badge to exact `[startOffset, endOffset)` spans inside the original request viewer.
- [ ] `P2.5` Build Requirements view with filters (`ALL`, `CONFIRMED`, `UNCLEAR`, `MISSING`), origin badges (`Explicit`, `Unclear`, `Clarification Opportunity`, `AI Recommendation`), and evidence verification badges.
- [ ] `P2.6` Build Insights tabs: Project Context, Discovered Areas, Ambiguities, Contradictions/Tensions, Dependencies, and Prioritisation rationale.
- [ ] `P2.7` Build editable **Project Brief**, **Deliverables Checklist** (toggle/add/edit/delete), **Client Clarification Questions** (edit/copy individual or grouped), and **Definition of Done** editors with _"Edited"_ badges, _"Reset to Generated"_, and Markdown/plain-text copy feedback (`DIFF-03`).
- [ ] `P2.8` Build polished loading stages, recoverable error states (`RATE_LIMITED`, `LLM_TIMEOUT`, `VALIDATION_ERROR`, etc.), and accessibility pass (keyboard nav, focus states, ARIA labels, contrast).

**Acceptance Criteria:**

- Complete workflow navigable end-to-end with mock fixtures on desktop and mobile widths.
- No purple-heavy gradients or decorative AI clutter; restrained status colors paired with text + icons.
- Zero hardcoded API keys or raw HTML injection sinks.
- User edits persist in client draft state while navigating across tabs.

---

## Phase 3 — Dynamic Project Understanding Engine

**Objective:** Establish the isolated LLM abstraction, Gemini adapter with safe retry/validation, and stages `S1` (Input Processing) and `S2` (Project Context Understanding).

- [x] `P3.1` Implement `LLMProvider` interface (`apps/api/src/providers/llm/llm-provider.interface.ts`), mocked provider tests, safe JSON parsing, and bounded retry logic (`429`, `5xx`, timeouts, `Retry-After`).
- [x] `P3.2` Implement isolated `GeminiProvider` (`apps/api/src/providers/llm/gemini.provider.ts`) using verified model `gemini-3.8-flash` (configurable via `GEMINI_MODEL`) and `GEMINI_API_KEY` secret via `x-goog-api-key` header; map errors to canonical API codes.
- [x] `P3.3` Implement input normalization, delimiter-hardened versioned prompt (`v1.0.0`), shared Zod schemas, deterministic quote provenance guard (`findQuoteInText`), and `POST /api/project-understanding`.
- [x] `P3.4` Connect frontend `AnalyzePage` & `ProjectContextPanel` to the live endpoint, correct misleading Phase 2 mock acceptance criteria labels, and add unit/integration/UI tests plus optional live eval script.
- [ ] `P3.5` **Gate:** Review Phase 3 implementation (`docs/PHASE_3_IMPLEMENTATION.md`) and approve transition to Phase 4.

**Acceptance Criteria:**

- `GeminiProvider` is completely isolated inside `apps/api/src/llm/gemini/`.
- Simulated malformed JSON triggers at most 1 bounded repair retry and fails cleanly with `LLM_INVALID_OUTPUT` if still invalid.
- `429` and timeout simulations return canonical retryable errors without leaking secrets or raw client text in logs.
- `S1` and `S2` pass automated tests on synthetic fixtures including a prompt-injection test case.

---

## Phase 4 — Dynamic Requirement Discovery Engine (`DIFF-02`)

**Objective:** Implement dynamic, non-templated requirement area discovery (`S3`) and candidate requirement extraction (`S4`).

- [ ] `P4.1` Define Zod schemas for `RequirementArea[]` and `RawRequirementCandidate[]` in `packages/schemas`.
- [ ] `P4.2` Implement `S3` Dynamic Requirement Discovery prompt & runner driven strictly by `S2` project context and `rawRequest` (zero hardcoded category checklists).
- [ ] `P4.3` Implement `S4` Requirement Extraction prompt & runner capturing candidate status, origin, and verbatim quote candidates per discovered area.
- [ ] `P4.4` Write evaluation tests comparing two distinct e-commerce requests (e.g., B2B wholesale quote catalog vs. digital download store) to verify discovered areas genuinely diverge.

**Acceptance Criteria:**

- Two distinct requests in the same domain yield clearly different, context-justified `RequirementArea[]`.
- Prompt templates contain no static mandatory-feature lists per category.
- Extracted candidates validate strictly against Zod schemas.

---

## Phase 5 — Evidence Verification & Classification Engine (`DIFF-01`)

**Objective:** Build the deterministic core that guarantees BriefReady never fabricates evidence or silently promotes assumptions to confirmed requirements.

- [ ] `P5.1` Implement pure deterministic quote matcher (`VERIFIED_EXACT`, `VERIFIED_NORMALIZED`, offset back-mapping, `FAILED_REJECTED`) in `packages/shared-utils`.
- [ ] `P5.2` Implement `S5` Evidence Verification module applying quote matching to all `S4` candidates, stripping quotes from `MISSING` items, and building `VerificationAuditReport`.
- [ ] `P5.3` Implement `S6` Requirement Classification invariant gatekeeper applying approved `OQ-06` fallback policy for rejected quotes and assigning stable `REQ-XXX` IDs.
- [ ] `P5.4` Expose deterministic `POST /api/v1/analyses/verify-evidence` endpoint (zero LLM calls).
- [ ] `P5.5` Add comprehensive unit tests covering exact quotes, whitespace/smart-quote normalization, paraphrased hallucinations (must fail!), empty quotes, and quotes attached to `MISSING` items (must strip).

**Acceptance Criteria:**

- Canonical e-commerce prompt passes with `product listings` (`CONFIRMED`), `within two weeks` (`CONFIRMED`), `modern design` (`UNCLEAR`), and `payment gateway` (`MISSING`, `evidence: []`).
- 100% of simulated hallucinated quotes are caught and rejected/downgraded deterministically.
- No LLM confidence score is treated as proof of correctness.

---

## Phase 6 — Essential & Deep Analysis

**Objective:** Complete mode-aware dynamic analysis and implement `S7` Ambiguity Detection, `S8` Missing Info Detection, `S9` Contradiction Detection, and `S10` Dependency Identification.

- [ ] `P6.1` Verify `essential` vs. `deep` scoping rules in `S3`/`S4`, ensuring Deep Analysis items are dynamically relevant and AI-proposed technical items carry `origin: 'ai_recommendation'` and `isTechnicalRecommendation: true`.
- [ ] `P6.2` Implement `S7` Ambiguity Detection (AI + deterministic vague-term lexical check + quote verification).
- [ ] `P6.3` Implement `S8` Missing Information Detection aligning uncovered discovered areas into clarification opportunities (`MISSING`, zero quotes).
- [ ] `P6.4` Implement `S9` Contradiction Detection (`DIRECT_CONFLICT` and `CONSTRAINT_TENSION`) with verified quotes on both sides.
- [ ] `P6.5` Implement `S10` Dependency Identification with deterministic ID integrity validation, self-loop removal, and cycle detection.
- [ ] `P6.6` Write mode comparison tests (`essential` vs. `deep`) and contradiction/dependency graph tests.

**Acceptance Criteria:**

- `Deep` mode adds relevant technical/operational considerations clearly separated from client-confirmed items, without forcing irrelevant items (e.g., no forced Kubernetes/PCI on a static brochure).
- All contradiction quotes pass `S5` deterministic verification.
- Zero dangling or self-looping requirement IDs exist in `dependencies[]`.

---

## Phase 7 — Impact & Priority Engine

**Objective:** Build deterministic, explainable prioritisation (`S11`) and canonical analysis assembly (`S12`).

- [ ] `P7.1` Implement `S11` deterministic weighted priority scoring (core objective impact, dependency centrality, risk/ambiguity, verified client urgency boost) producing `CRITICAL`/`HIGH`/`MEDIUM`/`LOW` + numeric score + factor breakdown + rationale.
- [ ] `P7.2` Implement `S12` Structured Analysis Assembler merging all verified stage outputs, validating cross-entity referential integrity, and computing `summaryMetrics`.
- [ ] `P7.3` Add unit tests verifying deterministic reproducibility, urgency-only-when-evidenced rule, and dependency centrality boost.

**Acceptance Criteria:**

- Identical upstream inputs yield byte-identical priority scores and levels.
- `summaryMetrics` counts always match actual array lengths.

---

## Phase 8 — Project Brief Generation (`DIFF-03`)

**Objective:** Implement grounded, editable Project Brief generation (`S13`) and selective brief regeneration endpoint.

- [ ] `P8.1` Implement `S13` Brief Generator prompt & Zod schema accepting `StructuredAnalysis` (never re-reading unverified guesses as confirmed).
- [ ] `P8.2` Add deterministic grounding post-check confirming `CONFIRMED` scope references map to real `CONFIRMED` requirement IDs and flagging any `UNCLEAR`/`MISSING` item accidentally stated as finalized.
- [ ] `P8.3` Implement `POST /api/v1/analyses/brief` endpoint for regenerating just the brief from edited/curated analysis state.
- [ ] `P8.4` Wire frontend Markdown export formatting via `packages/shared-utils`.

**Acceptance Criteria:**

- Generated briefs clearly separate Confirmed Scope, Items Requiring Clarification (TBD), Assumptions to Confirm, Risks/Contradictions, and Out of Scope.
- Regenerating brief does **not** re-run `S2`–`S10`.

---

## Phase 9 — Deliverables & Client Questions (`DIFF-03`)

**Objective:** Implement traceable Deliverables Checklist, Client Clarification Questions, and Definition of Done generation (`S14`).

- [ ] `P9.1` Implement `S14` generator prompt & Zod schema deriving deliverables (`confirmed` vs. `pending_clarification`), prioritized client-ready questions, and Definition of Done criteria strictly from `StructuredAnalysis`.
- [ ] `P9.2` Add deterministic traceability checker confirming every `linkedRequirementIds` / `linkedItemIds` reference exists.
- [ ] `P9.3` Implement `POST /api/v1/analyses/questions-deliverables` endpoint.
- [ ] `P9.4` Wire full `POST /api/v1/analyses` orchestrator returning complete `AnalyzeResponseSchema` payload (using approved `OQ-02` execution/batching strategy).

**Acceptance Criteria:**

- Every client question links to at least one real `UNCLEAR`, `MISSING`, ambiguity, or contradiction record and uses polite client-ready language.
- Deliverables and Definition of Done never silently mark unconfirmed features as confirmed.

---

## Phase 10 — Integration, Testing & Debugging

**Objective:** Connect frontend to live Worker API, execute comprehensive evaluation/reliability/security/a11y verification, and stabilize all rough edges.

- [ ] `P10.1` Replace frontend mock adapter with live `apps/api` client; verify loading states, cancellation (`AbortController`), error recovery, and retry flows end-to-end.
- [ ] `P10.2` Run full automated test suite: unit, Worker integration (`MockLLMProvider`), and evaluation suite across all `tests/fixtures/` (canonical e-commerce, divergent domain pair, vague request, contradictory request, Essential vs. Deep, prompt injection).
- [ ] `P10.3` Perform manual live-Gemini smoke testing & latency/token profiling; tune prompt token budgets, retry backoff, and priority weights if needed.
- [ ] `P10.4` Security & privacy review: bundle scan confirming zero secret leaks, CORS restriction check, prompt injection check, XSS audit, log redaction check.
- [ ] `P10.5` Accessibility & responsive QA (keyboard-only walkthrough, screen-reader labels, contrast, mobile/tablet/desktop viewports).
- [ ] `P10.6` Conduct lightweight **user testing** (R2 requirement) with target users (freelancers/devs/designers), capture feedback, and address high-impact fixes.

**Acceptance Criteria:**

- End-to-end flow works reliably on live Gemini API and passes all automated deterministic + integration tests.
- Evidence of user testing, reliability checks, security/privacy review, and a11y pass documented for R2/R3.

---

## Phase 11 — Deployment & Hackathon Submission

**Objective:** Deploy BriefReady publicly on Cloudflare infrastructure and prepare complete Round 2/3 judging artifacts.

- [ ] `P11.1` Deploy `apps/api` to Cloudflare Workers with production `GEMINI_API_KEY` secret, verified `GEMINI_MODEL`, and locked `ALLOWED_ORIGINS` CORS.
- [ ] `P11.2` Deploy `apps/web` to Cloudflare Pages pointing to production Worker URL.
- [ ] `P11.3` Verify live production deployment across desktop and mobile (health check, Essential, Deep, edit/copy, error handling).
- [ ] `P11.4` Finalize public GitHub `README.md` with architecture diagram, setup guide, env docs, testing evidence, privacy/security explanation, accessibility notes, **known limitations**, and **future roadmap** (R2/R3).
- [ ] `P11.5` Document individual team contributions and compile Round 1–3 demo script/presentation showing `DIFF-01`, `DIFF-02`, and `DIFF-03` live.

**Acceptance Criteria:**

- Public frontend and API URLs live and verified.
- Public GitHub repository clean (zero secrets, passing CI/checks, complete docs).
- Every Round 1, 2, and 3 judging requirement has verifiable evidence.
