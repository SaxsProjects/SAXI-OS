import { getTableConfig } from 'drizzle-orm/pg-core';
import { agentRegistry, tasks, approvals, permissions } from './agents';

describe('agents schema bindings', () => {
  it('agent_registry table matches init.sql column names', () => {
    const config = getTableConfig(agentRegistry);
    expect(config.name).toBe('agent_registry');
    expect(config.schema).toBe('agents');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['key', 'name', 'department', 'description', 'capabilities', 'status', 'health_endpoint', 'created_at']),
    );
  });

  it('tasks table matches init.sql column names', () => {
    const config = getTableConfig(tasks);
    expect(config.name).toBe('tasks');
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'agent_key', 'project_id', 'type', 'payload', 'status', 'priority', 'result', 'error', 'requested_by']),
    );
  });

  it('approvals table matches init.sql column names', () => {
    const config = getTableConfig(approvals);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['id', 'task_id', 'agent_key', 'title', 'status', 'notify_channel']),
    );
  });

  it('permissions table matches init.sql column names', () => {
    const config = getTableConfig(permissions);
    const columnNames = config.columns.map((c) => c.name);
    expect(columnNames).toEqual(
      expect.arrayContaining(['agent_key', 'allowed_action', 'target_agent_key']),
    );
  });
});
