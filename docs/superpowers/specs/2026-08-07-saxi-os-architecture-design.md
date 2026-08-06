# SAXI OS — Architecture Design

**Status:** Approved (2026-08-07)
**Owner:** SAXS Projects
**Scope of this spec:** Full system architecture and Phase 0 scaffold (design + repo skeleton, no live services, no real credentials). Implementation of individual agents' business logic is out of scope — that happens in later phases, each with its own spec.

## 1. Mission

SAXI OS is the AI-powered business operating system for SAXS Projects, a South African software development company. It automates the company's repetitive operational work (sales, delivery, finance, marketing, support, DevOps) while routing every decision with real consequence (money, commitments, public content) through an owner-approval gate. "SAXI" is the single conversational identity the owner talks to; underneath, work is carried out by ~26 specialized agents coordinated by an Operations Director.

## 2. Tech stack (fixed by requirements)

| Layer | Choice |
|---|---|
| Automation | n8n (self-hosted, Dockerized, dedicated instance) |
| AI runtime | Ollama (Qwen, Llama, DeepSeek), OpenRouter (optional cloud escalation), Whisper (STT), Piper (TTS) |
| Database | PostgreSQL + pgvector |
| Cache / event bus | Redis |
| Frontend | Next.js, React, Tailwind, TypeScript |
| Backend | NestJS |
| Auth | Auth.js |
| Storage | Google Drive API + local disk |
| VCS | GitHub |
| Deployment | Vercel (frontend), Docker Compose (everything else) |
| Monitoring | Grafana + Prometheus |
| Reverse proxy | Traefik |
| ORM / migrations | Drizzle ORM (chosen for first-class `pgvector` column support and SQL-first migrations — Prisma's vector support is a workaround via `Unsupported()`) |

## 3. High-level architecture

```mermaid
flowchart TB
    Owner((Owner)) -->|dashboard| Web
    Customer((Customer)) -->|portal / QR| Web
    subgraph Edge
        Traefik[Traefik reverse proxy]
    end
    Owner --> Traefik
    Customer --> Traefik
    Traefik --> Web[Next.js: apps/web]
    Traefik --> Api[NestJS: apps/api]
    Traefik --> N8n[n8n]
    Web --> Api
    N8n -->|calls Agent Gateway API| Api
    Api --> Postgres[(Postgres + pgvector)]
    Api --> Redis[(Redis: cache + event streams)]
    Api --> Ollama[Ollama: Qwen/Llama/DeepSeek]
    Api -.optional escalation.-> OpenRouter[(OpenRouter)]
    Api --> Whisper[Whisper STT]
    Api --> Piper[Piper TTS]
    N8n --> Drive[Google Drive API]
    N8n --> GitHub[GitHub]
    N8n --> Vercel[Vercel]
    N8n --> Social[Social platform APIs]
    Prometheus[Prometheus] --> Api
    Prometheus --> N8n
    Prometheus --> Postgres
    Grafana[Grafana] --> Prometheus
```

**Principle:** business logic lives in NestJS (versioned, tested, typed). n8n is automation glue and the owner's visual control room — triggers, human-approval waits, and calls out to third-party APIs it already has good nodes for. n8n never contains agent decision logic.

## 4. Agent hierarchy

```mermaid
flowchart TD
    Owner((Owner)) --> SAXI[SAXI — conversational identity]
    SAXI --> OD[Operations Director]
    OD --> Sales[Sales dept]
    OD --> Marketing[Marketing dept]
    OD --> Finance[Finance dept]
    OD --> Dev[Development dept]
    OD --> Ops[Operations/Support dept]
    Sales --> SalesAgent[Sales Agent]
    Sales --> BA[Business Analyst Agent]
    Sales --> CS[Customer Success Agent]
    Marketing --> MktAgent[Marketing Agent]
    Marketing --> Social[Social Media Agent]
    Marketing --> Content[Content Creator Agent]
    Marketing --> Brand[Brand Guardian Agent]
    Marketing --> SEO[SEO Agent]
    Finance --> FinAgent[Finance Agent]
    Dev --> PM[Project Manager Agent]
    Dev --> DevCoord[Developer Coordinator]
    Dev --> CodeReview[Code Review Agent]
    Dev --> QA[QA Agent]
    Dev --> Testing[Testing Agent]
    Dev --> DevOps[DevOps Agent]
    Dev --> UIUX[UI/UX Review Agent]
    Ops --> Website[Website Agent]
    Ops --> Portal[Customer Portal Agent]
    Ops --> Support[Support Agent]
    Ops --> KB[Knowledge Base Agent]
    Ops --> Docs[Document Manager Agent]
    Ops --> Security[Security Agent]
    OD --> Analytics[Analytics & Learning]
    Analytics --> AnalyticsAgent[Analytics Agent]
    Analytics --> DataAnalyst[Data Analyst Agent]
    Analytics --> Research[Research Agent]
    Analytics --> Trainer[AI Trainer Agent]
    Analytics -.feedback loop.-> OD
```

Every box below "Operations Director" is a NestJS module implementing the same `Agent` contract (§6). Only the Operations Director is allowed to delegate a task from one agent to another — enforced by `agents.permissions`, not convention — which is what keeps this scaling to 50 agents without N² spaghetti.

## 5. Agent registry

Each agent registers with a `key`, department, capabilities, and (beyond the generic contract in §6) may expose extra endpoints. This table is the source of truth Phase 0 seeds into `agents.agent_registry`.

| Key | Department | Responsibility |
|---|---|---|
| `operations-director` | Core | Routes tasks, owns permission table, resolves approvals, is the only cross-agent delegator |
| `project-manager` | Development | Creates projects, assigns tasks, tracks milestones |
| `business-analyst` | Sales | Runs the customer requirements interview, produces BRD/SRS/user stories |
| `sales` | Sales | Lead handling, negotiation, quotations |
| `customer-success` | Sales | Post-sale check-ins, satisfaction tracking, follow-up scheduling |
| `developer-coordinator` | Development | Turns SRS into development briefs, hands off to Claude Code |
| `qa` | Development | Verifies requirements are met before anything ships |
| `testing` | Development | Unit/integration/E2E (Playwright)/a11y/perf/security/SEO/regression |
| `finance` | Finance | Invoices, receipts, expenses, profit, forecasting |
| `marketing` | Marketing | Posts, blogs, ads, email campaigns, hooks, captions, video scripts |
| `social-media` | Marketing | Facebook, WhatsApp, Instagram, LinkedIn, TikTok, Pinterest, YouTube |
| `content-creator` | Marketing | Images, video, music, voiceovers, flyers, posters, brochures, thumbnails |
| `brand-guardian` | Marketing | Logo/font/colour/grammar/voice consistency checks |
| `website` | Operations | Keeps portfolio/services/testimonials/pricing/blog/hosting current |
| `customer-portal` | Operations | Provisions per-project portals, QR codes, downloads |
| `analytics` | Analytics | BI: revenue, growth, conversion, SEO, traffic |
| `support` | Operations | Email/WhatsApp/Messenger/website chat |
| `knowledge-base` | Operations | Company policies, services, pricing, templates, FAQs, contracts |
| `document-manager` | Operations | Drive organization, OCR, search, dedupe, versioning |
| `devops` | Development | GitHub, Docker, Vercel, deploys, rollback, monitoring |
| `security` | Operations | Secrets, permissions, audit logs, threat detection |
| `research` | Analytics | Competitor/pricing/trend/technology research |
| `data-analyst` | Analytics | Customer behaviour, LTV, funnels, forecasting, BI dashboards |
| `ui-ux-review` | Development | Accessibility, spacing, typography, contrast, responsiveness |
| `code-review` | Development | Reviews every PR: architecture, naming, complexity, security, docs |
| `seo` | Marketing | Metadata, structured data, keywords, sitemap, robots |
| `ai-trainer` | Analytics | Learns from owner decisions; improves quotes, pricing, responses |

## 6. Agent contract (generic API — every agent implements this)

Base path: `/api/v1/agents/:agentKey`

| Method & path | Purpose |
|---|---|
| `POST /tasks` | Body `{ type, payload, priority?, projectId?, dueAt? }` → creates a row in `agents.tasks`, emits `task.created`, returns `{ taskId }` |
| `GET /tasks/:id` | Task status + result |
| `GET /tasks?status=&limit=` | List tasks for this agent |
| `GET /health` | Liveness + last-error summary |
| `GET /capabilities` | Machine-readable list of task `type`s this agent accepts |

Operations Director adds:

| Method & path | Purpose |
|---|---|
| `POST /director/route` | Internal: decide which agent a task belongs to |
| `GET /director/agents` | Full registry with live health |
| `GET /director/approvals?status=pending` | Approval inbox |
| `POST /director/approvals/:id/decision` | Body `{ decision: "approve"\|"reject", note? }` — resumes or cancels the waiting task |

**Event bus:** Redis Stream `saxi:events`. Every task transition (`task.created`, `task.started`, `task.completed`, `task.failed`, `approval.requested`, `approval.resolved`) is published there. Operations Director and the Analytics module are always-on consumers; individual agents may subscribe to events relevant to their capabilities.

**Approval gate:** any task an agent marks `needs_approval` (e.g. sending a quote, publishing a social post, deploying to production) creates a row in `agents.approvals` and pauses. n8n's `approvals/` workflows notify the owner (dashboard badge + optional WhatsApp/email) and post the decision back to `POST /director/approvals/:id/decision`.

## 7. Data model

Six schemas, one Postgres database. UUIDs (`gen_random_uuid()`) as primary keys; `TEXT` + `CHECK` constraints instead of native `ENUM` types (avoids `ALTER TYPE` migration pain as the system grows). Full DDL:

```sql
create extension if not exists pgcrypto;
create extension if not exists vector;

-- ============ core ============
create schema if not exists core;

create table core.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  role text not null check (role in ('owner','staff')),
  password_hash text,
  created_at timestamptz not null default now()
);

create table core.customers (
  id uuid primary key default gen_random_uuid(),
  business_name text not null,
  industry text,
  contact_name text,
  email text,
  phone text,
  whatsapp text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table core.customer_profiles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references core.customers(id) on delete cascade,
  goals text,
  target_audience text,
  brand_colors jsonb,
  fonts jsonb,
  style text,
  animations text,
  competitors jsonb,
  reference_sites jsonb,
  budget numeric(12,2),
  timeline text,
  hosting_pref text,
  domain_pref text,
  social_links jsonb,
  future_plans text,
  raw_interview jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table core.projects (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references core.customers(id),
  name text not null,
  slug text unique not null,
  status text not null default 'intake' check (status in
    ('intake','analysis','architecture','development','review','qa','testing',
     'preview','approval','production','closed')),
  portal_token uuid unique not null default gen_random_uuid(),
  qr_code_url text,
  owner_id uuid references core.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create table core.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references core.projects(id) on delete cascade,
  name text not null,
  phase text not null,
  status text not null default 'pending' check (status in ('pending','in_progress','done','blocked')),
  due_date date,
  completed_at timestamptz,
  notes text
);

create table core.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_type text not null check (actor_type in ('user','agent','system')),
  actor_id text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb default '{}',
  created_at timestamptz not null default now()
);

-- ============ commerce ============
create schema if not exists commerce;

create table commerce.quotes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references core.projects(id),
  customer_id uuid not null references core.customers(id),
  quote_number text unique not null,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected','expired')),
  line_items jsonb not null default '[]',
  subtotal numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  currency text not null default 'ZAR',
  valid_until date,
  pdf_url text,
  qr_payload text,
  created_at timestamptz not null default now()
);

create table commerce.payment_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references core.projects(id),
  name text not null,
  percentage numeric(5,2) not null,
  amount numeric(12,2),
  status text not null default 'pending' check (status in ('pending','invoiced','paid')),
  due_condition text
);

create table commerce.invoices (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references core.projects(id),
  quote_id uuid references commerce.quotes(id),
  payment_milestone_id uuid references commerce.payment_milestones(id),
  invoice_number text unique not null,
  type text not null check (type in ('deposit','milestone','final')),
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','cancelled')),
  line_items jsonb not null default '[]',
  subtotal numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  amount_paid numeric(12,2) not null default 0,
  due_date date,
  pdf_url text,
  qr_payload text,
  created_at timestamptz not null default now()
);

create table commerce.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references commerce.invoices(id),
  amount numeric(12,2) not null,
  method text not null,
  reference text,
  received_at timestamptz not null default now(),
  reconciled boolean not null default false
);

create table commerce.receipts (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references commerce.invoices(id),
  receipt_number text unique not null,
  amount numeric(12,2) not null,
  method text not null,
  paid_at timestamptz not null,
  pdf_url text,
  created_at timestamptz not null default now()
);

-- ============ agents ============
create schema if not exists agents;

create table agents.agent_registry (
  key text primary key,
  name text not null,
  department text not null,
  description text,
  capabilities jsonb not null default '[]',
  status text not null default 'active' check (status in ('active','disabled')),
  health_endpoint text,
  created_at timestamptz not null default now()
);

create table agents.permissions (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null references agents.agent_registry(key),
  allowed_action text not null,
  target_agent_key text references agents.agent_registry(key),
  unique (agent_key, allowed_action, target_agent_key)
);

create table agents.tasks (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null references agents.agent_registry(key),
  project_id uuid references core.projects(id),
  type text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in
    ('queued','running','needs_approval','completed','failed','cancelled')),
  priority int not null default 5,
  result jsonb,
  error text,
  requested_by text not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create table agents.events (
  id bigserial primary key,
  type text not null,
  agent_key text,
  task_id uuid references agents.tasks(id),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table agents.approvals (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references agents.tasks(id),
  agent_key text not null references agents.agent_registry(key),
  title text not null,
  summary text,
  payload jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references core.users(id),
  decided_at timestamptz,
  decision_note text,
  notify_channel text not null default 'dashboard' check (notify_channel in ('dashboard','whatsapp','email')),
  created_at timestamptz not null default now()
);

-- ============ knowledge ============
create schema if not exists knowledge;

create table knowledge.documents (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('drive','upload','generated')),
  title text not null,
  drive_file_id text,
  mime_type text,
  tags jsonb default '[]',
  project_id uuid references core.projects(id),
  uploaded_by text,
  created_at timestamptz not null default now()
);

create table knowledge.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references knowledge.documents(id) on delete cascade,
  version int not null,
  drive_file_id text,
  ocr_text text,
  checksum text,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

create table knowledge.kb_articles (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('policy','service','pricing','template','faq','contract')),
  title text not null,
  body text not null,
  tags jsonb default '[]',
  updated_at timestamptz not null default now()
);

create table knowledge.embeddings (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references knowledge.documents(id) on delete cascade,
  kb_article_id uuid references knowledge.kb_articles(id) on delete cascade,
  chunk_index int not null default 0,
  content text not null,
  embedding vector(1024) not null,
  created_at timestamptz not null default now(),
  check (document_id is not null or kb_article_id is not null)
);
create index on knowledge.embeddings using hnsw (embedding vector_cosine_ops);

-- ============ content ============
create schema if not exists content;

create table content.marketing_assets (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in
    ('post','blog','ad','email_campaign','hook','caption','video_script',
     'image','video','music','voiceover','flyer','poster','brochure','thumbnail')),
  title text,
  body text,
  media_url text,
  status text not null default 'draft' check (status in ('draft','review','approved','published')),
  platform text,
  scheduled_at timestamptz,
  published_at timestamptz,
  created_by_agent text references agents.agent_registry(key),
  created_at timestamptz not null default now()
);

create table content.social_posts (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references content.marketing_assets(id),
  platform text not null check (platform in
    ('facebook','whatsapp','instagram','linkedin','tiktok','pinterest','youtube')),
  external_post_id text,
  status text not null default 'scheduled' check (status in ('scheduled','published','failed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  metrics jsonb default '{}'
);

-- ============ analytics ============
create schema if not exists analytics;

create table analytics.metric_snapshots (
  id bigserial primary key,
  metric_key text not null,
  dimension jsonb default '{}',
  value numeric not null,
  captured_at timestamptz not null default now()
);

create table analytics.funnels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  stage text not null,
  project_id uuid references core.projects(id),
  customer_id uuid references core.customers(id),
  entered_at timestamptz not null default now(),
  exited_at timestamptz
);
```

**Business rule — deposit calculation:** the Finance Agent's default payment-milestone generator (Phase 2) creates exactly two `commerce.payment_milestones` rows per project unless the owner overrides them at quote-acceptance time: `50%` (`deposit`, due on quote acceptance) and `50%` (`final`, due on production deployment / project closure). Any other split (e.g. 3-stage milestone billing) is created by explicitly passing a custom `milestones[]` array to the Finance Agent's `create_payment_plan` task — the 50/50 split is the default, not the only option.

## 8. n8n workflow architecture

Dedicated Docker n8n instance (own port `5679`, own Postgres database `n8n_saxi`) — fully separate from the existing native `n8n-audiovault` install, which is a different concern (YouTube content channels) and stays untouched.

Workflows are exported JSON, committed under `n8n/workflows/`, organized by folder/tag:

- `triggers/` — cron schedules (daily analytics rollup, weekly forecasts), inbound webhooks (customer form submit, GitHub PR opened, Drive file change, inbound email/WhatsApp)
- `approvals/` — the human-in-the-loop loop: receive `approval.requested` event → notify owner (dashboard + WhatsApp/email) → wait for webhook decision → `POST /director/approvals/:id/decision`
- `integrations/` — Drive folder automation, GitHub → Vercel deploy glue, social platform posting, SMTP

**Rule carried over from the audiovault build:** no business logic in Code nodes. Every workflow's job is trigger → call NestJS Agent API → (maybe wait) → report result. This sidesteps the n8n 2.x Code-node sandbox limits (no `process` global, 30s task-runner heartbeat, restricted file access) that cost real debugging time on that project.

## 9. Docker Compose topology

| Service | Image / build | Purpose | Exposed to host |
|---|---|---|---|
| `traefik` | `traefik:v3` | Reverse proxy, TLS, routing | Yes (only this one) |
| `postgres` | `pgvector/pgvector:pg16` | Primary DB (app + n8n use separate databases in the same instance) | No |
| `redis` | `redis:7` | Cache + `saxi:events` stream | No |
| `ollama` | `ollama/ollama` | Local model runtime (Qwen, Llama, DeepSeek) | No |
| `n8n` | `n8nio/n8n` | Automation layer, dedicated instance | Via Traefik |
| `api` | build: `apps/api` | NestJS — all agents, Operations Director, Agent Gateway | Via Traefik |
| `web` | build: `apps/web` | Next.js — owner dashboard + customer portal | Via Traefik |
| `whisper` | `onerahmet/openai-whisper-asr-webservice` | Speech-to-text sidecar | No |
| `piper` | `rhasspy/wyoming-piper` | Text-to-speech sidecar | No |
| `prometheus` | `prom/prometheus` | Metrics scraping | No |
| `grafana` | `grafana/grafana` | Dashboards | Via Traefik |

All services share an internal `saxi-net` bridge network; only `traefik` binds host ports. Named volumes: `pg-data`, `n8n-data`, `ollama-models`, `grafana-data`. `docker-compose.prod.yml` overrides for Vercel-fronted `web` (frontend deploys to Vercel in production; the container build stays for local/dev parity).

## 10. AI communication & model routing

`packages/ai-gateway` is the single chokepoint every agent calls through — no agent talks to Ollama/OpenRouter directly.

| Task shape | Default model | Rationale |
|---|---|---|
| Customer-facing conversation, marketing copy | Llama (Ollama) | Strong general fluency |
| Code briefs, technical reasoning, dev coordination | Qwen (Ollama, coder variant) | Best local coding/reasoning tradeoff |
| Structured extraction, QA/code-review checklists | DeepSeek (Ollama) | Strong at structured, rule-following output |
| Escalation (task marked `complexity: high` or repeated local failure) | OpenRouter (frontier model) | Costs real money → **always** creates an `agents.approvals` row before the call is made, never silent |
| Voice note intake | Whisper → text → routed above | |
| Voice responses / accessibility | Piper, fed the final text response | |

Every AI Gateway call is logged (prompt hash, model, tokens, cost estimate, task id) — this log is what the AI Trainer Agent and Analytics consume later; it's written from Phase 0 even though the Trainer agent's logic isn't built yet.

**Embedding model:** `mxbai-embed-large` via Ollama (1024 dimensions) — matches the `vector(1024)` column in `knowledge.embeddings` (§7). Chosen over `nomic-embed-text` (768-dim) for stronger retrieval quality; if this is swapped later, `knowledge.embeddings.embedding` and its HNSW index must be recreated at the new dimension.

## 11. Customer requirements interview → Drive → portal

```mermaid
sequenceDiagram
    participant C as Customer
    participant BA as Business Analyst Agent
    participant DB as Postgres
    participant DM as Document Manager Agent
    participant Drive as Google Drive
    participant Portal as Customer Portal

    C->>BA: Answers interview (business, goals, brand, budget, timeline...)
    BA->>DB: Insert core.customer_profiles (raw_interview jsonb)
    C->>DM: Uploads logo/media/reference files
    DM->>Drive: Create Customers/<name>/Projects/<project>/... folder tree
    DM->>Drive: Upload with metadata, tags, version
    DM->>DB: Insert knowledge.documents + document_versions (+ OCR text)
    BA->>DB: Create core.projects (status=intake)
    DB->>Portal: portal_token issued, QR generated
    Portal-->>C: Unique portal URL + QR code
```

Drive folder tree created per project, matching the spec's list: `Customers/`, `Projects/`, `Invoices/`, `Quotes/`, `Receipts/`, `Contracts/`, `Media/`, `Marketing/`, `Portfolio/`, `Backups/` — each project gets its own subtree under `Customers/<business_name>/Projects/<project_slug>/` mirroring those categories.

## 12. Development pipeline

```mermaid
flowchart LR
    A[Customer Requirements] --> B[Business Analysis]
    B --> C[BRD]
    C --> D[SRS]
    D --> E[Architecture]
    E --> F[Development Brief]
    F --> G[Claude Code]
    G --> H[Code Review Agent]
    H --> I[QA Agent]
    I --> J[Testing Agent]
    J -->|fail| G
    J -->|pass| K[GitHub]
    K --> L[Preview Deployment]
    L --> M[Customer Approval]
    M -->|owner gate| N[Production Deployment]
    N --> O[Final Invoice]
    O --> P[Project Closure]
```

Every arrow into an `Agent` node is a `POST /agents/:key/tasks` call; every diamond decision that touches money, a public deploy, or customer communication is a `needs_approval` task per §6 — concretely: sending the quote, sending any invoice, the Preview→Production promotion, and any social/marketing publish.

## 13. QA gate

The QA Agent's `POST /agents/qa/tasks` for type `verify_project` checks, and only returns `pass` if **all** are true: requirements coverage (against SRS), responsive layout, accessibility (axe-core), performance (Lighthouse budget), SEO basics, animations present where specified, security headers/dependency scan, forms functional, images optimized + alt text, no broken links, typography matches brand profile, brand colours match `core.customer_profiles.brand_colors`. A partial pass is not a pass — the Testing Agent re-runs after every fix until this list is clean.

## 14. Security model

- Secrets live only in `.env` (git-ignored); `.env.example` ships with placeholder keys and comments, never real values.
- Owner/staff auth via Auth.js (credentials + optional Google OAuth) against `core.users`.
- Customer portal auth: signed short-lived JWT tied to `core.projects.portal_token`, no account required; optional password add-on per project.
- `agents.permissions` is the enforced allow-list for cross-agent delegation — the Security Agent's scheduled audit flags any task that attempted delegation outside it.
- Security Agent also runs scheduled `npm audit` / image scans (Trivy) and reviews `core.audit_log` for anomalies.
- Operational Google account of record: `saxsprojects.dev@gmail.com` — used for the Drive + Gmail OAuth integration once real credentials are wired in (Phase 1+). Not a secret itself; recorded here so `.env.example` and the Document Manager Agent's Drive setup reference the correct account instead of a placeholder.

## 15. Monitoring

Prometheus scrapes `api` (NestJS `@willsoto/nestjs-prometheus` metrics), `n8n`, and `postgres` (via `postgres_exporter`). Grafana ships with three starter dashboards seeded in Phase 0: system health (container/API latency), business pulse (open tasks, pending approvals, revenue this month), and agent activity (tasks per agent, failure rate).

## 16. Phase 0 scope — what this session actually builds

Everything above is design. Phase 0's concrete output is a **scaffold**, not running services:

- Full monorepo structure (`apps/`, `packages/`, `n8n/`, `infra/`, `docs/`, `scripts/`)
- `infra/docker-compose.yml` implementing §9 (buildable, not yet started)
- `infra/postgres/init.sql` with the full DDL from §7
- NestJS `apps/api` skeleton: module per agent in the registry (empty `handleTask` stubs implementing the §6 contract), Operations Director module, Agent Gateway, `packages/ai-gateway` client stub
- Next.js `apps/web` skeleton: `/admin` and `/portal/[projectId]` route shells, no real auth wiring yet
- `.env.example` covering every credential named in this doc
- `README.md`, `docs/architecture/*` (this spec plus per-agent one-pagers), `scripts/setup.ps1`
- No `docker compose up`, no GitHub remote push, no real API keys — those are explicit follow-up actions requiring the owner's go-ahead

## 17. Implementation phases & milestones

| Phase | Goal | Done when |
|---|---|---|
| 0 | Blueprint + scaffold | This spec approved; repo scaffold committed; `docker compose config` validates cleanly |
| 1 | Foundation | Stack boots locally (`docker compose up`); Auth.js login works; Operations Director + one real agent (Finance) complete a task end-to-end through the approval loop |
| 2 | Sales → Delivery core loop | Requirements interview → quote → invoice → receipt → portal + QR, all real; Drive folder automation live |
| 3 | Dev pipeline agents | Developer Coordinator, Code Review, QA, Testing wired to a real GitHub repo + Vercel preview |
| 4 | Growth agents | Marketing, Social Media, Content Creator, Brand Guardian, SEO producing real drafts into the approval inbox |
| 5 | Intelligence layer | Analytics + Data Analyst dashboards live; Knowledge Base RAG answering from real `kb_articles`; AI Trainer consuming the AI Gateway log |
| 6 | Hardening | Security Agent audits running on schedule; Grafana alerts configured; backup/restore drill completed |

## 18. Explicit non-goals for this spec

- No agent's business logic is implemented beyond a typed stub — that's each phase's own spec.
- No real third-party credentials (Google, GitHub, Vercel, OpenRouter, WhatsApp/Twilio) are created or requested here.
- No changes to the existing native `n8n-audiovault` install.
- No production deployment.
