// Fixture for CodeReviewService architecture-check tests.
import { Pool } from 'pg';

export default function BadPage() {
  const pool = new Pool();
  return pool ? null : null;
}
