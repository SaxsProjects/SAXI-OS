import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Approval } from '@saxi-os/agent-contracts';
import { ApprovalsRepository, CreateApprovalInput } from './approvals.repository';

@Injectable()
export class InMemoryApprovalsRepository implements ApprovalsRepository {
  private readonly approvals = new Map<string, Approval>();

  async create(input: CreateApprovalInput): Promise<Approval> {
    const approval: Approval = {
      id: randomUUID(),
      taskId: input.taskId,
      agentKey: input.agentKey,
      title: input.title,
      summary: input.summary ?? null,
      payload: input.payload ?? {},
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      notifyChannel: input.notifyChannel ?? 'dashboard',
      createdAt: new Date().toISOString(),
    };
    this.approvals.set(approval.id, approval);
    return approval;
  }

  async findById(id: string): Promise<Approval | null> {
    return this.approvals.get(id) ?? null;
  }

  async findByStatus(status: Approval['status']): Promise<Approval[]> {
    return [...this.approvals.values()].filter((a) => a.status === status);
  }

  async decide(id: string, status: 'approved' | 'rejected', note?: string): Promise<Approval> {
    const existing = this.approvals.get(id);
    if (!existing) {
      throw new Error(`Approval ${id} not found`);
    }
    const updated: Approval = {
      ...existing,
      status,
      decidedAt: new Date().toISOString(),
      decisionNote: note ?? null,
    };
    this.approvals.set(id, updated);
    return updated;
  }
}
