# SAXI OS n8n workflows

This is a **dedicated, Dockerized n8n instance** for SAXI OS — separate from the
existing native `n8n-audiovault` install on this machine, which automates an
unrelated set of YouTube channels and must not be touched by this project.

Workflows are exported as JSON and committed flat under `workflows/`:

- `lead-ingestion-workflow.json` — webhook `/webhook/lead` → `POST /sales/leads`
- `approval-notification-workflow.json` — webhook `/webhook/approval-requested` → `GET /director/approvals`
- `social-media-publish-workflow.json` — webhook `/webhook/publish-social` → `POST /marketing/publish`

No workflow contains business logic — each one's job is trigger → call the
NestJS API on the Docker network (`http://api:3001/...`, matching the port the
API actually listens on — `apps/api/src/main.ts`) → report the result back.
Business logic lives in `apps/api`.

## Webhook authentication

Every webhook node is configured with `authentication: headerAuth`, referencing
a credential named **SAXI Webhook Shared Secret**. This credential does not
exist by default — n8n credentials are never committed to source control.
Before importing these workflows into a running n8n instance:

1. In n8n, create a **Header Auth** credential named `SAXI Webhook Shared Secret`
   with a header name (e.g. `X-Saxi-Webhook-Secret`) and a real random secret
   value as the header value.
2. Import the workflow JSON files and re-link each webhook node to that
   credential (n8n will show them as unlinked until you do this — that's
   expected, since the credential itself is per-instance, not per-repo).
3. Any caller triggering these webhooks (a marketing form, a manual test,
   etc.) must send that same header. A request without it is rejected by n8n
   before the workflow runs at all.

Without this, anyone who can reach the n8n container could POST fake leads,
trigger approval fetches, or publish social content — do not run these
workflows with authentication disabled outside of local, single-user dev.
