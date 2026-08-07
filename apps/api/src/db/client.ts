import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as agentsSchema from './schema/agents';

export function createDbClient(connectionString: string) {
  const pool = new Pool({ connectionString });
  return drizzle(pool, { schema: { ...agentsSchema } });
}
