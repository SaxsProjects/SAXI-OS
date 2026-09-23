# SAXI-OS Security Baseline

## Non-negotiable rules

1. No credentials, API keys, passwords, refresh tokens, merchant secrets, or signing secrets belong in source code.
2. Local environment files are ignored by Git. Commit only `.env.example` with placeholders.
3. Authentication must fail closed when `AUTH_SECRET` or account password hashes are missing.
4. Tokens must be cryptographically verified and checked for expiry before protected routes accept them.
5. CORS must use an explicit allow-list; do not use wildcard origins with credentials.
6. Financial records must never be marked paid or confirmed from an unverified client request. Payment gateways/webhooks must be verified first.
7. An operation must never report `completed` unless the external operation actually succeeded and the response was verified.
8. Unsupported execution must be reported as `failed`/`not_available`, never simulated as success.
9. Production deployment requires explicit owner approval.
10. AI output is advisory/operational input; PostgreSQL and verified external systems remain the source of truth.

## Required execution model

`request -> plan -> permission -> approval (when required) -> execute -> verify -> record`

## Before production

- Rotate any credential that was previously committed to the repository.
- Configure secrets only through the runtime environment/secret store.
- Add database-backed users and role/permission management.
- Add an immutable audit log for privileged actions.
- Add webhook signature verification and replay protection.
- Add rate limiting and request validation.
- Add database backups and a tested restore procedure.
- Add real payment reconciliation.
- Add a real job worker for Docker/build/test execution.
- Add integration tests against disposable services.
- Run dependency, secret, and container scans in CI.
