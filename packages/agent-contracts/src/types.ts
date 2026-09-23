export type Department =
  | 'core'
  | 'sales'
  | 'marketing'
  | 'finance'
  | 'development'
  | 'operations'
  | 'analytics';

export type TaskStatus =
  | 'queued'
  | 'running'
  | 'needs_approval'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AgentKey =
  | 'operations-director'
  | 'project-manager'
  | 'business-analyst'
  | 'sales'
  | 'customer-success'
  | 'developer-coordinator'
  | 'qa'
  | 'testing'
  | 'finance'
  | 'marketing'
  | 'social-media'
  | 'content-creator'
  | 'brand-guardian'
  | 'website'
  | 'customer-portal'
  | 'analytics'
  | 'support'
  | 'knowledge-base'
  | 'document-manager'
  | 'devops'
  | 'security'
  | 'research'
  | 'data-analyst'
  | 'ui-ux-review'
  | 'code-review'
  | 'seo'
  | 'ai-trainer';

export interface AgentDefinition {
  key: AgentKey;
  name: string;
  department: Department;
  description: string;
  capabilities: string[];
}

export interface Task {
  id: string;
  agentKey: AgentKey;
  projectId: string | null;
  type: string;
  payload: Record<string, unknown>;
  status: TaskStatus;
  priority: number;
  result: Record<string, unknown> | null;
  error: string | null;
  requestedBy: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  attemptCount?: number;
  lastAttemptAt?: string | null;
  lockedBy?: string | null;
  lockedUntil?: string | null;
}

export interface Approval {
  id: string;
  taskId: string;
  agentKey: AgentKey;
  title: string;
  summary: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  notifyChannel: 'dashboard' | 'whatsapp' | 'email';
  createdAt: string;
}
