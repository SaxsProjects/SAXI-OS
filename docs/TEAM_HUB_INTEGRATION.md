# Team Hub integration (money stays in the hub)

The SaxsProjects Team Hub (`hub.saxsprojects.co.za`) is the company's system of record for clients,
quotations, invoices, payments and payouts. SAXI-OS reads that data and saves **draft** proposals; only the
founder issues documents and records money, in the hub.

## Connect

1. In the Team Hub: Settings > Connected systems > New key. Pick the permissions (for SAXI-OS:
   read clients, read invoices, read quotations, read website enquiries, save draft proposals). Copy the
   key; it is shown once.
2. Set on the SAXI-OS API server (secret settings, never in code or a committed file):
   - `TEAM_HUB_URL=https://api.saxsprojects.co.za`
   - `TEAM_HUB_API_KEY=<the key>`
3. `GET /health` shows `teamHub.configured: true` (configured, not a reachability check).

## What changes

| SAXI-OS endpoint | With the hub connected |
| --- | --- |
| `GET /finance/hub/clients`, `/quotations`, `/invoices`, `/enquiries` | Read from the hub |
| `POST /finance/hub/proposals` | Saves a draft in the hub; the founder's bell rings; audit shows the key's name |
| `POST /finance/invoices`, `/finance/quotes`, `/finance/payments` | `409`: kept in the hub, not here |

Revoke the key in the hub at any time; SAXI-OS then gets `502 Team Hub refused the request: 401`.
