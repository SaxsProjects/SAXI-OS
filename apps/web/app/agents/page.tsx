'use client';

import { useEffect, useState } from 'react';
import { api, label } from '../../lib/api';
import { Notice, Shell } from '../../lib/Shell';
import type { AgentItem } from '../../lib/types';

export default function AgentsPage() {
  const [agents, setAgents] = useState<AgentItem[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<AgentItem[]>('/director/agents').then(setAgents).catch((e) => (setError((e as Error).message), setAgents([])));
  }, []);

  const departments = agents ? Array.from(new Set(agents.map((a) => a.department))).sort() : [];

  return (
    <Shell title="Agents">
      <div className="page">
        <div>
          <h2 className="page-title">Agents</h2>
          <p className="page-sub">{agents ? `${agents.length} agents in ${departments.length} departments.` : 'Loading…'} They prepare work; you approve it.</p>
        </div>
        {error && <Notice kind="error">{error}</Notice>}
        {!agents ? (
          <div className="grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}</div>
        ) : (
          departments.map((dept) => (
            <section key={dept} style={{ display: 'grid', gap: 12 }} aria-label={dept}>
              <h3 className="stat-label">{label(dept)}</h3>
              <div className="grid-3">
                {agents.filter((a) => a.department === dept).map((agent) => (
                  <article key={agent.key} className="card" style={{ padding: '18px 20px', display: 'grid', gap: 10, alignContent: 'start' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <h4 className="row-title" style={{ fontSize: 14 }}>{agent.name}</h4>
                      <span className={`chip ${agent.status === 'active' ? 'chip-success' : 'chip-neutral'}`}>{label(agent.status)}</span>
                    </div>
                    <p className="row-sub">{agent.description}</p>
                    {agent.capabilities?.length > 0 && (
                      <div className="actions">
                        {agent.capabilities.slice(0, 4).map((c) => <span key={c} className="chip chip-brand">{label(c)}</span>)}
                        {agent.capabilities.length > 4 && <span className="chip chip-neutral">+{agent.capabilities.length - 4}</span>}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </Shell>
  );
}
