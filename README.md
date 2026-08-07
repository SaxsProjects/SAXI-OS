# SAXI OS — Autonomous AI Business Operating System

SAXI OS is an enterprise-grade autonomous AI operating system built for **SAXS Projects**, an AI software engineering agency in South Africa. SAXI OS automates sales, requirements engineering, finance, project delivery, quality assurance, DevOps deployments, growth marketing, business intelligence, and AI self-learning across **15 specialized AI agents**.

---

## 🤖 The Autonomous AI Agents

| # | Agent | Key Responsibilities | Approval Gate |
|---|---|---|---|
| 1 | **Operations Director Agent** | System governance, human-in-the-loop approval inbox, task routing | Owner Decision |
| 2 | **Sales Agent** | Lead qualification, automated quotation generation | Auto / Gate if > ZAR 5k |
| 3 | **Business Analyst Agent** | Automated requirements interview, BRD & SRS spec generation | Automated |
| 4 | **Finance Agent** | Invoicing, payments, financial tracking, Operations Director gate | > ZAR 5k Gate |
| 5 | **Document Manager Agent** | Standardized Google Drive folder structure hierarchy | Automated |
| 6 | **Customer Portal Agent** | Provision unique `portal_token` UUIDs, generate SVG QR codes | Automated |
| 7 | **Developer Coordinator Agent** | Convert SRS into development briefs, prompt Claude Code | Automated |
| 8 | **Code Review Agent** | 6-point PR code reviews (architecture, naming, complexity, security) | Automated |
| 9 | **QA Agent** | 12-point quality assurance gate (WCAG AA, CWV, SEO, security) | Automated |
| 10 | **DevOps Agent** | GitHub push, Docker build, Vercel Preview & Production gate | Production Gate |
| 11 | **Marketing Agent** | Copywriting, social posts, blog posts, ad campaigns, video scripts | Automated |
| 12 | **Content Creator Agent** | Visual assets (flyers, posters, banners, thumbnails, videos) | Automated |
| 13 | **Brand Guardian Agent** | Audit logo, fonts, colors, grammar, and brand voice compliance | Automated |
| 14 | **Social Media Agent** | Public platform posts (FB, IG, LinkedIn, TikTok, YouTube) | Public Publish Gate |
| 15 | **SEO Agent** | Meta titles, descriptions, JSON-LD structured data, sitemaps | Automated |
| 16 | **Knowledge Base RAG Agent** | Semantic RAG vector search (`vector(1024)`) over company KB | Automated |
| 17 | **Analytics Agent** | Business Intelligence reports (MRR, ARR, revenue, growth) | Automated |
| 18 | **Data Analyst Agent** | Customer Lifetime Value (LTV), churn risk, conversion funnels | Automated |
| 19 | **AI Trainer Agent** | Learn from owner decisions and AI Gateway invocation logs | Automated |

---

## 🛠 Tech Stack

- **Monorepo Management:** npm Workspaces
- **Backend API:** NestJS 11 (TypeScript)
- **Frontend Dashboard & Portal:** Next.js 15 (App Router, React 19)
- **Database ORM:** Drizzle ORM + PostgreSQL 16 (`pgvector` for 1024-dim RAG embeddings)
- **Workflow Automation:** n8n (`http://localhost:5678`)
- **AI Gateway & LLM Orchestration:** Custom `@saxi-os/ai-gateway` + Ollama (`mxbai-embed-large`)
- **Contract Schema:** `@saxi-os/agent-contracts`

---

## 🚀 Getting Started

### Prerequisites
- Node.js >= 20.x
- Docker & Docker Compose

### Startup Instructions

```bash
# 1. Clone repository
git clone https://github.com/saxs-14/SAXI-OS.git
cd SAXI-OS

# 2. Install dependencies
npm install

# 3. Start Docker Compose infrastructure (Postgres, Redis, n8n, Ollama, API, Web)
docker-compose up -d

# 4. Seed database with initial schema & sample agents
npm run db:seed --workspace=@saxi-os/api

# 5. Development servers
npm run dev --workspaces
```

- **Web Dashboard:** `http://localhost:3000`
- **Owner Login:** `http://localhost:3000/login`
- **Customer Portal:** `http://localhost:3000/portal/[projectId]`
- **NestJS API:** `http://localhost:4000`
- **n8n Workflows:** `http://localhost:5678`

---

## 🧪 Testing & Build Verification

```bash
# Run unit & integration test suites across monorepo (90+ tests)
npm test --workspaces --if-present

# Run full 15-agent end-to-end integration test suite
cd apps/api && npx jest e2e-full-system.spec.ts

# Production build validation across all 4 packages
npm run build --workspaces --if-present
```

---

## 📄 License & Ownership
Copyright © 2026 **SAXS Projects**. All rights reserved.
