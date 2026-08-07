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
