# Database migrations

`../init.sql` is the **frozen baseline**. The Postgres image applies it once, when a data
volume is first created. Do not edit it for new changes; existing databases never re-run it.

Every schema change goes here as a new file:

```
NNNN_short_snake_case_description.sql   e.g. 0002_add_invoice_pdf_columns.sql
```

Rules:

- Forward-only, numbered sequentially. Never edit or rename a file once it has been applied
  anywhere: the runner stores a SHA-256 checksum and refuses to start on a mismatch.
- Each file runs in a single transaction. Avoid statements that cannot run in a transaction
  (`CREATE INDEX CONCURRENTLY`, `ALTER TYPE ... ADD VALUE` on old Postgres).
- Prefer idempotent DDL (`if not exists`) so a migration is safe on a fresh baseline.

Running:

- Automatically on API start when `MIGRATE_ON_START=true` (the docker-compose default).
- Manually: `DATABASE_URL=... npm run db:migrate --workspace=apps/api` (after `npm run build`).
- Applied versions are recorded in `core.schema_migrations`.
