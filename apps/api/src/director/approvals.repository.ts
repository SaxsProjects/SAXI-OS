import { Approval } from '@saxi-os/agent-contracts';

export interface CreateApprovalInput {
  taskId: string;
  agentKey: Approval['agentKey'];
  title: string;
  summary?: string;
  payload?: Record<string, unknown>;
  notifyChannel?: Approval['notifyChannel'];
}

export interface ApprovalsRepository {
  create(input: CreateApprovalInput): Promise<Approval>;
  findById(id: string): Promise<Approval | null>;
  findByStatus(status: Approval['status']): Promise<Approval[]>;
  decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval>;
}

export const APPROVALS_REPOSITORY = Symbol('APPROVALS_REPOSITORY');
