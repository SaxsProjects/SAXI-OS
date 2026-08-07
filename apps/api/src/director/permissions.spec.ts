import { canDelegate } from './permissions';

describe('canDelegate', () => {
  it('always allows operations-director to delegate to any agent', () => {
    expect(canDelegate('operations-director', 'finance', [])).toBe(true);
  });

  it('denies delegation between two non-director agents by default', () => {
    expect(canDelegate('sales', 'finance', [])).toBe(false);
  });

  it('allows delegation when an explicit rule grants it', () => {
    const rules = [{ agentKey: 'sales', allowedAction: 'delegate', targetAgentKey: 'finance' }];
    expect(canDelegate('sales', 'finance', rules)).toBe(true);
  });

  it('does not let a rule for a different target leak through', () => {
    const rules = [{ agentKey: 'sales', allowedAction: 'delegate', targetAgentKey: 'marketing' }];
    expect(canDelegate('sales', 'finance', rules)).toBe(false);
  });
});
