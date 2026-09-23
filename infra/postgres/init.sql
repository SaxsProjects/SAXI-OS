create extension if not exists pgcrypto;
create extension if not exists vector;

-- ============ core ============
create schema if not exists core;

create table core.users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  role text not null check (role in ('owner','staff')),
  password_hash text
  ,created_at timestamptz not null default now()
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
  status text not null default 'queued' check (status in ('queued','running','needs_approval','completed','failed','cancelled')),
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
create schema if not exists knowledge;
create schema if not exists content;
create schema if not exists analytics;

-- Do not seed passwords or other credentials in source-controlled SQL.
-- Authentication provisions configured users from environment at application startup.
