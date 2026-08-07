import { buildAgentRegistrySeedSql } from './seed';
import { AGENT_REGISTRY } from './registry';

describe('buildAgentRegistrySeedSql', () => {
  it('starts with the expected insert statement', () => {
    expect(buildAgentRegistrySeedSql().startsWith('insert into agents.agent_registry')).toBe(true);
  });

  it('includes a row for every registered agent', () => {
    const sql = buildAgentRegistrySeedSql();
    for (const agent of AGENT_REGISTRY) {
      expect(sql).toContain(`('${agent.key}',`);
    }
  });

  it('ends with an on-conflict upsert clause', () => {
    expect(buildAgentRegistrySeedSql().trim().endsWith('status = excluded.status;')).toBe(true);
  });
});
