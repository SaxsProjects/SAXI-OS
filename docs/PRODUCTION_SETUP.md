# Production setup

How to take SAXI-OS from this repository to a running system that can sell: capture leads, send quotes and invoices, take PayFast payments and email clients. Read [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) alongside this: it says honestly which parts are complete, which need configuration, and which aren't built yet.

## 1. What runs where

`infra/docker-compose.yml` defines the stack:

| Service | Needed to sell? | Notes |
|---|---|---|
| `postgres` (pgvector, PG16) | **Yes** | All business data. Back it up (see the [runbook](RUNBOOK.md)). |
| `api` (NestJS, port 3001) | **Yes** | Leads, quotes, invoices, PDFs, PayFast ITN, email. Applies DB migrations on start (`MIGRATE_ON_START=true`). |
| `web` (Next.js, port 3000) | **Yes** | Login, lead form, admin dashboard, customer portal. |
| `traefik` | Yes, for HTTPS | Configure real hostnames and TLS before going live (the compose file uses `*.localhost`). |
| `redis` | Recommended | |
| `n8n` | Optional | Workflow automation; see `n8n/README.md` for its webhook secret. |
| `ollama`, `whisper`, `piper` | Optional | AI features; not on the selling path. |
| `prometheus`, `grafana` | Optional | Monitoring. |

A small VPS (2 vCPU, 4 GB RAM) runs the selling path (`postgres`, `api`, `web`, `traefik`, `redis`). The AI services need considerably more.

## 2. Configure

```bash
cp .env.example .env
```

Fill in at least:

| Variable | What |
|---|---|
| `POSTGRES_PASSWORD`, `DATABASE_URL` | A long random password, used in both |
| `AUTH_SECRET` | 32+ random characters (`openssl rand -base64 48`) |
| `OWNER_EMAIL`, `OWNER_NAME`, `OWNER_PASSWORD_HASH` | Your login. Make the hash with `npm run hash-password --workspace=@saxi-os/api` (12+ character password) |
| `CORS_ORIGINS`, `NEXT_PUBLIC_API_URL` | Your real web and API URLs |
| `COMPANY_NAME`, `COMPANY_DETAILS`, `COMPANY_EMAIL` | Printed on quotes/invoices. `COMPANY_DETAILS` lines are separated by `\|`, e.g. `Reg. No. 2026/123456/07\|Thohoyandou, Limpopo` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Zoho Mail: `smtppro.zoho.com` (own domain) or `smtp.zoho.com`, port `465`, full mailbox address, an **app-specific password** (Zoho Accounts → Security → App Passwords). Leave `SMTP_FROM` empty: Zoho only sends from the mailbox you log in with |
| `LEAD_NOTIFY_EMAIL` | Where new-lead alerts go (defaults to `COMPANY_EMAIL`) |
| `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY`, `PAYFAST_PASSPHRASE` | From your PayFast merchant dashboard. Start with `PAYFAST_SANDBOX=true` |
| `PAYFAST_RETURN_URL`, `PAYFAST_CANCEL_URL`, `PAYFAST_NOTIFY_URL` | `PAYFAST_NOTIFY_URL` must be your **public** API URL + `/finance/payfast/notify` |
| `TRUST_PROXY`, `PAYFAST_VERIFY_SOURCE_IP` | Keep `1` / `true` behind Traefik so PayFast's source IP is checked |

Never commit `.env`.

## 3. Start

```bash
docker compose -f infra/docker-compose.yml --env-file .env up -d --build postgres redis api web traefik
docker compose -f infra/docker-compose.yml logs -f api     # wait for "[migrate] N applied, M already applied"
```

## 4. Check before taking money

1. `GET https://<api>/health` returns `{"status":"ok"}`.
2. Sign in as the owner, then `GET https://<api>/health/integrations` (authenticated): `database`, `email` and `payfast` must all be `configured: true`.
3. Submit the homepage lead form with your own address: you should get the lead alert and the client acknowledgement.
4. Create an invoice, then `POST /finance/invoices/<id>/email` with `{"to": "<your address>"}`: the PDF arrives with a PayFast link.
5. Pay that invoice in the **PayFast sandbox**. The API should record the payment (invoice status `paid`), and the payer should get a confirmation email with the updated invoice.
6. Switch `PAYFAST_SANDBOX=false`, restart `api`, and repeat step 5 with a small real payment.

## 5. What still needs work

See the **What remains** columns in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). In short: Google Drive is not built; the QA/Docker executors are honest stubs; marketing content is template text, not AI-generated; and the remaining moderate `npm audit` findings need a NestJS 10 → 12 upgrade.
