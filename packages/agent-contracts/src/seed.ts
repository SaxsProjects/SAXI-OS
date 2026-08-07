import { AGENT_REGISTRY } from './registry';

export function buildAgentRegistrySeedSql(): string {
  const rows = AGENT_REGISTRY.map((agent) => {
    const name = agent.name.replace(/'/g, "''");
    const description = agent.description.replace(/'/g, "''");
    const capabilities = JSON.stringify(agent.capabilities).replace(/'/g, "''");
    return `('${agent.key}', '${name}', '${agent.department}', '${description}', '${capabilities}'::jsonb, 'active')`;
  });

  return [
    'insert into agents.agent_registry (key, name, department, description, capabilities, status) values',
    rows.join(',\n'),
    'on conflict (key) do update set',
    '  name = excluded.name,',
    '  department = excluded.department,',
    '  description = excluded.description,',
    '  capabilities = excluded.capabilities,',
    '  status = excluded.status;',
  ].join('\n');
}
