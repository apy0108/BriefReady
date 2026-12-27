# BriefReady — Phase 3 Implementation Documentation

## Dynamic Project Understanding Engine (Gemini API Integration)

| Field              | Value                                                |
| ------------------ | ---------------------------------------------------- |
| **Phase**          | Phase 3 — Dynamic Project Understanding Engine       |
| **Status**         | Implemented (Pending Owner Review)                   |
| **AI Provider**    | Google Gemini API (Official REST `generateContent`)  |
| **Default Model**  | `gemini-3.8-flash` (configurable via `GEMINI_MODEL`) |
| **Prompt Version** | `1.0.0`                                              |

---

## 1. Architecture & Pipeline

```text
Client Request (POST /api/project-understanding)
      │
      ▼
Request Guards (Body size <= 100 KB, Content-Type: application/json, JSON parse)
      │
      ▼
Zod Input Validation (projectUnderstandingRequestSchema — trims & bounds 10–15,000 chars)
      │
      ▼
Input Normalization (line-ending normalization, mode selection)
      │
      ▼
Prompt Builder (version 1.0.0, delimiter-hardened <client_request>)
      │
      ▼
LLMProvider Interface ──► GeminiProvider (isolated REST fetch, x-goog-api-key header)
      │
      ▼
Safe JSON Parsing (strips accidental markdown fences only if present)
      │
      ▼
Zod Output Validation (projectContextSchema)
      │
      ▼
Deterministic Context Normalizer & Source-Quote Guard (findQuoteInText)
      │
      ▼
ProjectUnderstandingResponse ({ success: true, message, data: { projectContext, meta } })
```

### Key Backend Files

- `apps/api/src/providers/llm/llm-provider.interface.ts` — Provider-agnostic `LLMProvider` contract & `LLMProviderError`.
- `apps/api/src/providers/llm/gemini.provider.ts` — Isolated Google Gemini REST API client with `AbortController` timeouts and bounded retry policy.
- `apps/api/src/services/project-understanding/project-understanding.types.ts` — Shared type re-exports & normalized input type.
- `apps/api/src/services/project-understanding/project-understanding.prompt.ts` — Versioned prompt builder + standard JSON Schema (`PROJECT_CONTEXT_JSON_SCHEMA`).
- `apps/api/src/services/project-understanding/project-context.normalizer.ts` — Deterministic normalization and quote provenance guard.
- `apps/api/src/services/project-understanding/project-understanding.service.ts` — Pipeline orchestrator.
- `apps/api/src/validators/project-understanding.schema.ts` — Re-exports `@briefready/schemas` validators (zero duplication).
- `apps/api/src/routes/project-understanding.ts` — Thin Hono route handler for `POST /api/project-understanding`.

---

## 2. Gemini Model Selection & Reasoning

- **Selected Model:** `gemini-3.8-flash` (verified against official Google AI docs at `ai.google.dev/gemini-api/docs/models`; `gemini-2.5-flash` is deprecated/retired).
- **Why `gemini-3.8-flash`:**
  - Current primary fast, cost-efficient Flash model with native **Structured Outputs** (`responseMimeType: "application/json"` + `responseJsonSchema`).
  - Large 1M-token context window and 65,536-token output ceiling (BriefReady caps output to `1800` tokens for Essential and `2560` tokens for Deep mode to control latency & cost).
  - Configurable via `GEMINI_MODEL` environment variable so newer models can be adopted with zero code changes.
- **Integration Method:** Direct `fetch` against `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` instead of a heavy SDK, minimizing Cloudflare Workers bundle size and avoiding Node polyfill overhead.

---

## 3. Prompt Design & Provenance Rules

The prompt explicitly enforces BriefReady's epistemic philosophy:

- **No fixed templates:** Arbitrary, hybrid, or unfamiliar domains are analyzed dynamically.
- **Three provenance labels:** `explicit` (requires verbatim source quote), `inferred` (derived from context; `evidence` null unless quoting a trigger phrase verbatim), and `unknown`.
- **Prompt injection resistance:** Client text is isolated inside `<client_request>...</client_request>` and declared untrusted data.
- **Strict Phase 3 boundary:** Explicitly forbids generating project briefs, deliverables checklists, clarification questions, requirement classifications (`CONFIRMED`/`UNCLEAR`/`MISSING`), or mandatory feature lists.

---

## 4. API Contract

**Endpoint:** `POST /api/project-understanding`

- **Request body:** `{ "projectRequest": string (10–15,000 trimmed chars), "analysisMode": "essential" | "deep" }`
- **Success response (`200 OK`):** `{ "success": true, "message": "Project context successfully generated", "data": { "projectContext": ProjectContext, "meta": ProjectUnderstandingMeta } }`
- **Errors:** Standardized `APIErrorResponse` envelope with codes `INVALID_JSON` (`400`), `VALIDATION_ERROR` (`400`), `PAYLOAD_TOO_LARGE` (`413`), `UNSUPPORTED_MEDIA_TYPE` (`415`), `LLM_RATE_LIMITED` (`429`), `LLM_NOT_CONFIGURED` (`503`), `LLM_UNAVAILABLE` (`503`), `LLM_TIMEOUT` (`504`), `LLM_AUTH_ERROR` (`502`), `LLM_EMPTY_RESPONSE` (`502`), `LLM_INVALID_JSON` (`502`), `LLM_SCHEMA_VALIDATION_ERROR` (`502`), `INTERNAL_ERROR` (`500`).

---

## 5. Validation & Grounding Strategy

1. **Shared Zod Contracts:** `packages/schemas/src/project-understanding.ts` is shared across both `apps/api` and `apps/web`—zero duplicated interfaces.
2. **Defense-in-Depth Structured Output:** Gemini receives `responseJsonSchema`, AND the backend still parses JSON safely and validates strictly against `projectContextSchema`.
3. **Deterministic Quote Guard:** `project-context.normalizer.ts` checks every `evidence` string on `explicit` fields using `findQuoteInText` (`packages/shared-utils`). Any missing or non-verbatim quote is **deterministically downgraded to `inferred` with `evidence: null`** and counted in `meta.unverifiedEvidenceDowngrades`.

---

## 6. Security Considerations

- **Server-side secret only:** `GEMINI_API_KEY` is read exclusively in Cloudflare Workers bindings (`apps/api/.dev.vars` locally, Worker secrets in production). Never exposed to Vite or frontend code.
- **Header auth (never URL query):** Passed via `x-goog-api-key` HTTP header so keys cannot leak in URL logs.
- **Zero raw request logging:** Middleware logs only `requestId`, `method`, `path`, `status`, and `durationMs`.
- **No error leakage:** Upstream Google error bodies, API keys, and stack traces are never returned to clients.
- **Duplicate-click protection:** Frontend locks submission via `inFlightRef` + disabled button during active requests.

---

## 7. Testing Approach

- **Automated tests (mocked provider — zero live API calls):**
  - `apps/api/test/gemini-provider.test.ts` — header auth, missing key, non-retried `401`, retried `429`, `AbortError` timeout, `503` unavailable, empty candidate text.
  - `apps/api/test/project-understanding.test.ts` — input validation, malformed JSON / wrong content-type, 6 diverse project archetypes (portfolio, agricultural AI, logistics, e-commerce, unfamiliar domain, extremely vague request), invalid LLM JSON/schema/enum/empty cases, and deterministic quote downgrade guard.
  - `apps/web/src/App.test.tsx` — live context rendering (no fabricated requirement counts), loading state, API error state, validation, plus Phase 2 demo preview & corrected DoD labels.
- **Optional manual live evaluation:** `tests/evaluation/project-understanding.eval.ts` (never executed automatically in CI or `pnpm test`).

---

## 8. Known Limitations

1. **Context only (Phase 3 scope):** Requirement discovery, requirement classification, contradiction/dependency/priority analysis, live brief, deliverables, questions, and DoD generation belong to Phases 4–9.
2. **Local live testing requires your own key:** Without `GEMINI_API_KEY` in `apps/api/.dev.vars`, `POST /api/project-understanding` cleanly returns `503 LLM_NOT_CONFIGURED`.
3. **Exact cost/latency numbers:** Actual token spend depends on input length and Gemini pricing tier; output tokens are capped at `1800` (Essential) / `2560` (Deep) with max `1` retry on transient `429`/`5xx` errors.
4. **No persistence or auth:** Project requests are processed statelessly and not stored in any database.
