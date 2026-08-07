export interface PermissionRule {
  agentKey: string;
  allowedAction: string;
  targetAgentKey?: string;
}

export function canDelegate(fromAgentKey: string, toAgentKey: string, rules: PermissionRule[]): boolean {
  if (fromAgentKey === 'operations-director') {
    return true;
  }
  return rules.some(
    (rule) =>
      rule.agentKey === fromAgentKey &&
      rule.allowedAction === 'delegate' &&
      rule.targetAgentKey === toAgentKey,
  );
}
