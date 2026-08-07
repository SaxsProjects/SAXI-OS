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
