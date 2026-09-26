# SAXI-OS Implementation Status

Last updated: 2026-09-26. Statuses are honest, not aspirational: `COMPLETE`, `PARTIAL`,
`CONFIGURATION_REQUIRED`, `NOT_IMPLEMENTED`, `BLOCKED`. This document reflects what was
verified by actually running the code (build, tests, or direct inspection), not what a
service claims about itself.

## Repository-level

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| CI (GitHub Actions) | COMPLETE | Single `ci-cd.yml` workflow: install → build shared packages → test → build apps → `npm audit \|\| true` | Fixed the actual build break (orphaned `DrizzleTasksRepository`, see below) — CI had been red on every run for 3 days. Verified `success` on GitHub after the fix, twice. | No lint/typecheck step exists. `npm audit` is gated with `\|\| true` (18 known vulnerabilities: 1 low, 9 moderate, 7 high, 1 critical — never fail the build). CI uses Node 22; `.nvmrc`/Dockerfiles use Node 24. No e2e/Playwright step. No Postgres service container, so nothing exercises the real SQL paths in CI. |
| Local environment | COMPLETE | `npm install`, all 4 workspace builds, full test suite | Verified `npm install`, `npm run build --workspaces`, `npm test --workspaces` all pass clean locally | Docker Desktop is not running in this environment; the full stack (Postgres/Redis/n8n/Ollama) has not been started or exercised end-to-end here. |
| Docs (this file, PRODUCTION_SETUP.md, RUNBOOK.md) | PARTIAL | README.md, SECURITY.md, docs/architecture (thin index → real spec lives in docs/superpowers/specs/), docs/superpowers (Phase 0 scaffold plan) | This file created | `docs/PRODUCTION_SETUP.md` and `docs/RUNBOOK.md` do not exist yet. Agent-count discrepancy across docs never reconciled: README prose says "15", README table has 19 rows, `packages/agent-contracts/src/registry.ts` (the stated source of truth) has 27. |

## Core task/agent runtime

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| Task claiming (`agents.controller.ts`) | COMPLETE | `POST agents/:agentKey/tasks/claim` correctly resolves the class-level `:agentKey` param | Verified this is wired correctly — an earlier inspection assumption that it had a param mismatch was checked against the actual code and is not the case. | None found. |
| Task lease/locking (`postgres-tasks.repository.ts`) | COMPLETE | Real `FOR UPDATE SKIP LOCKED` claim query | Fixed: `claimNext`'s `UPDATE` never set `locked_by`/`locked_until`, so `releaseExpiredLeases()` was dead code and a crashed worker left a task `running` forever. Now sets a real lease (`TASK_LEASE_MS`, default 60s) and increments `attempt_count`/`last_attempt_at` on every claim. Schema columns (`agents.tasks.locked_by/locked_until/attempt_count/last_attempt_at`) already existed in `infra/postgres/init.sql` — no migration needed. | Not verified against a live Postgres in this pass (Docker unavailable here) — the fix compiles and the unrelated in-memory-backed test suite still passes, but the actual `FOR UPDATE SKIP LOCKED` + lease SQL has no automated test coverage anywhere in the repo. No bounded-retry/incident escalation when `attempt_count` exceeds a threshold (see Incident Management below). |
| `DrizzleTasksRepository` (dead code) | COMPLETE | — | Deleted. Orphaned Phase-0 scaffold file, not wired into `agents.module.ts`, not DI-resolvable, never updated when `TasksRepository` grew `claimNext`/`releaseExpiredLeases` — this was the actual CI build failure (`TS2420`). | None — it's gone. |
| Task-worker executor registry | PARTIAL | `TaskWorkerService` has a real claim/execute loop, gated by `TASK_WORKER_ENABLED` | Not touched this pass | Only one executor is registered (`health_check`). All domain task types (`create_invoice`, `create_quotation`, etc.) are correctly failed as "no executor registered" rather than faked, but that also means the worker currently does no real domain work — services that create these tasks set their own status directly, bypassing the worker entirely. |
| `WhatsappService` (Baileys) | PARTIAL (was BLOCKED) | Real Baileys dynamic-import + Twilio HTTP fallback logic exists | **Fixed the DI-wiring bug**: `WhatsappService` had no provider in any imported module, so `DirectorService`'s `@Optional()` injection always silently resolved to `undefined`. Added `NotificationsModule` (`forwardRef` with `DirectorModule`, since the two services depend on each other) so the provider actually exists. Added regression tests proving it now resolves through the real module graph and is actually called by `sendWhatsappAlert`. | Baileys itself still needs a real WhatsApp QR-code pairing session to actually send messages (unrelated external setup, not a code gap) — this fix only ensures the code path is reachable at all. |

## AI Gateway

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| Text generation (`generate()`) | COMPLETE | Real HTTP calls to Ollama `/api/generate` and OpenRouter chat completions; throws on non-2xx/empty response; no fake-success path | Added a bounded request timeout (`AI_GATEWAY_TIMEOUT_MS`, default 15s) so an unreachable host fails fast instead of hanging | Still not consumed anywhere in `apps/api` — Marketing/DevCoordinator produce template text, not LLM output. Wiring real generation into those services is unstarted. |
| Embeddings (`embed()`) | COMPLETE (new) | — | Added from scratch: real call to Ollama's `/api/embeddings` (`mxbai-embed-large`), matching the `vector(1024)` column already defined in `knowledge.embeddings`. Unit-tested (success + failure paths) with mocked `fetch`, same pattern as existing `generate()` tests. | Not exercised against a live Ollama instance in this pass (none running locally). `apps/api` did not previously depend on `@saxi-os/ai-gateway` at all — this is the first real integration point; added the workspace dependency. |
| Knowledge Base RAG (`knowledge-base.service.ts`) | PARTIAL (was FAKE) | `storeArticle`/`searchKbRAG` | **Fixed a real fake-success violation**: previously generated a `Math.random()` 1024-dim vector and called it an embedding, and returned a hardcoded `similarityScore: 0.92` for every search result regardless of content. Rewritten to call the real `embed()` above, persist to `knowledge.kb_articles`/`knowledge.embeddings` (pgvector) when `DATABASE_URL` is set, compute genuine cosine similarity (in Postgres via `<=>` or in JS for the in-memory fallback), and fall back to an honestly-labeled keyword search (`method: 'keyword_fallback'`, no fabricated score) when embedding generation isn't available. | Not verified against a live Postgres/Ollama. No dedicated automated test for the Postgres-backed path (only the in-memory path is exercised by existing tests, which don't set `DATABASE_URL`). |

## Development pipeline

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| Code review (`code-review.service.ts`) | PARTIAL (was FAKE) | `reviewPullRequest`, 6-check contract | **Fixed a real fake-success violation**: previously always returned all 6 checks as `pass` without reading `modifiedFiles` at all. Rewritten to read each file's real content from disk and run concrete checks: hardcoded-secret patterns, synchronous-blocking-call patterns, branching-density complexity, comment presence, backend file-naming convention, and a frontend-must-not-touch-the-DB architecture rule. Reports `not_verified` (not a fake pass) when a file can't be read. Added a dedicated spec file (`code-review.service.spec.ts`) with fixtures that exercise a real fail on each of the security/complexity/architecture checks, plus the `not_verified` path. | This is real static analysis, but it is intentionally shallow (regex/heuristic-based, not an AST or a real linter/security scanner) — it should be described to users as advisory, not a replacement for real tests, per the project's own stated policy. Doesn't inspect actual PR diffs (no GitHub integration wired to this service) — only whatever file paths the caller passes. |
| QA (`qa.service.ts`, `testing.service.ts`) | COMPLETE (honest) | — | Not touched — already correctly reports `not_verified` / "no real test executor configured" rather than fabricating results. Confirmed via inspection, not changed. | No real test executor is implemented yet (would need to actually shell out to jest/playwright against a target project and capture real results). |
| Developer Coordinator / Marketing / Content | PARTIAL | Template-based brief/copy generation | Not touched | Legitimate scaffolding (not fake-success — they don't claim to call an LLM), but produce static template text rather than real AI-generated content. Wiring the AI gateway's `generate()` into these is unstarted. |

## Finance

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| PayFast URL generation | COMPLETE | Real MD5-signed redirect URL per PayFast spec; hard-fails without configured merchant ID/callback URLs | Not touched | CONFIGURATION_REQUIRED: needs a real PayFast merchant account (sandbox or production) to test end-to-end. |
| Payment verification | NOT_IMPLEMENTED | `recordPayment` explicitly returns "confirmation requires gateway/bank verification" — no fake "paid" status | Not touched | No PayFast ITN/webhook handler exists anywhere in the codebase to actually receive and verify a payment server-side. This is the single biggest gap in the finance flow per the project's own "reality-first" rule. |
| Quotes/invoices/receipts persistence | NOT_IMPLEMENTED | `commerce.quotes/invoices/payments/receipts` tables exist in `infra/postgres/init.sql`; `FinanceService` never inserts into them | Not touched | `FinanceService` only creates a `Task` and routes through approval — no code path anywhere writes a real row into these tables. This is a real functionality gap (not a fake-success pattern — nothing claims it succeeded), but it means finance has no actual persisted business records yet. |
| Financial forecasting/analytics | COMPLETE (honest) | `generateForecast`, `AnalyticsService`, `DataAnalystService` | Not touched | Correctly return `not_available` rather than inventing revenue/MRR/LTV numbers. Confirmed via inspection. |

## Integrations

| Adapter | Status | Notes |
|---|---|---|
| GitHub (push/deploy trigger) | COMPLETE (code) / CONFIGURATION_REQUIRED (credentials) | Real `fetch` calls to `api.github.com`; hard-fails without `GITHUB_TOKEN`. Not touched this pass. |
| Vercel deploy | COMPLETE (code) / CONFIGURATION_REQUIRED (credentials) | Real `fetch` to `api.vercel.com`; hard-fails without `VERCEL_TOKEN`; routes production deploys through Director approval first. Not touched this pass. |
| Docker build executor | NOT_IMPLEMENTED (honest stub) | `buildDockerImage` immediately fails the task with "Docker execution worker is not configured; no fake success is reported." Correct honesty pattern, just not built yet. |
| Google Drive / Gmail | NOT_IMPLEMENTED (partial OAuth) | `DocumentManager` does a real Google OAuth token refresh call and reports `liveDriveSync: Boolean(accessToken)`, but no actual upload/search/folder-creation calls were found. CONFIGURATION_REQUIRED once built (needs a Google Cloud OAuth app). |
| WhatsApp (Twilio/Baileys) | PARTIAL | Both adapters have real HTTP/library calls; `WhatsappService` is now correctly wired into the DI graph (see Core runtime table above) — CONFIGURATION_REQUIRED for Baileys to actually connect (needs a real QR-code pairing session) or Twilio (needs `TWILIO_*` credentials). |
| n8n workflows | PARTIAL (was BLOCKED) | 3 real workflow JSONs exist (lead intake, approval notification, social publish) | **Fixed both bugs this pass**: corrected all three to call `http://api:3001/...` (was `:4000`, would never have reached the API); added `authentication: headerAuth` to each webhook node, referencing a "SAXI Webhook Shared Secret" credential. Corrected `n8n/README.md`, which still described an unbuilt folder structure and claimed no workflows existed. | CONFIGURATION_REQUIRED: the Header Auth credential must be created inside a running n8n instance (n8n credentials are never committed to source) before these webhooks are actually protected — see `n8n/README.md` for the exact steps. Not runtime-verified against a live n8n instance (Docker unavailable in this environment). |
| PayFast ITN webhook | NOT_IMPLEMENTED | See Finance table above. |

## Frontend

| Area | Status | Notes |
|---|---|---|
| Login, homepage lead form, customer portal | COMPLETE | All three fetch real API endpoints (`/auth/login`, `/sales/leads`, `/portal/:id`), no bypass/demo-token fallback in the actual auth/portal logic. |
| Admin dashboard | PARTIAL (contains hardcoded fallback data) | Real fetches for approvals/agents/forecast, but falls back to hardcoded numbers (`projectedRevenue: 150000`, `netProfit: 115000`, agent count `27`) when the live fetch returns empty/falsy — these fallbacks display as if real. Not fixed this pass — flagged. |
| Command Center / natural-language interface | NOT_IMPLEMENTED | The admin page is labeled "Operations Director Command Center" but there is no chat/NL input anywhere in the frontend — it's a label only. |
| Leftover demo content | NOT_IMPLEMENTED (cleanup needed) | Homepage hardcodes a fake demo portal link (`proj-1001` / `token-saxi-secret-1001`); a stray `.claude/worktrees/phase-0-scaffold/apps/web/.env.local` with a placeholder `NEXTAUTH_SECRET` exists but is unreferenced by any current code (residue from abandoned scaffolding, not an active exposure). Not cleaned up this pass. |

## Infrastructure

| Area | Status | Notes |
|---|---|---|
| `docker-compose.yml` | PARTIAL | 11 services wired with env interpolation (no baked-in secrets), but zero `healthcheck:` blocks anywhere and `depends_on` doesn't gate on readiness — `api`/`n8n`/`web` can start before Postgres is actually accepting connections. Dev-only (no TLS entrypoint). Not touched this pass. |
| `infra/postgres/init.sql` | COMPLETE (schema) | Real DDL across 6 schemas; `core.audit_log` is genuinely append-only (DB trigger blocks UPDATE/DELETE unconditionally). Two overlapping agent-registry seed blocks with an acknowledged-intentional overwrite — a minor smell, not a bug. |
| Database migrations | NOT_IMPLEMENTED | The project relies entirely on `init.sql`; there is no migration/versioning tool. Any future schema change has no safe upgrade path for an existing database. |
| Prometheus/Grafana | PARTIAL | Only scrapes `api:3001` and `n8n:5678`; no exporters for Postgres/Redis/Ollama/Traefik, no alerting rules. |

## Fake-success audit (project's core stated policy)

Two genuine violations were found and fixed this pass (see above): `KnowledgeBaseService`'s
fabricated embeddings/similarity score, and `CodeReviewService`'s unconditional all-pass
result. No other fake-success patterns were found during this inspection pass — QA,
Finance, DevOps, and the AI gateway itself all correctly report honest failure/unavailable
states rather than fabricating success. This is not an exhaustive audit of every module;
Marketing, Sales, Documents, and Portal were inspected only at a structural level (real
persistence for real actions, honest fallback where integrations are absent) and were not
each individually re-verified line-by-line against the "no fake success" rule.

## Actually implemented and verified (this pass)

- CI build failure root-caused and fixed (orphaned `DrizzleTasksRepository`); confirmed
  `success` on GitHub Actions after push.
- Task lease bug fixed in `PostgresTasksRepository.claimNext` (compiles, existing tests
  pass; **not** verified against a live Postgres).
- Real `embed()` added to the AI gateway (Ollama `/api/embeddings`), unit-tested.
- `KnowledgeBaseService` rewritten to use real embeddings + genuine similarity, honest
  keyword fallback. Full test suite (including `e2e-full-system.spec.ts`) still passes.
- `CodeReviewService` rewritten to perform real file-content checks; 5 new dedicated tests
  added and passing, including two that prove it now actually catches a planted problem.
- All 4 workspace builds (`web`, `api`, `agent-contracts`, `ai-gateway`) and the full test
  suite (99 tests across 20 suites) pass locally as of this commit.

## Implemented but external configuration required

- PayFast, GitHub, Vercel, Google Drive/Gmail, Twilio (WhatsApp), SMTP, OpenRouter — code
  exists (or partially exists, see Integrations table) for each, gated behind real
  credentials that are not present in this local environment.

## Not implemented

- PayFast ITN/webhook verification, real quote/invoice/receipt persistence, incident
  management, database migrations tooling, the natural-language Command Center, real
  GitHub-diff-based code review, Docker healthchecks, CI lint/typecheck/security-gate
  enforcement.

## Blocked in this environment

- Docker Desktop is not running here, so nothing involving a live Postgres, Redis, n8n, or
  Ollama instance was runtime-verified this pass — only compiled/tested against the
  in-memory/mocked code paths, same as CI.
