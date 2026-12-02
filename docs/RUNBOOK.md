# Runbook

Day-to-day operations for a running SAXI-OS. Commands assume you are in the repository root on the server, with `.env` beside it.

```bash
alias dc='docker compose -f infra/docker-compose.yml --env-file .env'
```

## Health

| Check | How | Healthy |
|---|---|---|
| API up | `curl -fsS https://<api>/health` | `{"status":"ok"}` |
| Integrations configured | `GET /health/integrations` with the owner's token | `database`, `email`, `payfast` all `configured: true` |
| Containers | `dc ps` | `api`, `web`, `postgres`, `redis` are `healthy`/`running` |

`configured: true` means the settings are present, not that the outside service is reachable. The real test is the step that uses it.

## Backups (do this before launch)

Daily database dump, kept for 30 days:

```bash
mkdir -p /var/backups/saxi
dc exec -T postgres pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > /var/backups/saxi/saxi-$(date +%F).dump
find /var/backups/saxi -name 'saxi-*.dump' -mtime +30 -delete
```

Put those lines in a script and run it from cron (e.g. `17 2 * * *`). Copy the dumps off the server (another region or provider) at least weekly. Invoices and payments are tax records: keep 5 years.

**Test a restore** once a month into a scratch database:

```bash
dc exec -T postgres createdb -U "$POSTGRES_USER" restore_test
dc exec -T postgres pg_restore -U "$POSTGRES_USER" -d restore_test < /var/backups/saxi/saxi-YYYY-MM-DD.dump
dc exec -T postgres dropdb -U "$POSTGRES_USER" restore_test
```

## Deploying a new version

```bash
git pull
dc up -d --build api web     # migrations run automatically on API start
dc logs --tail=100 api
curl -fsS https://<api>/health
```

Migrations are forward-only, and an edited applied migration is refused (checksum). To roll back code, check out the previous commit and rebuild. Never edit a migration that has run.

## Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| Emails not arriving; API returns 503 "Email is not configured" | `SMTP_*` missing in `.env` | Set them and run `dc up -d api` |
| `535 Authentication failed` in API logs | Wrong Zoho password | Use an **app-specific** password, and the full mailbox address as `SMTP_USER` |
| `553 Sender is not allowed` | `SMTP_FROM` differs from the login | Leave `SMTP_FROM` empty or use a verified Zoho alias |
| Connection timeout to `smtppro.zoho.com` | Host blocks outgoing SMTP | Try `SMTP_PORT=587`; some hosts need a support ticket to open mail ports |
| PayFast payments not marking invoices paid | ITN can't reach the API, or is failing verification | `PAYFAST_NOTIFY_URL` must be public HTTPS. Check `dc logs api` for the ITN rejection reason (signature, source IP, amount, merchant id) |
| ITN rejected for source IP behind a proxy | Proxy hides the real IP | `TRUST_PROXY=1` behind Traefik |
| Client says no payment confirmation | Email failed after the payment was recorded (the payment is safe) | Audit log action `finance.payment_confirmation_failed`; resend with `POST /finance/invoices/<id>/email` |
| API won't start after an update | Migration error | `dc logs api`; fix forward with a new migration file |

## Secrets

- Rotating `AUTH_SECRET` signs everyone out. Rotate it if it may have leaked.
- To change a password, generate a new hash with `npm run hash-password --workspace=@saxi-os/api`, update `.env`, then `dc up -d api`.
- If the Zoho app password or a PayFast key leaks, revoke it in Zoho or PayFast, set the new one, and restart `api`.

## Incidents

1. Note the time and what you saw.
2. Check `dc ps`, `dc logs --tail=200 api`, and `/health`.
3. Restore service first (restart or roll back), then find the cause.
4. If personal information may have been exposed, POPIA requires notifying the Information Regulator and the people affected as soon as reasonably possible.
