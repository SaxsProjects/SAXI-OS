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

create unique index if not exists customers_email_unique on core.customers (lower(email)) where email is not null;

create table core.leads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references core.customers(id) on delete set null,
  contact_name text not null,
  business_name text not null,
  email text not null,
  phone text,
  service_interest text not null,
  notes text,
  status text not null default 'new' check (status in ('new','contacted','qualified','proposal','won','lost')),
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

create or replace function core.prevent_audit_log_mutation() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

drop trigger if exists audit_log_immutable on core.audit_log;
create trigger audit_log_immutable
before update or delete on core.audit_log
for each row execute function core.prevent_audit_log_mutation();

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
-- One reconciled (gateway-verified) payment per gateway reference: makes ITN replays
-- and concurrent retries idempotent at the database level.
create unique index if not exists payments_reconciled_reference_uq
  on commerce.payments (method, reference) where reconciled;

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
  completed_at timestamptz,
  attempt_count int not null default 0,
  last_attempt_at timestamptz,
  locked_by text,
  locked_until timestamptz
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

-- ============ Seed Data ============

-- Authentication provisions configured users from environment at application startup.

-- Seed Autonomous Agent Registry
insert into agents.agent_registry (key, name, department, description, capabilities, status) values
('director', 'Operations Director Agent', 'Executive', 'Oversees all operations, approves financial quotes/invoices >= ZAR 5,000, production deployments, and social posts', '["request_approval", "decide_approval", "route_task"]'::jsonb, 'active'),
('sales', 'Sales Agent', 'Commercial', 'Qualifies leads and generates project quotations', '["handle_lead", "generate_quotation"]'::jsonb, 'active'),
('business-analyst', 'Business Analyst Agent', 'Engineering', 'Conducts requirements interviews and generates BRD & SRS documents', '["run_requirements_interview", "generate_brd", "generate_srs"]'::jsonb, 'active'),
('finance', 'Finance Agent', 'Finance', 'Manages invoicing, payments, financial tracking, and forecasting', '["create_invoice", "create_quotation", "generate_forecast"]'::jsonb, 'active'),
('document-manager', 'Document Manager Agent', 'Operations', 'Organizes Google Drive folder structures and indexes documents', '["organize_drive_folder", "index_document"]'::jsonb, 'active'),
('customer-portal', 'Customer Portal Agent', 'Client Success', 'Provisions unique portal tokens, SVG QR codes, and project timelines', '["provision_portal", "generate_qr_code"]'::jsonb, 'active'),
('developer-coordinator', 'Developer Coordinator Agent', 'Engineering', 'Converts SRS into development briefs and prompts Claude Code', '["create_brief", "prompt_claude_code"]'::jsonb, 'active'),
('code-review', 'Code Review Agent', 'Engineering', 'Executes 6-point PR code reviews', '["review_architecture", "review_naming", "review_security"]'::jsonb, 'active'),
('qa', 'QA Agent', 'Quality Assurance', 'Enforces 12-point quality assurance gate', '["verify_project", "audit_accessibility", "audit_performance"]'::jsonb, 'active'),
('devops', 'DevOps Agent', 'DevOps', 'Pushes GitHub, builds Docker, deploys Vercel previews & production gate', '["push_github", "build_docker", "deploy_vercel"]'::jsonb, 'active'),
('marketing', 'Marketing Agent', 'Growth', 'Creates blog posts, social posts, ad campaigns, and video scripts', '["create_post", "create_blog", "create_ad"]'::jsonb, 'active'),
('content-creator', 'Content Creator Agent', 'Growth', 'Generates visual marketing assets, flyers, banners, and thumbnails', '["generate_image", "generate_flyer", "generate_video"]'::jsonb, 'active'),
('brand-guardian', 'Brand Guardian Agent', 'Brand', 'Audits logo usage, fonts, colors, grammar, and brand voice compliance', '["check_logo_usage", "check_fonts", "check_brand_voice"]'::jsonb, 'active'),
('social-media', 'Social Media Agent', 'Growth', 'Publishes posts to Facebook, IG, LinkedIn, TikTok, YouTube through approval gate', '["post_facebook", "post_instagram", "post_linkedin"]'::jsonb, 'active'),
('seo', 'SEO Agent', 'Growth', 'Optimizes metadata, structured JSON-LD data, keywords, and sitemaps', '["optimise_metadata", "optimise_keywords", "update_sitemap"]'::jsonb, 'active'),
('knowledge-base', 'Knowledge Base Agent', 'Intelligence', 'Manages RAG vector search over 1024-dimension embeddings', '["store_policy", "store_pricing", "search_rag"]'::jsonb, 'active'),
('analytics', 'Analytics Agent', 'Intelligence', 'Generates business intelligence revenue and growth reports', '["report_revenue", "report_growth"]'::jsonb, 'active'),
('data-analyst', 'Data Analyst Agent', 'Intelligence', 'Calculates Customer Lifetime Value (LTV) and conversion funnels', '["calculate_ltv", "analyse_conversion_funnel"]'::jsonb, 'active'),
('ai-trainer', 'AI Trainer Agent', 'Intelligence', 'Self-learning loop consuming owner decisions and AI Gateway logs', '["learn_from_decision", "improve_prompt_model"]'::jsonb, 'active')
on conflict (key) do update set
  name = excluded.name,
  department = excluded.department,
  description = excluded.description,
  capabilities = excluded.capabilities,
  status = excluded.status;

-- Keep the database registry aligned with the typed agent contract.
insert into agents.agent_registry (key, name, department, description, capabilities, status) values
('operations-director', 'Operations Director', 'core', 'Routes tasks, resolves approvals, and audits permissions', '["route_task","resolve_approval","audit_permissions"]'::jsonb, 'active'),
('project-manager', 'Project Manager Agent', 'development', 'Creates projects, assigns tasks, and tracks milestones', '["create_project","assign_task","track_milestone","update_progress"]'::jsonb, 'active'),
('customer-success', 'Customer Success Agent', 'sales', 'Handles customer follow-up and satisfaction workflows', '["answer_customer","track_satisfaction","schedule_followup"]'::jsonb, 'active'),
('testing', 'Testing Agent', 'development', 'Runs automated unit, integration, browser, accessibility, performance, security, SEO, and regression tests', '["run_unit_tests","run_integration_tests","run_playwright","run_accessibility_audit","run_performance_audit","run_security_scan","run_seo_audit","run_regression_suite"]'::jsonb, 'active'),
('website', 'Website Agent', 'operations', 'Manages SAXS Projects website content and hosting workflows', '["update_portfolio","update_services","update_testimonials","update_pricing","update_blog"]'::jsonb, 'active'),
('support', 'Support Agent', 'operations', 'Handles customer support channels', '["handle_email","handle_whatsapp","handle_messenger","handle_website_chat"]'::jsonb, 'active'),
('security', 'Security Agent', 'operations', 'Manages secrets, permissions, audit review, and threat detection', '["scan_secrets","audit_permissions","review_audit_log","detect_threat"]'::jsonb, 'active'),
('research', 'Research Agent', 'analytics', 'Performs competitor, pricing, trend, and technology research', '["research_competitor","research_pricing","research_trend","research_technology"]'::jsonb, 'active'),
('ui-ux-review', 'UI/UX Review Agent', 'development', 'Audits accessibility, design consistency, responsiveness, and visual quality', '["audit_accessibility","audit_spacing","audit_typography","audit_contrast","audit_responsiveness"]'::jsonb, 'active'),
('knowledge-base', 'Knowledge Base Agent', 'operations', 'Manages verified company knowledge and policies', '["store_policy","store_service_info","store_pricing","store_template","store_faq","store_contract"]'::jsonb, 'active')
on conflict (key) do update set
  name = excluded.name,
  department = excluded.department,
  description = excluded.description,
  capabilities = excluded.capabilities,
  status = excluded.status;
