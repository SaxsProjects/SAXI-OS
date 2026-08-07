# SAXI OS — Phase 0 Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the SAXI OS Phase 0 scaffold — a working (but not yet live) monorepo: shared type/registry packages, a NestJS API with a real in-memory Agent Gateway and Operations Director (approval-gated task delegation), Next.js dashboard/portal shells, the full Postgres DDL, Docker Compose topology, and setup docs — per `docs/superpowers/specs/2026-08-07-saxi-os-architecture-design.md`.

**Architecture:** npm-workspaces monorepo. Business logic lives in TypeScript (`packages/agent-contracts` for shared types/registry, `packages/ai-gateway` for model routing, `apps/api` for the NestJS Agent Gateway + Operations Director using a repository pattern so tests run without a live database). `apps/web` is a thin Next.js shell. `infra/` holds the Docker Compose topology and Postgres DDL, validated without starting the stack.

**Tech Stack:** Node 24, npm workspaces (not pnpm — not installed on this machine, no reason to add it), TypeScript 5.6, NestJS 10, Next.js 15 + React 19 + Tailwind 3, Jest + ts-jest, Drizzle ORM (typed bindings only, not the migration source), Docker Compose v5, Postgres 16 + pgvector.

## Global Constraints

- Repository root: `C:\Users\mamag\Documents\Projects\SAXI-OS` (already git-initialized; spec already committed).
- Package manager: npm workspaces. Do not install or use pnpm.
- Do not run `docker compose up`, push to GitHub, or create any real third-party credential during this plan — Phase 0 is scaffold-only (spec §16, §18).
- Never touch `C:\Users\mamag\n8n-audiovault` — SAXI OS's n8n is a separate, dedicated instance (spec §8).
- Exactly 27 entries in the agent registry (26 department agents + `operations-director`), keys and departments exactly as listed in spec §5.
- Embedding model: `mxbai-embed-large`, 1024 dimensions (spec §10).
- Default payment split: 50% deposit / 50% final unless overridden (spec §8 addendum).
- Currency default: `ZAR`.
- Operational Google account: `saxsprojects.dev@gmail.com` (spec §14 addendum) — used in `.env.example`, never a real credential.
- All commands below assume the current working directory is the repo root unless stated otherwise.
- Every test file uses the `.spec.ts` suffix (not `.test.ts`) for consistency with the Jest configs defined in this plan.

---

### Task 1: Monorepo bootstrap & shared tooling

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `.nvmrc`

**Interfaces:**
- Consumes: nothing (first task)
- Produces: root `package.json` with `workspaces: ["apps/*", "packages/*"]` that every later task's package.json relies on for npm workspace linking; `tsconfig.base.json` that every package/app's `tsconfig.json` extends via `"extends": "../../tsconfig.base.json"`.

- [ ] **Step 1: Create `.gitignore`**

```
node_modules/
dist/
.next/
.env
*.log
.DS_Store
Thumbs.db
```

- [ ] **Step 2: Create `.nvmrc`**

```
24
```

- [ ] **Step 3: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "moduleResolution": "node",
    "lib": ["ES2022"],
    "declaration": false,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "strict": true,
    "resolveJsonModule": true,
    "baseUrl": "."
  }
}
```

- [ ] **Step 4: Create root `package.json`**

```json
{
  "name": "saxi-os",
  "version": "0.1.0",
  "private": true,
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "build": "npm run build --workspaces --if-present",
    "test": "npm run test --workspaces --if-present"
  },
  "devDependencies": {
    "typescript": "^5.6.3",
    "tsx": "^4.19.1"
  }
}
```

- [ ] **Step 5: Verify install**

Run: `npm install`
Expected: exit code 0; creates `node_modules/` and `package-lock.json` at repo root (no workspace packages exist yet, so only root `devDependencies` install — this is expected and not an error).

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.base.json .gitignore .nvmrc package-lock.json
git commit -m "Bootstrap SAXI OS npm workspace monorepo"
```

---

### Task 2: Shared package — `agent-contracts`

**Files:**
- Create: `packages/agent-contracts/package.json`
- Create: `packages/agent-contracts/tsconfig.json`
- Create: `packages/agent-contracts/jest.config.js`
- Create: `packages/agent-contracts/src/types.ts`
- Create: `packages/agent-contracts/src/registry.ts`
- Create: `packages/agent-contracts/src/registry.spec.ts`
- Create: `packages/agent-contracts/src/seed.ts`
- Create: `packages/agent-contracts/src/seed.spec.ts`
- Create: `packages/agent-contracts/src/index.ts`

**Interfaces:**
- Consumes: `tsconfig.base.json` (Task 1)
- Produces: `AgentKey` (union of 27 string literals), `Department`, `TaskStatus`, `AgentDefinition`, `Task`, `Approval` types; `AGENT_REGISTRY: AgentDefinition[]` (27 entries); `buildAgentRegistrySeedSql(): string` — all exported from `@saxi-os/agent-contracts`. Every later task that touches agents imports from here.

- [ ] **Step 1: Create `packages/agent-contracts/package.json`**

```json
{
  "name": "@saxi-os/agent-contracts",
  "version": "0.1.0",
  "private": true,
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "jest"
  },
  "devDependencies": {
    "@types/jest": "^29.5.12",
    "@types/node": "^24.0.0",
    "jest": "^29.7.0",
    "ts-jest": "^29.2.5",
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `packages/agent-contracts/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.spec.ts"]
}
```

- [ ] **Step 3: Create `packages/agent-contracts/jest.config.js`**

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
};
```

- [ ] **Step 4: Create `packages/agent-contracts/src/types.ts`**

```typescript
export type Department =
  | 'core'
  | 'sales'
  | 'marketing'
  | 'finance'
  | 'development'
  | 'operations'
  | 'analytics';

export type TaskStatus =
  | 'queued'
  | 'running'
  | 'needs_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AgentKey =
  | 'operations-director'
  | 'project-manager'
  | 'business-analyst'
  | 'sales'
  | 'customer-success'
  | 'developer-coordinator'
  | 'qa'
  | 'testing'
  | 'finance'
  | 'marketing'
  | 'social-media'
  | 'content-creator'
  | 'brand-guardian'
  | 'website'
  | 'customer-portal'
  | 'analytics'
  | 'support'
  | 'knowledge-base'
  | 'document-manager'
  | 'devops'
  | 'security'
  | 'research'
  | 'data-analyst'
  | 'ui-ux-review'
  | 'code-review'
  | 'seo'
  | 'ai-trainer';

export interface AgentDefinition {
  key: AgentKey;
  name: string;
  department: Department;
  description: string;
  capabilities: string[];
}

export interface Task {
  id: string;
  agentKey: AgentKey;
  projectId: string | null;
  type: string;
  payload: Record<string, unknown>;
  status: TaskStatus;
  priority: number;
  result: Record<string, unknown> | null;
  error: string | null;
  requestedBy: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface Approval {
  id: string;
  taskId: string;
  agentKey: AgentKey;
  title: string;
  summary: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  notifyChannel: 'dashboard' | 'whatsapp' | 'email';
  createdAt: string;
}
```

- [ ] **Step 5: Create `packages/agent-contracts/src/registry.ts`**

```typescript
import { AgentDefinition } from './types';

export const AGENT_REGISTRY: AgentDefinition[] = [
  {
    key: 'operations-director',
    name: 'Operations Director',
    department: 'core',
    description: 'Routes tasks between agents, owns the permission table, resolves approvals.',
    capabilities: ['route_task', 'resolve_approval', 'audit_permissions'],
  },
  {
    key: 'project-manager',
    name: 'Project Manager Agent',
    department: 'development',
    description: 'Creates projects, assigns tasks, tracks progress and milestones.',
    capabilities: ['create_project', 'assign_task', 'track_milestone', 'update_progress'],
  },
  {
    key: 'business-analyst',
    name: 'Business Analyst Agent',
    department: 'sales',
    description: 'Interviews customers and produces BRD/SRS/user stories.',
    capabilities: ['run_requirements_interview', 'create_brd', 'create_srs', 'create_user_stories'],
  },
  {
    key: 'sales',
    name: 'Sales Agent',
    department: 'sales',
    description: 'Handles leads, negotiates, creates quotations.',
    capabilities: ['handle_lead', 'negotiate', 'create_quotation'],
  },
  {
    key: 'customer-success',
    name: 'Customer Success Agent',
    department: 'sales',
    description: 'Answers customers, tracks satisfaction, schedules follow-ups.',
    capabilities: ['answer_customer', 'track_satisfaction', 'schedule_followup'],
  },
  {
    key: 'developer-coordinator',
    name: 'Developer Coordinator',
    department: 'development',
    description: 'Creates development briefs and sends specifications to Claude Code.',
    capabilities: ['create_development_brief', 'send_spec_to_claude_code'],
  },
  {
    key: 'qa',
    name: 'QA Agent',
    department: 'development',
    description: 'Checks requirements, verifies features, rejects incomplete work.',
    capabilities: ['verify_requirements', 'reject_incomplete_work'],
  },
  {
    key: 'testing',
    name: 'Testing Agent',
    department: 'development',
    description: 'Runs unit, integration, Playwright, accessibility, performance, security, SEO, and regression tests.',
    capabilities: [
      'run_unit_tests',
      'run_integration_tests',
      'run_playwright',
      'run_accessibility_audit',
      'run_performance_audit',
      'run_security_scan',
      'run_seo_audit',
      'run_regression_suite',
    ],
  },
  {
    key: 'finance',
    name: 'Finance Agent',
    department: 'finance',
    description: 'Invoices, receipts, profit, expenses, forecasting.',
    capabilities: ['create_invoice', 'create_receipt', 'create_payment_plan', 'track_expenses', 'generate_forecast'],
  },
  {
    key: 'marketing',
    name: 'Marketing Agent',
    department: 'marketing',
    description: 'Creates posts, blogs, ads, email campaigns, hooks, captions, video scripts.',
    capabilities: [
      'create_post',
      'create_blog',
      'create_ad',
      'create_email_campaign',
      'create_hook',
      'create_caption',
      'create_video_script',
    ],
  },
  {
    key: 'social-media',
    name: 'Social Media Agent',
    department: 'marketing',
    description: 'Publishes to Facebook, WhatsApp, Instagram, LinkedIn, TikTok, Pinterest, YouTube.',
    capabilities: [
      'post_facebook',
      'post_whatsapp',
      'post_instagram',
      'post_linkedin',
      'post_tiktok',
      'post_pinterest',
      'post_youtube',
    ],
  },
  {
    key: 'content-creator',
    name: 'Content Creator Agent',
    department: 'marketing',
    description: 'Produces images, videos, music, voiceovers, flyers, posters, brochures, thumbnails.',
    capabilities: [
      'generate_image',
      'generate_video',
      'generate_music',
      'generate_voiceover',
      'generate_flyer',
      'generate_poster',
      'generate_brochure',
      'generate_thumbnail',
    ],
  },
  {
    key: 'brand-guardian',
    name: 'Brand Guardian Agent',
    department: 'marketing',
    description: 'Checks logo, fonts, colours, grammar, and brand voice consistency.',
    capabilities: ['check_logo_usage', 'check_fonts', 'check_colours', 'check_grammar', 'check_brand_voice'],
  },
  {
    key: 'website',
    name: 'Website Agent',
    department: 'operations',
    description: 'Updates portfolio, services, testimonials, pricing, blog, hosting.',
    capabilities: ['update_portfolio', 'update_services', 'update_testimonials', 'update_pricing', 'update_blog'],
  },
  {
    key: 'customer-portal',
    name: 'Customer Portal Agent',
    department: 'operations',
    description: 'Creates secure per-project portals, QR tracking, downloads.',
    capabilities: ['provision_portal', 'generate_qr_code', 'track_downloads'],
  },
  {
    key: 'analytics',
    name: 'Analytics Agent',
    department: 'analytics',
    description: 'Business intelligence: revenue, growth, lead conversion, SEO, traffic.',
    capabilities: ['report_revenue', 'report_growth', 'report_lead_conversion', 'report_seo', 'report_traffic'],
  },
  {
    key: 'support',
    name: 'Support Agent',
    department: 'operations',
    description: 'Handles email, WhatsApp, Messenger, and website chat.',
    capabilities: ['handle_email', 'handle_whatsapp', 'handle_messenger', 'handle_website_chat'],
  },
  {
    key: 'knowledge-base',
    name: 'Knowledge Base Agent',
    department: 'operations',
    description: 'Stores company policies, services, pricing, templates, FAQs, contracts.',
    capabilities: [
      'store_policy',
      'store_service_info',
      'store_pricing',
      'store_template',
      'store_faq',
      'store_contract',
    ],
  },
  {
    key: 'document-manager',
    name: 'Document Manager Agent',
    department: 'operations',
    description: 'Google Drive folder organization, OCR, search, duplicate detection, version control.',
    capabilities: ['organize_drive_folder', 'run_ocr', 'search_documents', 'detect_duplicates', 'version_document'],
  },
  {
    key: 'devops',
    name: 'DevOps Agent',
    department: 'development',
    description: 'GitHub, Docker, Vercel, deployments, rollback, monitoring.',
    capabilities: ['push_github', 'build_docker_image', 'deploy_vercel', 'rollback_deployment', 'monitor_uptime'],
  },
  {
    key: 'security',
    name: 'Security Agent',
    department: 'operations',
    description: 'Secrets, permissions, audit logs, threat detection.',
    capabilities: ['scan_secrets', 'audit_permissions', 'review_audit_log', 'detect_threat'],
  },
  {
    key: 'research',
    name: 'Research Agent',
    department: 'analytics',
    description: 'Competitor research, pricing research, trend analysis, technology research.',
    capabilities: ['research_competitor', 'research_pricing', 'research_trend', 'research_technology'],
  },
  {
    key: 'data-analyst',
    name: 'Data Analyst Agent',
    department: 'analytics',
    description: 'Customer behaviour, revenue, website analytics, marketing performance, funnels, LTV, forecasting, BI dashboards.',
    capabilities: [
      'analyse_customer_behaviour',
      'analyse_revenue',
      'analyse_website_traffic',
      'analyse_marketing_performance',
      'analyse_conversion_funnel',
      'calculate_ltv',
      'generate_forecast',
    ],
  },
  {
    key: 'ui-ux-review',
    name: 'UI/UX Review Agent',
    department: 'development',
    description: 'Checks accessibility, spacing, typography, contrast, animations, responsiveness, design consistency.',
    capabilities: ['audit_accessibility', 'audit_spacing', 'audit_typography', 'audit_contrast', 'audit_responsiveness'],
  },
  {
    key: 'code-review',
    name: 'Code Review Agent',
    department: 'development',
    description: 'Reviews every pull request: architecture, naming, complexity, performance, security, documentation, compliance.',
    capabilities: [
      'review_architecture',
      'review_naming',
      'review_complexity',
      'review_performance',
      'review_security',
      'review_documentation',
    ],
  },
  {
    key: 'seo',
    name: 'SEO Agent',
    department: 'marketing',
    description: 'Optimises metadata, structured data, keywords, performance, sitemap, robots.',
    capabilities: ['optimise_metadata', 'optimise_structured_data', 'optimise_keywords', 'update_sitemap', 'update_robots'],
  },
  {
    key: 'ai-trainer',
    name: 'AI Trainer Agent',
    department: 'analytics',
    description: "Learns from owner decisions; improves quotations, responses, pricing, automation.",
    capabilities: [
      'learn_from_decision',
      'improve_quotation_model',
      'improve_pricing_model',
      'improve_response_model',
    ],
  },
];
```

- [ ] **Step 6: Write `packages/agent-contracts/src/registry.spec.ts`**

```typescript
import { AGENT_REGISTRY } from './registry';

describe('AGENT_REGISTRY', () => {
  it('has exactly 27 agents including operations-director', () => {
    expect(AGENT_REGISTRY).toHaveLength(27);
  });

  it('has unique keys', () => {
    const keys = AGENT_REGISTRY.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('includes operations-director in the core department', () => {
    const director = AGENT_REGISTRY.find((a) => a.key === 'operations-director');
    expect(director?.department).toBe('core');
  });

  it('every agent has at least one capability', () => {
    for (const agent of AGENT_REGISTRY) {
      expect(agent.capabilities.length).toBeGreaterThan(0);
    }
  });

  it('every agent has unique capability strings', () => {
    for (const agent of AGENT_REGISTRY) {
      expect(new Set(agent.capabilities).size).toBe(agent.capabilities.length);
    }
  });

  it('only uses the seven documented departments', () => {
    const validDepartments = new Set([
      'core',
      'sales',
      'marketing',
      'finance',
      'development',
      'operations',
      'analytics',
    ]);
    for (const agent of AGENT_REGISTRY) {
      expect(validDepartments.has(agent.department)).toBe(true);
    }
  });
});
```

- [ ] **Step 7: Run the registry test to confirm it passes**

Run: `cd packages/agent-contracts && npx jest registry.spec.ts`
Expected: `Tests: 6 passed, 6 total`

- [ ] **Step 8: Create `packages/agent-contracts/src/seed.ts`**

```typescript
import { AGENT_REGISTRY } from './registry';

export function buildAgentRegistrySeedSql(): string {
  const rows = AGENT_REGISTRY.map((agent) => {
    const name = agent.name.replace(/'/g, "''");
    const description = agent.description.replace(/'/g, "''");
    const capabilities = JSON.stringify(agent.capabilities).replace(/'/g, "''");
    return `('${agent.key}', '${name}', '${agent.department}', '${description}', '${capabilities}'::jsonb, 'active')`;
  });

  return [
    'insert into agents.agent_registry (key, name, department, description, capabilities, status) values',
    rows.join(',\n'),
    'on conflict (key) do update set',
    '  name = excluded.name,',
    '  department = excluded.department,',
    '  description = excluded.description,',
    '  capabilities = excluded.capabilities,',
    '  status = excluded.status;',
  ].join('\n');
}
```

- [ ] **Step 9: Write `packages/agent-contracts/src/seed.spec.ts`**

```typescript
import { buildAgentRegistrySeedSql } from './seed';
import { AGENT_REGISTRY } from './registry';

describe('buildAgentRegistrySeedSql', () => {
  it('starts with the expected insert statement', () => {
    expect(buildAgentRegistrySeedSql().startsWith('insert into agents.agent_registry')).toBe(true);
  });

  it('includes a row for every registered agent', () => {
    const sql = buildAgentRegistrySeedSql();
    for (const agent of AGENT_REGISTRY) {
      expect(sql).toContain(`('${agent.key}',`);
    }
  });

  it('ends with an on-conflict upsert clause', () => {
    expect(buildAgentRegistrySeedSql().trim().endsWith('status = excluded.status;')).toBe(true);
  });
});
```

- [ ] **Step 10: Run seed test to confirm it passes**

Run: `cd packages/agent-contracts && npx jest seed.spec.ts`
Expected: `Tests: 3 passed, 3 total`

- [ ] **Step 11: Create `packages/agent-contracts/src/index.ts`**

```typescript
export * from './types';
export * from './registry';
export * from './seed';
```

- [ ] **Step 12: Install and build**

Run (from repo root): `npm install && npm run build --workspace=packages/agent-contracts`
Expected: exit code 0; `packages/agent-contracts/dist/index.js` and `.d.ts` files exist.

- [ ] **Step 13: Run full package test suite**

Run: `cd packages/agent-contracts && npx jest`
Expected: `Tests: 9 passed, 9 total`

- [ ] **Step 14: Commit**

```bash
git add packages/agent-contracts package-lock.json
git commit -m "Add agent-contracts package: shared types and the 27-agent registry"
```

---

### Task 3: Shared package — `ai-gateway`

**Files:**
- Create: `packages/ai-gateway/package.json`
- Create: `packages/ai-gateway/tsconfig.json`
- Create: `packages/ai-gateway/jest.config.js`
- Create: `packages/ai-gateway/src/router.ts`
- Create: `packages/ai-gateway/src/router.spec.ts`
- Create: `packages/ai-gateway/src/client.ts`
- Create: `packages/ai-gateway/src/client.spec.ts`
- Create: `packages/ai-gateway/src/index.ts`

**Interfaces:**
- Consumes: nothing from other workspace packages (pure/standalone).
- Produces: `routeTask(input: RouteTaskInput): ModelChoice`, `TaskCategory`, `ModelChoice`, `AiGatewayClient` interface, `NotImplementedAiGatewayClient` — exported from `@saxi-os/ai-gateway`, to be wired into real agent handlers starting Phase 1.

- [ ] **Step 1: Create `packages/ai-gateway/package.json`**

```json
{
  "name": "@saxi-os/ai-gateway",
  "version": "0.1.0",
  "private": true,
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "jest"
  },
  "devDependencies": {
    "@types/jest": "^29.5.12",
    "@types/node": "^24.0.0",
    "jest": "^29.7.0",
    "ts-jest": "^29.2.5",
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `packages/ai-gateway/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.spec.ts"]
}
```

- [ ] **Step 3: Create `packages/ai-gateway/jest.config.js`**

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
};
```

- [ ] **Step 4: Write the failing test for routing — `packages/ai-gateway/src/router.spec.ts`**

```typescript
import { routeTask } from './router';

describe('routeTask', () => {
  it('routes conversation tasks to llama on ollama', () => {
    expect(routeTask({ category: 'conversation' })).toEqual({
      provider: 'ollama',
      model: 'llama3.3',
      requiresApproval: false,
    });
  });

  it('routes code reasoning tasks to qwen coder', () => {
    expect(routeTask({ category: 'code_reasoning' })).toMatchObject({
      provider: 'ollama',
      model: 'qwen2.5-coder',
    });
  });

  it('routes structured extraction tasks to deepseek', () => {
    expect(routeTask({ category: 'structured_extraction' })).toMatchObject({
      provider: 'ollama',
      model: 'deepseek-coder',
    });
  });

  it('routes voice transcription to whisper regardless of complexity', () => {
    expect(routeTask({ category: 'voice_transcription', complexity: 'high' })).toMatchObject({
      model: 'whisper',
    });
  });

  it('routes voice synthesis to piper', () => {
    expect(routeTask({ category: 'voice_synthesis' })).toMatchObject({ model: 'piper' });
  });

  it('escalates high-complexity tasks to openrouter and requires approval', () => {
    const choice = routeTask({ category: 'conversation', complexity: 'high' });
    expect(choice.provider).toBe('openrouter');
    expect(choice.requiresApproval).toBe(true);
  });

  it('escalates to openrouter after 2 or more local failures even at normal complexity', () => {
    const choice = routeTask({ category: 'structured_extraction', localFailureCount: 2 });
    expect(choice.provider).toBe('openrouter');
  });

  it('does not escalate after only 1 local failure', () => {
    const choice = routeTask({ category: 'structured_extraction', localFailureCount: 1 });
    expect(choice.provider).toBe('ollama');
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd packages/ai-gateway && npx jest router.spec.ts`
Expected: FAIL — `Cannot find module './router'`

- [ ] **Step 6: Create `packages/ai-gateway/src/router.ts`**

```typescript
export type ModelProvider = 'ollama' | 'openrouter';

export type TaskCategory =
  | 'conversation'
  | 'code_reasoning'
  | 'structured_extraction'
  | 'voice_transcription'
  | 'voice_synthesis';

export interface ModelChoice {
  provider: ModelProvider;
  model: string;
  requiresApproval: boolean;
}

export interface RouteTaskInput {
  category: TaskCategory;
  complexity?: 'normal' | 'high';
  localFailureCount?: number;
}

type LocalCategory = 'conversation' | 'code_reasoning' | 'structured_extraction';

const LOCAL_ROUTING_TABLE: Record<LocalCategory, ModelChoice> = {
  conversation: { provider: 'ollama', model: 'llama3.3', requiresApproval: false },
  code_reasoning: { provider: 'ollama', model: 'qwen2.5-coder', requiresApproval: false },
  structured_extraction: { provider: 'ollama', model: 'deepseek-coder', requiresApproval: false },
};

export function routeTask(input: RouteTaskInput): ModelChoice {
  if (input.category === 'voice_transcription') {
    return { provider: 'ollama', model: 'whisper', requiresApproval: false };
  }
  if (input.category === 'voice_synthesis') {
    return { provider: 'ollama', model: 'piper', requiresApproval: false };
  }

  const shouldEscalate =
    input.complexity === 'high' || (input.localFailureCount ?? 0) >= 2;

  if (shouldEscalate) {
    return { provider: 'openrouter', model: 'openrouter/auto', requiresApproval: true };
  }

  return LOCAL_ROUTING_TABLE[input.category];
}
```

- [ ] **Step 7: Run test to verify it passes**

Run: `cd packages/ai-gateway && npx jest router.spec.ts`
Expected: `Tests: 8 passed, 8 total`

- [ ] **Step 8: Write the failing test for the client — `packages/ai-gateway/src/client.spec.ts`**

```typescript
import { NotImplementedAiGatewayClient } from './client';

describe('NotImplementedAiGatewayClient', () => {
  it('throws a Phase 1 message when asked to generate', async () => {
    const client = new NotImplementedAiGatewayClient();
    await expect(
      client.generate({ category: 'conversation', prompt: 'hello' }),
    ).rejects.toThrow(/Phase 1/);
  });
});
```

- [ ] **Step 9: Run test to verify it fails**

Run: `cd packages/ai-gateway && npx jest client.spec.ts`
Expected: FAIL — `Cannot find module './client'`

- [ ] **Step 10: Create `packages/ai-gateway/src/client.ts`**

```typescript
import { TaskCategory, ModelProvider } from './router';

export interface GenerateInput {
  category: TaskCategory;
  prompt: string;
  complexity?: 'normal' | 'high';
}

export interface GenerateResult {
  text: string;
  model: string;
  provider: ModelProvider;
}

export interface AiGatewayClient {
  generate(input: GenerateInput): Promise<GenerateResult>;
}

export class NotImplementedAiGatewayClient implements AiGatewayClient {
  async generate(): Promise<GenerateResult> {
    throw new Error(
      'AI Gateway is not wired to a live model runtime yet — this lands in Phase 1 (Ollama/OpenRouter HTTP wiring).',
    );
  }
}
```

- [ ] **Step 11: Run test to verify it passes**

Run: `cd packages/ai-gateway && npx jest client.spec.ts`
Expected: `Tests: 1 passed, 1 total`

- [ ] **Step 12: Create `packages/ai-gateway/src/index.ts`**

```typescript
export * from './router';
export * from './client';
```

- [ ] **Step 13: Install and build**

Run (from repo root): `npm install && npm run build --workspace=packages/ai-gateway`
Expected: exit code 0.

- [ ] **Step 14: Run full package test suite**

Run: `cd packages/ai-gateway && npx jest`
Expected: `Tests: 9 passed, 9 total`

- [ ] **Step 15: Commit**

```bash
git add packages/ai-gateway package-lock.json
git commit -m "Add ai-gateway package: model routing logic and typed client interface"
```

---

### Task 4: `apps/api` — NestJS skeleton + health endpoint

**Files:**
- Create: `apps/api/package.json`
- Create: `apps/api/tsconfig.json`
- Create: `apps/api/jest.config.js`
- Create: `apps/api/src/main.ts`
- Create: `apps/api/src/app.module.ts`
- Create: `apps/api/src/health/health.controller.ts`
- Create: `apps/api/src/health/health.controller.spec.ts`

**Interfaces:**
- Consumes: nothing yet from workspace packages.
- Produces: `AppModule` (root Nest module later tasks add imports to), `HealthController` at `GET /health`.

- [ ] **Step 1: Create `apps/api/package.json`**

```json
{
  "name": "@saxi-os/api",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "start": "node dist/main.js",
    "start:dev": "ts-node-dev --respawn src/main.ts",
    "test": "jest"
  },
  "dependencies": {
    "@nestjs/common": "^10.4.15",
    "@nestjs/core": "^10.4.15",
    "@nestjs/platform-express": "^10.4.15",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/testing": "^10.4.15",
    "@types/express": "^4.17.21",
    "@types/jest": "^29.5.12",
    "@types/node": "^24.0.0",
    "jest": "^29.7.0",
    "ts-jest": "^29.2.5",
    "ts-node-dev": "^2.0.0",
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `apps/api/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.spec.ts"]
}
```

- [ ] **Step 3: Create `apps/api/jest.config.js`**

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  setupFiles: ['reflect-metadata'],
};
```

- [ ] **Step 4: Write the failing test — `apps/api/src/health/health.controller.spec.ts`**

```typescript
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns status ok', () => {
    expect(controller.check().status).toBe('ok');
  });

  it('returns a valid ISO timestamp', () => {
    const { timestamp } = controller.check();
    expect(() => new Date(timestamp).toISOString()).not.toThrow();
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `cd apps/api && npx jest health.controller.spec.ts`
Expected: FAIL — `Cannot find module './health.controller'`

- [ ] **Step 6: Create `apps/api/src/health/health.controller.ts`**

```typescript
import { Controller, Get } from '@nestjs/common';

interface HealthResponse {
  status: 'ok';
  timestamp: string;
}

@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
```

- [ ] **Step 7: Run test to verify it passes**

Run: `cd apps/api && npx jest health.controller.spec.ts`
Expected: `Tests: 2 passed, 2 total`

- [ ] **Step 8: Create `apps/api/src/app.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';

@Module({
  controllers: [HealthController],
})
export class AppModule {}
```

- [ ] **Step 9: Create `apps/api/src/main.ts`**

```typescript
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ?? 3001);
}

bootstrap();
```

- [ ] **Step 10: Install and typecheck**

Run (from repo root): `npm install && npx tsc -p apps/api/tsconfig.json --noEmit`
Expected: exit code 0, no type errors.

- [ ] **Step 11: Run full app test suite**

Run: `cd apps/api && npx jest`
Expected: `Tests: 2 passed, 2 total`

- [ ] **Step 12: Commit**

```bash
git add apps/api package-lock.json
git commit -m "Add apps/api NestJS skeleton with health endpoint"
```

---

### Task 5: `infra/postgres` — full DDL + ephemeral validation

**Files:**
- Create: `infra/postgres/init.sql`

**Interfaces:**
- Consumes: nothing.
- Produces: the authoritative schema (6 Postgres schemas) that `infra/docker-compose.yml` (Task 10) mounts into the `postgres` service's init directory, and that Task 6's Drizzle bindings for the `agents` schema must exactly match column-for-column.

- [ ] **Step 1: Create `infra/postgres/init.sql`**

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

- [ ] **Step 2: Validate the DDL applies cleanly using an ephemeral, self-destroying Postgres container**

This does not start SAXI OS's real Postgres service — it's a throwaway container used only to confirm the SQL is syntactically and referentially valid, then immediately removed.

Run:
```bash
docker run --rm --name saxi-ddl-check \
  -e POSTGRES_PASSWORD=verify \
  -v "$(pwd)/infra/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro" \
  -d pgvector/pgvector:pg16
sleep 5
docker exec saxi-ddl-check pg_isready -U postgres
docker logs saxi-ddl-check 2>&1 | grep -i "error" && echo "DDL ERRORS FOUND" || echo "DDL APPLIED CLEANLY"
docker stop saxi-ddl-check
```

Expected: `pg_isready` reports `accepting connections`; the grep line prints `DDL APPLIED CLEANLY` (no "error" lines in the init logs — Postgres logs each `CREATE`/`INSERT` statement it runs from the init script, but not "error" unless one occurred).

- [ ] **Step 3: Commit**

```bash
git add infra/postgres/init.sql
git commit -m "Add full Postgres DDL for SAXI OS (core, commerce, agents, knowledge, content, analytics)"
```

---

### Task 6: `apps/api` — Drizzle bindings for the `agents` schema

**Files:**
- Create: `apps/api/src/db/schema/agents.ts`
- Create: `apps/api/src/db/schema/agents.spec.ts`
- Create: `apps/api/src/db/client.ts`

**Interfaces:**
- Consumes: `infra/postgres/init.sql` (Task 5) — column names/types must match exactly.
- Produces: `agentRegistry`, `tasks`, `approvals`, `permissions` Drizzle table objects and `createDbClient(connectionString: string)` — used starting Phase 1 when a `DrizzleTasksRepository`/`DrizzleApprovalsRepository` replace the in-memory ones built in Tasks 7–8. Not consumed by Phase 0 code yet (Phase 0's controllers use the in-memory repositories); this task exists so the spec's ORM decision (§2) has real, tested bindings ready.

- [ ] **Step 1: Add Drizzle dependencies to `apps/api/package.json`**

Add to `dependencies`:
```json
"drizzle-orm": "^0.36.4",
"pg": "^8.13.1"
```

Add to `devDependencies`:
```json
"@types/pg": "^8.11.10",
"drizzle-kit": "^0.28.1"
```

- [ ] **Step 2: Write the failing test — `apps/api/src/db/schema/agents.spec.ts`**

```typescript
import { getTableConfig } from 'drizzle-orm/pg-core';
import { agentRegistry, tasks, approvals, permissions } from './agents';

describe('agents schema bindings', () => {
  it('agent_registry table matches init.sql column names', () => {
    const config = getTableConfig(agentRegistry);
    expect(config.name).toBe('agent_registry');
    expect(config.schema).toBe('agents');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['key', 'name', 'department', 'description', 'capabilities', 'status', 'health_endpoint', 'created_at']),
    );
  });

  it('tasks table matches init.sql column names', () => {
    const config = getTableConfig(tasks);
    expect(config.name).toBe('tasks');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'agent_key', 'project_id', 'type', 'payload', 'status', 'priority', 'result', 'error', 'requested_by']),
    );
  });

  it('approvals table matches init.sql column names', () => {
    const config = getTableConfig(approvals);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'task_id', 'agent_key', 'title', 'status', 'notify_channel']),
    );
  });

  it('permissions table matches init.sql column names', () => {
    const config = getTableConfig(permissions);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['agent_key', 'allowed_action', 'target_agent_key']),
    );
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd apps/api && npx jest db/schema/agents.spec.ts`
Expected: FAIL — `Cannot find module './agents'`

- [ ] **Step 4: Create `apps/api/src/db/schema/agents.ts`**

```typescript
import { pgSchema, uuid, text, integer, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const agentsSchema = pgSchema('agents');

export const agentRegistry = agentsSchema.table('agent_registry', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  department: text('department').notNull(),
  description: text('description'),
  capabilities: jsonb('capabilities').notNull().default(sql`'[]'::jsonb`),
  status: text('status').notNull().default('active'),
  healthEndpoint: text('health_endpoint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = agentsSchema.table('tasks', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  projectId: uuid('project_id'),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  status: text('status').notNull().default('queued'),
  priority: integer('priority').notNull().default(5),
  result: jsonb('result'),
  error: text('error'),
  requestedBy: text('requested_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

export const approvals = agentsSchema.table('approvals', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  taskId: uuid('task_id').notNull().references(() => tasks.id),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  title: text('title').notNull(),
  summary: text('summary'),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  status: text('status').notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decisionNote: text('decision_note'),
  notifyChannel: text('notify_channel').notNull().default('dashboard'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const permissions = agentsSchema.table('permissions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  allowedAction: text('allowed_action').notNull(),
  targetAgentKey: text('target_agent_key').references(() => agentRegistry.key),
});
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd apps/api && npx jest db/schema/agents.spec.ts`
Expected: `Tests: 4 passed, 4 total`

- [ ] **Step 6: Create `apps/api/src/db/client.ts`**

```typescript
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as agentsSchema from './schema/agents';

export function createDbClient(connectionString: string) {
  const pool = new Pool({ connectionString });
  return drizzle(pool, { schema: { ...agentsSchema } });
}
```

- [ ] **Step 7: Install and typecheck**

Run (from repo root): `npm install && npx tsc -p apps/api/tsconfig.json --noEmit`
Expected: exit code 0.

- [ ] **Step 8: Commit**

```bash
git add apps/api package-lock.json
git commit -m "Add Drizzle bindings for the agents schema (typed access, not the migration source)"
```

---

### Task 7: `apps/api` — Agent Gateway (generic tasks API)

**Files:**
- Create: `apps/api/src/agents/tasks.repository.ts`
- Create: `apps/api/src/agents/in-memory-tasks.repository.ts`
- Create: `apps/api/src/agents/tasks.service.ts`
- Create: `apps/api/src/agents/agents.controller.ts`
- Create: `apps/api/src/agents/agents.controller.spec.ts`
- Create: `apps/api/src/agents/agents.module.ts`
- Modify: `apps/api/src/app.module.ts`

**Interfaces:**
- Consumes: `AGENT_REGISTRY`, `AgentKey`, `Task`, `TaskStatus` from `@saxi-os/agent-contracts` (Task 2).
- Produces: `TasksService` (exported from `AgentsModule` for Task 8 to inject), implementing `createTask`, `getTask`, `listTasks`, `getCapabilities`, `updateStatus` — this is the exact surface Task 8's `DirectorService` calls.

- [ ] **Step 1: Add the workspace dependency to `apps/api/package.json`**

Add to `dependencies`:
```json
"@saxi-os/agent-contracts": "*"
```

- [ ] **Step 2: Install to link the workspace package**

Run (from repo root): `npm install`
Expected: exit code 0; `apps/api/node_modules/@saxi-os/agent-contracts` is a symlink into `packages/agent-contracts`.

- [ ] **Step 3: Rebuild agent-contracts to ensure `dist/` is current**

Run: `npm run build --workspace=packages/agent-contracts`
Expected: exit code 0.

- [ ] **Step 4: Create `apps/api/src/agents/tasks.repository.ts`**

```typescript
import { AgentKey, Task, TaskStatus } from '@saxi-os/agent-contracts';

export interface CreateTaskInput {
  agentKey: AgentKey;
  type: string;
  payload?: Record<string, unknown>;
  priority?: number;
  projectId?: string | null;
  requestedBy: string;
}

export interface TasksRepository {
  create(input: CreateTaskInput): Promise<Task>;
  findById(id: string): Promise<Task | null>;
  findByAgent(agentKey: AgentKey, status?: TaskStatus): Promise<Task[]>;
  updateStatus(
    id: string,
    status: TaskStatus,
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task>;
}

export const TASKS_REPOSITORY = Symbol('TASKS_REPOSITORY');
```

- [ ] **Step 5: Create `apps/api/src/agents/in-memory-tasks.repository.ts`**

```typescript
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Task } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TasksRepository } from './tasks.repository';

@Injectable()
export class InMemoryTasksRepository implements TasksRepository {
  private readonly tasks = new Map<string, Task>();

  async create(input: CreateTaskInput): Promise<Task> {
    const now = new Date().toISOString();
    const task: Task = {
      id: randomUUID(),
      agentKey: input.agentKey,
      projectId: input.projectId ?? null,
      type: input.type,
      payload: input.payload ?? {},
      status: 'queued',
      priority: input.priority ?? 5,
      result: null,
      error: null,
      requestedBy: input.requestedBy,
      createdAt: now,
      startedAt: null,
      completedAt: null,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  async findById(id: string): Promise<Task | null> {
    return this.tasks.get(id) ?? null;
  }

  async findByAgent(agentKey: Task['agentKey'], status?: Task['status']): Promise<Task[]> {
    return [...this.tasks.values()].filter(
      (t) => t.agentKey === agentKey && (status ? t.status === status : true),
    );
  }

  async updateStatus(
    id: string,
    status: Task['status'],
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task> {
    const existing = this.tasks.get(id);
    if (!existing) {
      throw new Error(`Task ${id} not found`);
    }
    const updated: Task = { ...existing, status, ...patch };
    this.tasks.set(id, updated);
    return updated;
  }
}
```

- [ ] **Step 6: Create `apps/api/src/agents/tasks.service.ts`**

```typescript
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AGENT_REGISTRY, AgentKey, Task, TaskStatus } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TASKS_REPOSITORY, TasksRepository } from './tasks.repository';

@Injectable()
export class TasksService {
  constructor(@Inject(TASKS_REPOSITORY) private readonly repo: TasksRepository) {}

  private assertAgentExists(agentKey: AgentKey) {
    const agent = AGENT_REGISTRY.find((a) => a.key === agentKey);
    if (!agent) {
      throw new NotFoundException(`Unknown agent: ${agentKey}`);
    }
    return agent;
  }

  async createTask(input: CreateTaskInput): Promise<Task> {
    this.assertAgentExists(input.agentKey);
    return this.repo.create(input);
  }

  async getTask(agentKey: AgentKey, id: string): Promise<Task> {
    this.assertAgentExists(agentKey);
    const task = await this.repo.findById(id);
    if (!task || task.agentKey !== agentKey) {
      throw new NotFoundException(`Task ${id} not found for agent ${agentKey}`);
    }
    return task;
  }

  async listTasks(agentKey: AgentKey, status?: TaskStatus): Promise<Task[]> {
    this.assertAgentExists(agentKey);
    return this.repo.findByAgent(agentKey, status);
  }

  async getCapabilities(agentKey: AgentKey): Promise<string[]> {
    return this.assertAgentExists(agentKey).capabilities;
  }

  async updateStatus(
    id: string,
    status: TaskStatus,
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task> {
    return this.repo.updateStatus(id, status, patch);
  }
}
```

- [ ] **Step 7: Create `apps/api/src/agents/agents.controller.ts`**

```typescript
import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AgentKey, TaskStatus } from '@saxi-os/agent-contracts';
import { TasksService } from './tasks.service';

interface CreateTaskBody {
  type: string;
  payload?: Record<string, unknown>;
  priority?: number;
  projectId?: string;
}

@Controller('agents/:agentKey')
export class AgentsController {
  constructor(private readonly tasksService: TasksService) {}

  @Post('tasks')
  async createTask(@Param('agentKey') agentKey: AgentKey, @Body() body: CreateTaskBody) {
    if (!body?.type) {
      throw new BadRequestException('type is required');
    }
    const task = await this.tasksService.createTask({
      agentKey,
      type: body.type,
      payload: body.payload,
      priority: body.priority,
      projectId: body.projectId,
      requestedBy: 'owner',
    });
    return { taskId: task.id, status: task.status };
  }

  @Get('tasks/:id')
  async getTask(@Param('agentKey') agentKey: AgentKey, @Param('id') id: string) {
    return this.tasksService.getTask(agentKey, id);
  }

  @Get('tasks')
  async listTasks(@Param('agentKey') agentKey: AgentKey, @Query('status') status?: TaskStatus) {
    return this.tasksService.listTasks(agentKey, status);
  }

  @Get('health')
  async health(@Param('agentKey') agentKey: AgentKey) {
    await this.tasksService.getCapabilities(agentKey);
    return { status: 'ok', agentKey };
  }

  @Get('capabilities')
  async capabilities(@Param('agentKey') agentKey: AgentKey) {
    return { agentKey, capabilities: await this.tasksService.getCapabilities(agentKey) };
  }
}
```

- [ ] **Step 8: Create `apps/api/src/agents/agents.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { AgentsController } from './agents.controller';
import { TasksService } from './tasks.service';
import { InMemoryTasksRepository } from './in-memory-tasks.repository';
import { TASKS_REPOSITORY } from './tasks.repository';

@Module({
  controllers: [AgentsController],
  providers: [TasksService, { provide: TASKS_REPOSITORY, useClass: InMemoryTasksRepository }],
  exports: [TasksService],
})
export class AgentsModule {}
```

- [ ] **Step 9: Write the failing test — `apps/api/src/agents/agents.controller.spec.ts`**

```typescript
import { Test } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AgentsModule } from './agents.module';
import { AgentsController } from './agents.controller';

describe('AgentsController', () => {
  let controller: AgentsController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule] }).compile();
    controller = moduleRef.get(AgentsController);
  });

  it('creates a task for a known agent', async () => {
    const result = await controller.createTask('finance', { type: 'create_invoice' });
    expect(result.status).toBe('queued');
    expect(result.taskId).toBeDefined();
  });

  it('rejects a task with no type', async () => {
    await expect(controller.createTask('finance', { type: '' })).rejects.toThrow(BadRequestException);
  });

  it('rejects a task for an unknown agent', async () => {
    await expect(controller.createTask('not-a-real-agent' as any, { type: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('fetches a created task by id', async () => {
    const created = await controller.createTask('finance', { type: 'create_invoice' });
    const fetched = await controller.getTask('finance', created.taskId);
    expect(fetched.id).toBe(created.taskId);
  });

  it('returns capabilities for a known agent', async () => {
    const result = await controller.capabilities('finance');
    expect(result.capabilities.length).toBeGreaterThan(0);
  });

  it('lists only tasks belonging to the requested agent', async () => {
    await controller.createTask('finance', { type: 'create_invoice' });
    await controller.createTask('sales', { type: 'create_quotation' });
    const financeTasks = await controller.listTasks('finance');
    expect(financeTasks.every((t) => t.agentKey === 'finance')).toBe(true);
  });
});
```

This test is written against code created in Steps 4–8, so it is expected to fail only if those steps were skipped; run it now to confirm the happy path.

- [ ] **Step 10: Run test to verify it passes**

Run: `cd apps/api && npx jest agents.controller.spec.ts`
Expected: `Tests: 6 passed, 6 total`

- [ ] **Step 11: Wire `AgentsModule` into `apps/api/src/app.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { AgentsModule } from './agents/agents.module';

@Module({
  imports: [AgentsModule],
  controllers: [HealthController],
})
export class AppModule {}
```

- [ ] **Step 12: Run full app test suite**

Run: `cd apps/api && npx jest`
Expected: `Tests: 12 passed, 12 total`

- [ ] **Step 13: Commit**

```bash
git add apps/api package-lock.json
git commit -m "Add Agent Gateway: generic tasks API backed by an in-memory repository"
```

---

### Task 8: `apps/api` — Operations Director (approvals + permissions)

**Files:**
- Create: `apps/api/src/director/permissions.ts`
- Create: `apps/api/src/director/permissions.spec.ts`
- Create: `apps/api/src/director/approvals.repository.ts`
- Create: `apps/api/src/director/in-memory-approvals.repository.ts`
- Create: `apps/api/src/director/director.service.ts`
- Create: `apps/api/src/director/director.service.spec.ts`
- Create: `apps/api/src/director/director.controller.ts`
- Create: `apps/api/src/director/director.module.ts`
- Modify: `apps/api/src/app.module.ts`

**Interfaces:**
- Consumes: `TasksService` exported from `AgentsModule` (Task 7); `AGENT_REGISTRY`, `Approval` from `@saxi-os/agent-contracts` (Task 2).
- Produces: `DirectorService.listAgents/requestApproval/listApprovals/decide` and the `GET /director/agents`, `GET /director/approvals`, `POST /director/approvals/:id/decision` routes from spec §6 — this is the approval-gate mechanism every future agent's `needs_approval` task relies on.

- [ ] **Step 1: Write the failing test — `apps/api/src/director/permissions.spec.ts`**

```typescript
import { canDelegate } from './permissions';

describe('canDelegate', () => {
  it('always allows operations-director to delegate to any agent', () => {
    expect(canDelegate('operations-director', 'finance', [])).toBe(true);
  });

  it('denies delegation between two non-director agents by default', () => {
    expect(canDelegate('sales', 'finance', [])).toBe(false);
  });

  it('allows delegation when an explicit rule grants it', () => {
    const rules = [{ agentKey: 'sales', allowedAction: 'delegate', targetAgentKey: 'finance' }];
    expect(canDelegate('sales', 'finance', rules)).toBe(true);
  });

  it('does not let a rule for a different target leak through', () => {
    const rules = [{ agentKey: 'sales', allowedAction: 'delegate', targetAgentKey: 'marketing' }];
    expect(canDelegate('sales', 'finance', rules)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/api && npx jest permissions.spec.ts`
Expected: FAIL — `Cannot find module './permissions'`

- [ ] **Step 3: Create `apps/api/src/director/permissions.ts`**

```typescript
export interface PermissionRule {
  agentKey: string;
  allowedAction: string;
  targetAgentKey?: string;
}

export function canDelegate(fromAgentKey: string, toAgentKey: string, rules: PermissionRule[]): boolean {
  if (fromAgentKey === 'operations-director') {
    return true;
  }
  return rules.some(
    (rule) =>
      rule.agentKey === fromAgentKey &&
      rule.allowedAction === 'delegate' &&
      rule.targetAgentKey === toAgentKey,
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/api && npx jest permissions.spec.ts`
Expected: `Tests: 4 passed, 4 total`

- [ ] **Step 5: Create `apps/api/src/director/approvals.repository.ts`**

```typescript
import { Approval } from '@saxi-os/agent-contracts';

export interface CreateApprovalInput {
  taskId: string;
  agentKey: Approval['agentKey'];
  title: string;
  summary?: string;
  payload?: Record<string, unknown>;
  notifyChannel?: Approval['notifyChannel'];
}

export interface ApprovalsRepository {
  create(input: CreateApprovalInput): Promise<Approval>;
  findById(id: string): Promise<Approval | null>;
  findByStatus(status: Approval['status']): Promise<Approval[]>;
  decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval>;
}

export const APPROVALS_REPOSITORY = Symbol('APPROVALS_REPOSITORY');
```

- [ ] **Step 6: Create `apps/api/src/director/in-memory-approvals.repository.ts`**

```typescript
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Approval } from '@saxi-os/agent-contracts';
import { ApprovalsRepository, CreateApprovalInput } from './approvals.repository';

@Injectable()
export class InMemoryApprovalsRepository implements ApprovalsRepository {
  private readonly approvals = new Map<string, Approval>();

  async create(input: CreateApprovalInput): Promise<Approval> {
    const approval: Approval = {
      id: randomUUID(),
      taskId: input.taskId,
      agentKey: input.agentKey,
      title: input.title,
      summary: input.summary ?? null,
      payload: input.payload ?? {},
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      notifyChannel: input.notifyChannel ?? 'dashboard',
      createdAt: new Date().toISOString(),
    };
    this.approvals.set(approval.id, approval);
    return approval;
  }

  async findById(id: string): Promise<Approval | null> {
    return this.approvals.get(id) ?? null;
  }

  async findByStatus(status: Approval['status']): Promise<Approval[]> {
    return [...this.approvals.values()].filter((a) => a.status === status);
  }

  async decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval> {
    const existing = this.approvals.get(id);
    if (!existing) {
      throw new Error(`Approval ${id} not found`);
    }
    const updated: Approval = {
      ...existing,
      status,
      decidedAt: new Date().toISOString(),
      decisionNote: note ?? null,
    };
    this.approvals.set(id, updated);
    return updated;
  }
}
```

- [ ] **Step 7: Create `apps/api/src/director/director.service.ts`**

```typescript
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AGENT_REGISTRY } from '@saxi-os/agent-contracts';
import { TasksService } from '../agents/tasks.service';
import { APPROVALS_REPOSITORY, ApprovalsRepository, CreateApprovalInput } from './approvals.repository';

@Injectable()
export class DirectorService {
  constructor(
    @Inject(APPROVALS_REPOSITORY) private readonly approvals: ApprovalsRepository,
    private readonly tasksService: TasksService,
  ) {}

  listAgents() {
    return AGENT_REGISTRY;
  }

  async requestApproval(input: CreateApprovalInput) {
    const approval = await this.approvals.create(input);
    await this.tasksService.updateStatus(input.taskId, 'needs_approval');
    return approval;
  }

  async listApprovals(status: 'pending' | 'approved' | 'rejected' = 'pending') {
    return this.approvals.findByStatus(status);
  }

  async decide(id: string, decision: 'approve' | 'reject', note?: string) {
    const existing = await this.approvals.findById(id);
    if (!existing) {
      throw new NotFoundException(`Approval ${id} not found`);
    }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await this.approvals.decide(id, status, note);
    await this.tasksService.updateStatus(existing.taskId, decision === 'approve' ? 'queued' : 'cancelled');
    return updated;
  }
}
```

- [ ] **Step 8: Create `apps/api/src/director/director.controller.ts`**

```typescript
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { DirectorService } from './director.service';

interface DecisionBody {
  decision: 'approve' | 'reject';
  note?: string;
}

@Controller('director')
export class DirectorController {
  constructor(private readonly directorService: DirectorService) {}

  @Get('agents')
  agents() {
    return this.directorService.listAgents();
  }

  @Get('approvals')
  approvals(@Query('status') status?: 'pending' | 'approved' | 'rejected') {
    return this.directorService.listApprovals(status ?? 'pending');
  }

  @Post('approvals/:id/decision')
  decide(@Param('id') id: string, @Body() body: DecisionBody) {
    return this.directorService.decide(id, body.decision, body.note);
  }
}
```

- [ ] **Step 9: Create `apps/api/src/director/director.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorController } from './director.controller';
import { DirectorService } from './director.service';
import { InMemoryApprovalsRepository } from './in-memory-approvals.repository';
import { APPROVALS_REPOSITORY } from './approvals.repository';

@Module({
  imports: [AgentsModule],
  controllers: [DirectorController],
  providers: [DirectorService, { provide: APPROVALS_REPOSITORY, useClass: InMemoryApprovalsRepository }],
})
export class DirectorModule {}
```

- [ ] **Step 10: Write the failing test — `apps/api/src/director/director.service.spec.ts`**

```typescript
import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorModule } from './director.module';
import { DirectorService } from './director.service';

describe('DirectorService', () => {
  let directorService: DirectorService;
  let tasksService: TasksService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule] }).compile();
    directorService = moduleRef.get(DirectorService);
    tasksService = moduleRef.get(TasksService);
  });

  it('lists all 27 registered agents', () => {
    expect(directorService.listAgents()).toHaveLength(27);
  });

  it('requesting approval sets the task to needs_approval', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('needs_approval');
  });

  it('approving resumes the task to queued', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    const approval = await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    await directorService.decide(approval.id, 'approve');
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('queued');
  });

  it('rejecting cancels the task', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    const approval = await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    await directorService.decide(approval.id, 'reject', 'Price too low');
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('cancelled');
  });

  it('throws on deciding an unknown approval', async () => {
    await expect(
      directorService.decide('00000000-0000-0000-0000-000000000000', 'approve'),
    ).rejects.toThrow(NotFoundException);
  });
});
```

- [ ] **Step 11: Run test to verify it passes**

Run: `cd apps/api && npx jest director.service.spec.ts`
Expected: `Tests: 5 passed, 5 total`

- [ ] **Step 12: Wire `DirectorModule` into `apps/api/src/app.module.ts`**

```typescript
import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { AgentsModule } from './agents/agents.module';
import { DirectorModule } from './director/director.module';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [HealthController],
})
export class AppModule {}
```

- [ ] **Step 13: Run full app test suite**

Run: `cd apps/api && npx jest`
Expected: `Tests: 21 passed, 21 total`

- [ ] **Step 14: Commit**

```bash
git add apps/api
git commit -m "Add Operations Director: approval gate and cross-agent permission checks"
```

---

### Task 9: `apps/web` — Next.js skeleton (admin + portal shells)

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/next-env.d.ts`
- Create: `apps/web/next.config.mjs`
- Create: `apps/web/tailwind.config.ts`
- Create: `apps/web/postcss.config.mjs`
- Create: `apps/web/app/layout.tsx`
- Create: `apps/web/app/globals.css`
- Create: `apps/web/app/page.tsx`
- Create: `apps/web/app/admin/page.tsx`
- Create: `apps/web/app/portal/[projectId]/page.tsx`

**Interfaces:**
- Consumes: nothing from workspace packages yet (auth/data wiring is Phase 1).
- Produces: two route shells (`/admin`, `/portal/[projectId]`) that Phase 1 replaces with real dashboard/portal UIs.

- [ ] **Step 1: Create `apps/web/package.json`**

```json
{
  "name": "@saxi-os/web",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "next": "^15.0.3",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.1",
    "@types/react-dom": "^19.0.2",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.14",
    "typescript": "^5.6.3"
  }
}
```

- [ ] **Step 2: Create `apps/web/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "lib": ["ES2022", "DOM"],
    "noEmit": true,
    "incremental": true,
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: Create `apps/web/next-env.d.ts`**

```typescript
/// <reference types="next" />
/// <reference types="next/image-types/global" />
```

- [ ] **Step 4: Create `apps/web/next.config.mjs`**

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {};

export default nextConfig;
```

- [ ] **Step 5: Create `apps/web/tailwind.config.ts`**

```typescript
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
```

- [ ] **Step 6: Create `apps/web/postcss.config.mjs`**

```javascript
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
```

- [ ] **Step 7: Create `apps/web/app/globals.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 8: Create `apps/web/app/layout.tsx`**

```tsx
import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'SAXI OS',
  description: 'SAXS Projects — AI-powered business operating system',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

- [ ] **Step 9: Create `apps/web/app/page.tsx`**

```tsx
export default function HomePage() {
  return (
    <main>
      <h1>SAXI OS</h1>
      <p>
        Owner dashboard: <a href="/admin">/admin</a>
      </p>
    </main>
  );
}
```

- [ ] **Step 10: Create `apps/web/app/admin/page.tsx`**

```tsx
export default function AdminDashboardPage() {
  return (
    <main>
      <h1>SAXI OS — Owner Dashboard</h1>
      <p>Operations Director activity, agent tasks, and the approvals inbox will appear here starting Phase 1.</p>
    </main>
  );
}
```

- [ ] **Step 11: Create `apps/web/app/portal/[projectId]/page.tsx`**

```tsx
export default function CustomerPortalPage({ params }: { params: { projectId: string } }) {
  return (
    <main>
      <h1>Project Portal</h1>
      <p>
        Portal for project <strong>{params.projectId}</strong> will show timeline, files, invoices, and
        SAXI chat starting Phase 2.
      </p>
    </main>
  );
}
```

- [ ] **Step 12: Install and build**

Run (from repo root): `npm install && npm run build --workspace=apps/web`
Expected: exit code 0; output includes `Compiled successfully` and lists routes `/`, `/admin`, `/portal/[projectId]`.

- [ ] **Step 13: Commit**

```bash
git add apps/web package-lock.json
git commit -m "Add apps/web Next.js skeleton: admin dashboard and customer portal shells"
```

---

### Task 10: `infra` — Docker Compose, Dockerfiles, `.env.example`, n8n workflow folder

**Files:**
- Create: `apps/api/Dockerfile`
- Create: `apps/web/Dockerfile`
- Create: `infra/docker-compose.yml`
- Create: `infra/prometheus/prometheus.yml`
- Create: `.env.example`
- Create: `n8n/workflows/.gitkeep`
- Create: `n8n/README.md`

**Interfaces:**
- Consumes: `infra/postgres/init.sql` (Task 5, mounted into the `postgres` service).
- Produces: the full local topology from spec §9, validated (not started).

- [ ] **Step 1: Create `apps/api/Dockerfile`**

```dockerfile
FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/package.json
COPY packages/agent-contracts/package.json packages/agent-contracts/package.json
COPY packages/ai-gateway/package.json packages/ai-gateway/package.json
RUN npm install --workspace=apps/api --include-workspace-root
COPY . .
RUN npm run build --workspace=packages/agent-contracts \
 && npm run build --workspace=packages/ai-gateway \
 && npm run build --workspace=apps/api
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
```

- [ ] **Step 2: Create `apps/web/Dockerfile`**

```dockerfile
FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/package.json
RUN npm install --workspace=apps/web --include-workspace-root
COPY . .
RUN npm run build --workspace=apps/web
EXPOSE 3000
CMD ["npm", "run", "start", "--workspace=apps/web"]
```

- [ ] **Step 3: Create `infra/prometheus/prometheus.yml`**

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: api
    static_configs:
      - targets: ["api:3001"]
  - job_name: n8n
    static_configs:
      - targets: ["n8n:5678"]
```

- [ ] **Step 4: Create `infra/docker-compose.yml`**

```yaml
name: saxi-os

networks:
  saxi-net:
    driver: bridge

volumes:
  pg-data:
  n8n-data:
  ollama-models:
  grafana-data:

services:
  traefik:
    image: traefik:v3.1
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --entrypoints.web.address=:80
    ports:
      - "80:80"
      - "8080:8080"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    networks:
      - saxi-net

  postgres:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - pg-data:/var/lib/postgresql/data
      - ./postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    networks:
      - saxi-net

  redis:
    image: redis:7
    networks:
      - saxi-net

  ollama:
    image: ollama/ollama
    volumes:
      - ollama-models:/root/.ollama
    networks:
      - saxi-net

  n8n:
    image: n8nio/n8n
    environment:
      N8N_PORT: ${N8N_PORT}
      N8N_ENCRYPTION_KEY: ${N8N_ENCRYPTION_KEY}
      DB_TYPE: postgresdb
      DB_POSTGRESDB_HOST: postgres
      DB_POSTGRESDB_DATABASE: ${N8N_DB_NAME}
      DB_POSTGRESDB_USER: ${POSTGRES_USER}
      DB_POSTGRESDB_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - n8n-data:/home/node/.n8n
      - ../n8n/workflows:/home/node/workflows:ro
    depends_on:
      - postgres
    labels:
      - traefik.enable=true
      - traefik.http.routers.n8n.rule=Host(`n8n.saxi.localhost`)
    networks:
      - saxi-net

  api:
    build:
      context: ..
      dockerfile: apps/api/Dockerfile
    environment:
      DATABASE_URL: ${DATABASE_URL}
      REDIS_URL: ${REDIS_URL}
      OLLAMA_BASE_URL: ${OLLAMA_BASE_URL}
    depends_on:
      - postgres
      - redis
      - ollama
    labels:
      - traefik.enable=true
      - traefik.http.routers.api.rule=Host(`api.saxi.localhost`)
    networks:
      - saxi-net

  web:
    build:
      context: ..
      dockerfile: apps/web/Dockerfile
    environment:
      NEXT_PUBLIC_API_URL: ${NEXT_PUBLIC_API_URL}
    depends_on:
      - api
    labels:
      - traefik.enable=true
      - traefik.http.routers.web.rule=Host(`saxi.localhost`)
    networks:
      - saxi-net

  whisper:
    image: onerahmet/openai-whisper-asr-webservice:latest
    environment:
      ASR_MODEL: base
    networks:
      - saxi-net

  piper:
    image: rhasspy/wyoming-piper:latest
    networks:
      - saxi-net

  prometheus:
    image: prom/prometheus
    volumes:
      - ./prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
    networks:
      - saxi-net

  grafana:
    image: grafana/grafana
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_ADMIN_PASSWORD}
    volumes:
      - grafana-data:/var/lib/grafana
    depends_on:
      - prometheus
    labels:
      - traefik.enable=true
      - traefik.http.routers.grafana.rule=Host(`grafana.saxi.localhost`)
    networks:
      - saxi-net
```

- [ ] **Step 5: Create `.env.example` at the repo root**

```
# Postgres
POSTGRES_USER=saxi
POSTGRES_PASSWORD=change-me
POSTGRES_DB=saxi_os
N8N_DB_NAME=n8n_saxi
DATABASE_URL=postgresql://saxi:change-me@postgres:5432/saxi_os

# Redis
REDIS_URL=redis://redis:6379

# n8n (dedicated instance - separate from the existing n8n-audiovault install)
N8N_PORT=5679
N8N_ENCRYPTION_KEY=change-me-32-chars-minimum

# Ollama / AI
OLLAMA_BASE_URL=http://ollama:11434
OPENROUTER_API_KEY=

# Web
NEXT_PUBLIC_API_URL=http://api.saxi.localhost

# Auth.js
AUTH_SECRET=change-me
AUTH_URL=http://saxi.localhost

# Google Drive / Gmail (operational account: saxsprojects.dev@gmail.com)
GOOGLE_OPERATIONAL_EMAIL=saxsprojects.dev@gmail.com
GOOGLE_DRIVE_CLIENT_ID=
GOOGLE_DRIVE_CLIENT_SECRET=
GOOGLE_DRIVE_REFRESH_TOKEN=

# GitHub / Vercel
GITHUB_TOKEN=
VERCEL_TOKEN=

# WhatsApp / Twilio (approval notifications)
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_WHATSAPP_FROM=

# SMTP
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=

# Grafana
GRAFANA_ADMIN_PASSWORD=change-me
```

- [ ] **Step 6: Create `n8n/workflows/.gitkeep`**

```
```

(empty file — keeps the directory tracked in git until real workflow JSON lands in Phase 1+)

- [ ] **Step 7: Create `n8n/README.md`**

```markdown
# SAXI OS n8n workflows

This is a **dedicated, Dockerized n8n instance** for SAXI OS — separate from the
existing native `n8n-audiovault` install on this machine, which automates an
unrelated set of YouTube channels and must not be touched by this project.

Workflows are exported as JSON and committed under `workflows/`, organized by
folder/tag matching the architecture spec (§8):

- `triggers/` — cron schedules and inbound webhooks
- `approvals/` — the human-in-the-loop wait-for-decision loop
- `integrations/` — Drive, GitHub, Vercel, social platform, SMTP glue

No workflow contains business logic — each one's job is trigger → call the
NestJS Agent Gateway API (`/agents/:agentKey/tasks`) → (optionally wait) →
report the result back. Business logic lives in `apps/api`.

Nothing is exported here yet — the first real workflows land in Phase 1.
```

- [ ] **Step 8: Validate the compose file (does not start any containers)**

Run (from repo root): `docker compose -f infra/docker-compose.yml --env-file .env.example config --quiet`
Expected: exit code 0, no output (silent success means the YAML is valid and all `${VAR}` references resolve against `.env.example`).

- [ ] **Step 9: Commit**

```bash
git add apps/api/Dockerfile apps/web/Dockerfile infra n8n .env.example
git commit -m "Add Docker Compose topology, Dockerfiles, .env.example, and n8n workflow folder"
```

---

### Task 11: Scripts, docs, and final verification

**Files:**
- Create: `scripts/setup.ps1`
- Create: `scripts/seed-registry.ts`
- Create: `README.md`
- Create: `docs/architecture/README.md`

**Interfaces:**
- Consumes: `buildAgentRegistrySeedSql` from `@saxi-os/agent-contracts` (Task 2).
- Produces: the entry points a new contributor (or the owner) actually uses to get started — this is the last task, closing out spec §16.

- [ ] **Step 1: Create `scripts/seed-registry.ts`**

```typescript
import { buildAgentRegistrySeedSql } from '@saxi-os/agent-contracts';

process.stdout.write(buildAgentRegistrySeedSql() + '\n');
```

- [ ] **Step 2: Verify it runs and produces SQL**

Run (from repo root): `npx tsx scripts/seed-registry.ts | head -c 200`
Expected: output starts with `insert into agents.agent_registry (key, name, department, description, capabilities, status) values`

- [ ] **Step 3: Create `scripts/setup.ps1`**

```powershell
Write-Host "SAXI OS setup"

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Error "Node.js is required (https://nodejs.org). Install it and re-run this script."
    exit 1
}

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) {
    Write-Error "Docker Desktop is required (https://www.docker.com/products/docker-desktop). Install it and re-run this script."
    exit 1
}

Write-Host "Installing dependencies..."
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Error "npm install failed."
    exit 1
}

Write-Host "Building shared packages..."
npm run build --workspaces --if-present
if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed."
    exit 1
}

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example - fill in real credentials before starting services."
} else {
    Write-Host ".env already exists, leaving it untouched."
}

Write-Host ""
Write-Host "Setup complete. Next steps:"
Write-Host "  1. Fill in real values in .env"
Write-Host "  2. Run tests:            npm test --workspaces --if-present"
Write-Host "  3. Start the stack:      docker compose -f infra/docker-compose.yml --env-file .env up -d"
Write-Host "     (this is a deliberate step you take when you're ready - it is not run automatically)"
```

- [ ] **Step 4: Create `README.md` at the repo root**

```markdown
# SAXI OS

SAXI OS (SAXS Artificial Intelligence Operating System) is the AI-powered business
operating system for **SAXS Projects**. It automates sales, delivery, finance,
marketing, and support work end-to-end while routing every consequential decision
(money, public content, production deploys) through an owner-approval gate.

Full architecture: [`docs/superpowers/specs/2026-08-07-saxi-os-architecture-design.md`](docs/superpowers/specs/2026-08-07-saxi-os-architecture-design.md)

## Status

This repository currently contains the **Phase 0 scaffold**: architecture, repo
structure, database schema, a working (in-memory) Agent Gateway + Operations
Director API, Next.js shells, and the Docker Compose topology. No live services
are running and no third-party credentials have been configured — see the phase
roadmap in the architecture spec (§17) for what's next.

## Repository layout

- `apps/api` — NestJS backend: all agents, Operations Director, Agent Gateway
- `apps/web` — Next.js: owner dashboard (`/admin`) + customer portal (`/portal/[projectId]`)
- `packages/agent-contracts` — shared types + the agent registry (single source of truth for all 27 agents)
- `packages/ai-gateway` — model routing logic (Ollama/OpenRouter selection, cost-aware escalation)
- `n8n/workflows` — exported n8n workflow JSON (automation/glue layer, dedicated instance)
- `infra` — `docker-compose.yml`, Postgres DDL, Prometheus config
- `docs` — architecture spec, implementation plans
- `scripts` — setup and seeding scripts

## Getting started

```powershell
./scripts/setup.ps1
```

This installs dependencies, builds the shared packages, and creates `.env` from
`.env.example`. It does **not** start any containers — fill in real credentials
in `.env` first, then:

```powershell
npm test --workspaces --if-present
docker compose -f infra/docker-compose.yml --env-file .env up -d
```

## Documentation

- Architecture design: `docs/superpowers/specs/2026-08-07-saxi-os-architecture-design.md`
- Phase 0 implementation plan: `docs/superpowers/plans/2026-08-07-saxi-os-phase0-scaffold.md`
- Agent registry: `packages/agent-contracts/src/registry.ts`
```

- [ ] **Step 5: Create `docs/architecture/README.md`**

```markdown
# Architecture documentation index

- [Full architecture & design spec](../superpowers/specs/2026-08-07-saxi-os-architecture-design.md) — mission, tech stack, agent hierarchy, data model, API contracts, Docker topology, phased roadmap.
- [Agent registry](../../packages/agent-contracts/src/registry.ts) — canonical list of all 27 agents (key, department, capabilities).
- [Phase 0 implementation plan](../superpowers/plans/2026-08-07-saxi-os-phase0-scaffold.md) — the task-by-task plan that built this scaffold.
```

- [ ] **Step 6: Run the full workspace test suite**

Run (from repo root): `npm test --workspaces --if-present`
Expected: all suites pass — `packages/agent-contracts` (9 tests), `packages/ai-gateway` (9 tests), `apps/api` (21 tests). `apps/web` has no `test` script (build-verified in Task 9) and is skipped by `--if-present`.

- [ ] **Step 7: Confirm the full build succeeds**

Run: `npm run build --workspaces --if-present`
Expected: exit code 0 for every workspace.

- [ ] **Step 8: Commit**

```bash
git add scripts README.md docs/architecture
git commit -m "Add setup script, seed script, and root/architecture documentation"
```

- [ ] **Step 9: Final review against spec §16**

Confirm each Phase 0 deliverable listed in the architecture spec's §16 has a corresponding artifact in the repo: monorepo structure ✓ (Task 1), `infra/docker-compose.yml` ✓ (Task 10), `infra/postgres/init.sql` ✓ (Task 5), NestJS agent module per registry entry via the generic Agent Gateway ✓ (Task 7), Operations Director module ✓ (Task 8), `packages/ai-gateway` client stub ✓ (Task 3), Next.js `/admin` and `/portal/[projectId]` shells ✓ (Task 9), `.env.example` ✓ (Task 10), `README.md` + `docs/architecture/*` ✓ (this task), `scripts/setup.ps1` ✓ (this task). No `docker compose up`, no GitHub push, no real credentials were run at any point in this plan.

---

## Self-review notes (for the plan author, not a task)

- **Spec coverage:** every numbered section of the architecture spec (§3–§15) has a corresponding task or explicit artifact above; §16's Phase 0 checklist is verified item-by-item in Task 11 Step 9; §17's Phase 0 exit criterion ("`docker compose config` validates cleanly") is Task 10 Step 8.
- **No placeholders:** searched for TBD/TODO — none. Every step contains complete, real code.
- **Type consistency:** `Task`, `AgentKey`, `TaskStatus`, `Approval` are defined once in Task 2 and referenced identically (same names, same shapes) in Tasks 6–8; `TasksService`'s method names (`createTask`, `getTask`, `listTasks`, `getCapabilities`, `updateStatus`) are the exact names Task 8's `DirectorService` calls.
