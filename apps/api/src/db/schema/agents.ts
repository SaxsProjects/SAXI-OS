import { pgSchema, uuid, text, integer, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const agentsSchema = pgSchema('agents');

export const agentRegistry = agentsSchema.table('agent_registry', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  department: text('department').notNull(),
  description: text('description'),
  capabilities: jsonb('capabilities').notNull().default(sql`'[]'::jsonb`),
  status: text('status').notNull().default('active'),
  healthEndpoint: text('health_endpoint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tasks = agentsSchema.table('tasks', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  projectId: uuid('project_id'),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  status: text('status').notNull().default('queued'),
  priority: integer('priority').notNull().default(5),
  result: jsonb('result'),
  error: text('error'),
  requestedBy: text('requested_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
});

export const approvals = agentsSchema.table('approvals', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  taskId: uuid('task_id').notNull().references(() => tasks.id),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  title: text('title').notNull(),
  summary: text('summary'),
  payload: jsonb('payload').notNull().default(sql`'{}'::jsonb`),
  status: text('status').notNull().default('pending'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decisionNote: text('decision_note'),
  notifyChannel: text('notify_channel').notNull().default('dashboard'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const permissions = agentsSchema.table('permissions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  agentKey: text('agent_key').notNull().references(() => agentRegistry.key),
  allowedAction: text('allowed_action').notNull(),
  targetAgentKey: text('target_agent_key').references(() => agentRegistry.key),
});
