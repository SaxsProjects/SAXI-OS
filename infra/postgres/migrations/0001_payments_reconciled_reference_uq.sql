-- One reconciled (gateway-verified) payment per gateway reference: makes PayFast ITN
-- replays and concurrent retries idempotent at the database level.
create unique index if not exists payments_reconciled_reference_uq
  on commerce.payments (method, reference) where reconciled;
