import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

export interface AuditEntry {
  actorType: 'user' | 'agent' | 'system';
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService implements OnModuleDestroy {
  private readonly pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }) : null;

  async onModuleDestroy() {
    if (this.pool) await this.pool.end();
  }

  async record(entry: AuditEntry): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO core.audit_log (actor_type, actor_id, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [entry.actorType, entry.actorId, entry.action, entry.entityType, entry.entityId, JSON.stringify(entry.metadata ?? {})],
    );
  }
}
