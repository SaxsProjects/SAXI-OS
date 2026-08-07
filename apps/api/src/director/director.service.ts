import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AGENT_REGISTRY } from '@saxi-os/agent-contracts';
import { TasksService } from '../agents/tasks.service';
import { APPROVALS_REPOSITORY, ApprovalsRepository, CreateApprovalInput } from './approvals.repository';

@Injectable()
export class DirectorService {
  constructor(
    @Inject(APPROVALS_REPOSITORY) private readonly approvals: ApprovalsRepository,
    private readonly tasksService: TasksService,
  ) {}

  listAgents() {
    return AGENT_REGISTRY;
  }

  async requestApproval(input: CreateApprovalInput) {
    const approval = await this.approvals.create(input);
    await this.tasksService.updateStatus(input.taskId, 'needs_approval');
    return approval;
  }

  async listApprovals(status: 'pending' | 'approved' | 'rejected' = 'pending') {
    return this.approvals.findByStatus(status);
  }

  async getApproval(id: string) {
    return this.approvals.findById(id);
  }

  async decide(id: string, decision: 'approve' | 'reject', note?: string) {

    const existing = await this.approvals.findById(id);
    if (!existing) {
      throw new NotFoundException(`Approval ${id} not found`);
    }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await this.approvals.decide(id, status, note);
    await this.tasksService.updateStatus(existing.taskId, decision === 'approve' ? 'queued' : 'cancelled');
    return updated;
  }
}
