export interface ApprovalItem {
  id: string;
  taskId: string;
  agentKey: string;
  title: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AgentItem {
  key: string;
  name: string;
  department: string;
  description: string;
  capabilities: string[];
  status: string;
}

export type Integrations = Record<string, { configured: boolean; requires: string[] }>;

export interface Forecast {
  status: string;
  message?: string;
  projectedRevenue?: number;
  netProfit?: number;
}
