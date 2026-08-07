import { AGENT_REGISTRY } from './registry';

describe('AGENT_REGISTRY', () => {
  it('has exactly 27 agents including operations-director', () => {
    expect(AGENT_REGISTRY).toHaveLength(27);
  });

  it('has unique keys', () => {
    const keys = AGENT_REGISTRY.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('includes operations-director in the core department', () => {
    const director = AGENT_REGISTRY.find((a) => a.key === 'operations-director');
    expect(director?.department).toBe('core');
  });

  it('every agent has at least one capability', () => {
    for (const agent of AGENT_REGISTRY) {
      expect(agent.capabilities.length).toBeGreaterThan(0);
    }
  });

  it('every agent has unique capability strings', () => {
    for (const agent of AGENT_REGISTRY) {
      expect(new Set(agent.capabilities).size).toBe(agent.capabilities.length);
    }
  });

  it('only uses the seven documented departments', () => {
    const validDepartments = new Set([
      'core',
      'sales',
      'marketing',
      'finance',
      'development',
      'operations',
      'analytics',
    ]);
    for (const agent of AGENT_REGISTRY) {
      expect(validDepartments.has(agent.department)).toBe(true);
    }
  });
});
