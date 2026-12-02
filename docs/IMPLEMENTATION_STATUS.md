# SAXI-OS Implementation Status

Last updated: 2026-11-24 (second pass). Statuses are honest, not aspirational: `COMPLETE`, `PARTIAL`,
`CONFIGURATION_REQUIRED`, `NOT_IMPLEMENTED`, `BLOCKED`. This document reflects what was
verified by actually running the code (build, tests, or direct inspection), not what a
service claims about itself.

## Repository-level

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| CI (GitHub Actions) | COMPLETE | Single `ci-cd.yml` workflow: install → build shared packages → test → build apps → `npm audit \|\| true` | Fixed the actual build break (orphaned `DrizzleTasksRepository`, see below) — CI had been red on every run for 3 days. Verified `success` on GitHub after the fix, twice. 2026-11-21: added `tsc --noEmit` for api+web, and a `postgres-integration` job (pgvector service, apply real `init.sql` with `ON_ERROR_STOP`, run `*.pg.spec.ts`: finance transactions + task-lease `FOR UPDATE SKIP LOCKED`, which had zero real-SQL coverage before). | No lint step. 2026-11-24: dependency audit fixed: 0 critical/high (was 3 critical, 10 high) via safe fixes, `drizzle-orm` 0.45.4 (SQL-identifier injection fix) and patched `overrides` for body-parser, multer (unused by the API), qs and postcss. CI now **fails** on high/critical in production dependencies. 4 moderate remain in NestJS 10 itself (fix needs the NestJS 12 major upgrade). CI uses Node 22; `.nvmrc`/Dockerfiles use Node 24. No e2e/Playwright step. Real-SQL coverage is limited to finance + task leases. |
| Local environment | COMPLETE | `npm install`, all 4 workspace builds, full test suite | Verified `npm install`, `npm run build --workspaces`, `npm test --workspaces` all pass clean locally | Docker Desktop is not running in this environment; the full stack (Postgres/Redis/n8n/Ollama) has not been started or exercised end-to-end here. |
| Docs (this file, PRODUCTION_SETUP.md, RUNBOOK.md) | COMPLETE | All three exist. 2026-11-24: `docs/PRODUCTION_SETUP.md` (configure, start, pre-launch checks for the selling path) and `docs/RUNBOOK.md` (health, backups and restore test, deploys, common email/PayFast problems, secrets, incidents) written. | — | Agent-count discrepancy across README/registry still not reconciled. |

## Core task/agent runtime

| Area | Status | What exists | What was completed this pass | What remains |
|---|---|---|---|---|
| Task claiming (`agents.controller.ts`) | COMPLETE | `POST agents/:agentKey/tasks/claim` correctly resolves the class-level `:agentKey` param | Verified this is wired correctly — an earlier inspection assumption that it had a param mismatch was checked against the actual code and is not the case. | None found. |
| Task lease/locking (`postgres-tasks.repository.ts`) | COMPLETE | Real `FOR UPDATE SKIP LOCKED` claim query | Fixed: `claimNext`'s `UPDATE` never set `locked_by`/`locked_until`, so `releaseExpiredLeases()` was dead code and a crashed worker left a task `running` forever. Now sets a real lease (`TASK_LEASE_MS`, default 60s) and increments `attempt_count`/`last_attempt_at` on every claim. Schema columns (`agents.tasks.locked_by/locked_until/attempt_count/last_attempt_at`) already existed in `infra/postgres/init.sql` — no migration needed. | Not verified against a live Postgres in this pass (Docker unavailable here) — the fix compiles and the unrelated in-memory-backed test suite still passes, but the actual `FOR UPDATE SKIP LOCKED` + lease SQL has no automated test coverage anywhere in the repo. No bounded-retry/incident escalation when `attempt_count` exceeds a threshold (see Incident Management below). |
| `DrizzleTasksRepository` (dead code) | COMPLETE | — | Deleted. Orphaned Phase-0 scaffold file, not wired into `agents.module.ts`, not DI-resolvable, never updated when `TasksRepository` grew `claimNext`/`releaseExpiredLeases` — this was the actual CI build failure (`TS2420`). | None — it's gone. |
| Task-worker executor registry | PARTIAL | `TaskExecutorRegistry` + finance executors (`create_quotation`, `create_invoice`, `record_payment`) | 2026-11-21: finance executors now receive real `quoteId`/`invoiceId` (previously nothing created them, so every finance executor returned `skipped`). Invoice executor no longer regresses a `paid` invoice back to `sent`. | Non-finance domain task types still have no executor. "sent" means owner-authorised dispatch, not confirmed email/WhatsApp delivery. |
| `WhatsappService` (official WhatsApp Cloud API) | PARTIAL | Sends through Meta's WhatsApp Business Cloud API (`WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`); public webhook `GET/POST /notifications/whatsapp/webhook` checks the verify token and the app-secret signature (`WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`); owner APPROVE/REJECT replies decide the oldest pending approval. Twilio HTTP fallback kept. | 2026-11-30: replaced the unofficial Baileys WhatsApp Web library (GPL-3.0 dependency, ban risk for the number) with the official Cloud API; removed hardcoded personal phone numbers as defaults. | CONFIGURATION_REQUIRED: a Meta WhatsApp Business app, phone number and webhook subscription. Free-form replies only work inside WhatsApp's 24-hour customer-service window; owner alerts outside it will need an approved message template. |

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
| PayFast URL generation | COMPLETE | Real MD5-signed redirect URL per PayFast spec | 2026-11-21: **fixed** — never sent `merchant_key` (PayFast rejects checkouts without it) and had no `m_payment_id`, so an ITN could never be matched to an invoice. Now sends both, in PayFast's documented attribute order; signature verified by test. New env var `PAYFAST_MERCHANT_KEY`. | CONFIGURATION_REQUIRED: needs a real PayFast merchant account (sandbox or production) to test end-to-end. |
| Payment verification (PayFast ITN) | COMPLETE (code) / CONFIGURATION_REQUIRED (merchant) | `POST /finance/payfast/notify` (`payfast-itn.service.ts`) | 2026-11-21: built. Records a payment only after all of PayFast's documented checks pass: MD5 signature over raw posted field order + passphrase, source IP resolved from PayFast hosts (`PAYFAST_VERIFY_SOURCE_IP`, needs `TRUST_PROXY` behind Traefik), `merchant_id` match, `amount_gross` == outstanding balance, and PayFast's own `/eng/query/validate` returning `VALID`. Atomic transaction writes reconciled payment + `amount_paid` + `paid` status + receipt row; idempotent on `pf_payment_id` (a PayFast retry gets 200 `duplicate`, not a double count). 11 unit tests + 4 real-Postgres tests; live-smoked against PayFast's real sandbox validate endpoint (correctly refused a payment it never processed). | A genuine sandbox checkout end-to-end needs a publicly reachable `PAYFAST_NOTIFY_URL` (deployed API or tunnel). Manual payments (`POST /finance/payments`) are stored unreconciled and never mark an invoice paid. |
| Quotes/invoices/receipts persistence | COMPLETE | `FinanceRepository` | 2026-11-21: `FinanceService` now inserts a draft quote/invoice row before creating the task (the November repository existed but was never injected). Receipts are issued by the verified-payment transaction. Verified against a real Postgres (insert, status transition, partial payment, full payment, replay, rollback-on-failure). | 2026-11-22: list/detail/PDF endpoints added (`GET /finance/{invoices,quotes}`, `/:id`, `/:id/pdf`; authenticated, UUID-validated, status-filtered). PDFs render on demand from persisted rows via `pdfkit@0.20.2` (pinned; release >2 weeks old), joining customer + project; issuer block from `COMPANY_NAME` / `COMPANY_DETAILS` (pipe-separated lines) / `COMPANY_EMAIL`. Unpaid invoices embed a PayFast link for the *outstanding balance*, which is exactly what the ITN accepts. Verified: unit + real-SQL tests, and a live API render inspected visually. `pdf_url` stays null by design (no stored files). 2026-11-24: PDFs can now be emailed to the customer (see Email under Integrations). |
| Financial forecasting/analytics | COMPLETE (honest) | `generateForecast`, `AnalyticsService`, `DataAnalystService` | Not touched | Correctly return `not_available` rather than inventing revenue/MRR/LTV numbers. Confirmed via inspection. |

## Integrations

| Adapter | Status | Notes |
|---|---|---|
| GitHub (push/deploy trigger) | COMPLETE (code) / CONFIGURATION_REQUIRED (credentials) | Real `fetch` calls to `api.github.com`; hard-fails without `GITHUB_TOKEN`. Not touched this pass. |
| Vercel deploy | COMPLETE (code) / CONFIGURATION_REQUIRED (credentials) | Real `fetch` to `api.vercel.com`; hard-fails without `VERCEL_TOKEN`; routes production deploys through Director approval first. Not touched this pass. |
| Docker build executor | NOT_IMPLEMENTED (honest stub) | `buildDockerImage` immediately fails the task with "Docker execution worker is not configured; no fake success is reported." Correct honesty pattern, just not built yet. |
| Email (SMTP / Zoho Mail) | COMPLETE (code) / CONFIGURATION_REQUIRED (credentials) | 2026-11-24: `EmailService` (`notifications/email.service.ts`, `nodemailer@10.4.0` pinned) sends over SMTP — Zoho by default (SSL 465 / STARTTLS 587, From defaults to `SMTP_USER` because Zoho refuses other senders). Throws `503` when `SMTP_*` is unset and when the server accepts no recipients, so nothing is ever reported as sent that wasn't accepted for delivery (acceptance is not proof of reading). `POST /finance/invoices/:id/email` and `POST /finance/quotes/:id/email` email the rendered PDF (with the PayFast link for unpaid invoices) to the customer or a given `to`, and write `finance.{invoice,quote}_emailed` to the audit log; document status is not changed. `GET /health/integrations` reports `email.configured`. Second pass: new leads email the owner (`LEAD_NOTIFY_EMAIL` → `COMPANY_EMAIL` → `OWNER_EMAIL`) and acknowledge the client; a verified PayFast payment emails the payer a confirmation with the updated invoice PDF (best-effort, 8 s cap, never fails the ITN, audited as `finance.payment_confirmation_emailed`/`_failed`). `docker-compose.yml` now passes `SMTP_*`/`LEAD_NOTIFY_EMAIL` to the api container (before, email could never work under compose), and `.env.example`'s `PAYFAST_NOTIFY_URL` now points at the real `/finance/payfast/notify` route (it said `/itn`, which doesn't exist). Unit-tested with a fake transport; not exercised against a live Zoho mailbox (no outbound SMTP from the build environment). |
| Google Drive / Gmail | NOT_IMPLEMENTED (partial OAuth) | `DocumentManager` does a real Google OAuth token refresh call and reports `liveDriveSync: Boolean(accessToken)`, but no actual upload/search/folder-creation calls were found. CONFIGURATION_REQUIRED once built (needs a Google Cloud OAuth app). |
| WhatsApp (Cloud API/Twilio) | PARTIAL | Both adapters make real HTTP calls; `WhatsappService` is wired into the DI graph — CONFIGURATION_REQUIRED for the Cloud API (`WHATSAPP_*` + `OWNER_WHATSAPP_TO`) or Twilio (`TWILIO_*`). |
| n8n workflows | PARTIAL (was BLOCKED) | 3 real workflow JSONs exist (lead intake, approval notification, social publish) | **Fixed both bugs this pass**: corrected all three to call `http://api:3001/...` (was `:4000`, would never have reached the API); added `authentication: headerAuth` to each webhook node, referencing a "SAXI Webhook Shared Secret" credential. Corrected `n8n/README.md`, which still described an unbuilt folder structure and claimed no workflows existed. | CONFIGURATION_REQUIRED: the Header Auth credential must be created inside a running n8n instance (n8n credentials are never committed to source) before these webhooks are actually protected — see `n8n/README.md` for the exact steps. Not runtime-verified against a live n8n instance (Docker unavailable in this environment). |
| PayFast ITN webhook | COMPLETE (code) / CONFIGURATION_REQUIRED | See Finance table above. |

## Frontend

| Area | Status | Notes |
|---|---|---|
| Login, homepage lead form, customer portal | COMPLETE | All three fetch real API endpoints (`/auth/login`, `/sales/leads`, `/portal/:id`), no bypass/demo-token fallback in the actual auth/portal logic. |
| Admin dashboard | COMPLETE (honest) | 2026-11-21: removed all invented numbers (revenue 150000 / profit 115000 / agent count 27) and the hardcoded "API Live" / "WhatsApp Active" badges (which also hardcoded a personal phone number). Found the real root cause too: the dashboard never sent the JWT, so every authenticated call 401'd and **only** the fake numbers were ever shown. Now sends `Authorization: Bearer`, redirects to login on 401, sign-out clears the token, and shows "Not available" / real integration-config state (new authenticated `GET /health/integrations`, booleans only). |
| Command Center / natural-language interface | IMPLEMENTED (2026-11-26) | `POST /director/command` (authenticated) plus a Command Center panel on `/admin`. A deterministic rule parser handles common phrasings; unmatched text goes to the AI gateway (`structured_extraction`) only when `OLLAMA_BASE_URL` or `OPENROUTER_API_KEY` is set, and the model output is strictly whitelisted (intents, statuses, fields). Read-only intents: pending approvals, invoices/quotes by status, agents, integration config status. Approve/reject is only *proposed* (one unambiguous match, or none) and runs only when the user clicks Confirm, which calls the existing decision endpoint. Verified: 22 unit tests (including injected/off-whitelist model output) and a live browser run (list, propose, confirm, re-list). No conversation memory; no write intents beyond approval decisions. |
| Leftover demo content | COMPLETE | 2026-11-21: homepage demo-portal link replaced with Team Sign In; portal placeholder no longer suggests a token format. |

## Infrastructure

| Area | Status | Notes |
|---|---|---|
| `docker-compose.yml` | PARTIAL | 2026-11-21: healthchecks added for postgres (`pg_isready`), redis (`ping`) and api (`/health`); n8n/api/web now `depends_on: condition: service_healthy`. `compose config` validates. Still dev-only (no TLS entrypoint); not brought up end-to-end this pass (Docker Desktop's WSL engine failed to start on this machine). |
| `infra/postgres/init.sql` | COMPLETE (schema) — **was broken since 2026-09-23** | **2026-11-21: fixed a critical bug** — commit `4efee82` mangled the audit trigger's `$$` dollar-quoting to `$`, a syntax error. The Postgres image runs init with `ON_ERROR_STOP`, so every fresh database since then aborted at line 104 and never created the commerce/agents/knowledge/analytics/content schemas. Fixed and verified: the full file now applies cleanly (6 schemas). CI now applies it to a real pgvector Postgres on every push so this can't silently recur. | Real DDL across 6 schemas; `core.audit_log` is genuinely append-only (DB trigger blocks UPDATE/DELETE unconditionally). Two overlapping agent-registry seed blocks with an acknowledged-intentional overwrite — a minor smell, not a bug. |
| Database migrations | COMPLETE | 2026-11-22: forward-only SQL runner (`apps/api/src/db/migrate.ts`, no new deps). `init.sql` is now the frozen baseline; changes go in `infra/postgres/migrations/NNNN_name.sql`. Each file runs in one transaction, is recorded in `core.schema_migrations` with a SHA-256 checksum (an edited applied file is refused; CRLF/LF-insensitive), and an advisory lock serialises concurrent runners. Runs on API boot when `MIGRATE_ON_START=true` (compose default) or via `npm run db:migrate`. Verified on real Postgres: apply, re-run no-op, rollback of a failing file, checksum drift, concurrent runners, and boot-time apply. First migration `0001` = the PayFast reconciled-reference unique index. |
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

- Incident
  management, real
  GitHub-diff-based code review, Docker healthchecks, CI lint/typecheck/security-gate
  enforcement.

## Blocked in this environment

- Docker Desktop is not running here, so nothing involving a live Postgres, Redis, n8n, or
  Ollama instance was runtime-verified this pass — only compiled/tested against the
  in-memory/mocked code paths, same as CI.

## 2026-11-21 pass — verified results

- Unit/integration: 129 tests across all 3 workspaces pass (api 106 / 23 suites, incl. the
  new `*.pg.spec.ts` suites run against a real PostgreSQL 18 with the real `init.sql`).
- `tsc --noEmit` clean for api and web; `nest`/`next` production builds succeed.
- Live HTTP smoke test (built API on a real Postgres): `/health/integrations` 401 without
  token / 200 with; `POST /finance/invoices` wrote a real `draft` row; checkout URL carries
  `merchant_key` + `m_payment_id`; a correctly signed ITN reached the public endpoint without a
  JWT and was refused by PayFast's real sandbox `/eng/query/validate` with nothing written; a
  forged signature was rejected; other finance routes still require auth.
- Caveat: the local Postgres had no pgvector, so the `vector(1024)` column and `hnsw` index were
  stubbed in a scratch copy for that run only. CI's new job uses the real pgvector image and
  the unmodified file.
- Docker Desktop's WSL engine failed to start on this machine (`0xc00000fd`, low free RAM), so
  the full compose stack (n8n/Ollama/Redis) is still not runtime-verified.

## Still not implemented (as of 2026-11-21)

- Incident
  management/escalation on repeated task failures, Google Drive/Gmail adapters, Docker build
  executor, real test executor for QA, AI-generated (vs template) marketing/dev-brief content,
  emailing invoices to customers, real GitHub-diff-based code review.
- New env vars (added to `.env.example` in 05fd417): `PAYFAST_MERCHANT_KEY`, `PAYFAST_VERIFY_SOURCE_IP`
  (default `true`), `TRUST_PROXY` (compose default `1`). Still to add to `.env.example`: `MIGRATE_ON_START`, `COMPANY_NAME`, `COMPANY_DETAILS`, `COMPANY_EMAIL`.