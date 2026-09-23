import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { AGENT_REGISTRY, AgentKey, Task, TaskStatus } from '@saxi-os/agent-contracts';
import { CreateTaskInput, TASKS_REPOSITORY, TasksRepository } from './tasks.repository';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class TasksService {
  constructor(@Inject(TASKS_REPOSITORY) private readonly repo: TasksRepository, private readonly audit: AuditService) {}

  private assertAgentExists(agentKey: AgentKey) {
    const agent = AGENT_REGISTRY.find((a) => a.key === agentKey);
    if (!agent) {
      throw new NotFoundException(`Unknown agent: ${agentKey}`);
    }
    return agent;
  }

  async createTask(input: CreateTaskInput): Promise<Task> {
    this.assertAgentExists(input.agentKey);
    const task = await this.repo.create(input);
    await this.audit.record({ actorType: 'system', actorId: input.requestedBy, action: 'task.created', entityType: 'task', entityId: task.id, metadata: { agentKey: input.agentKey, type: input.type, projectId: input.projectId ?? null } });
    return task;
  }

  async getTask(agentKey: AgentKey, id: string): Promise<Task> {
    this.assertAgentExists(agentKey);
    const task = await this.repo.findById(id);
    if (!task || task.agentKey !== agentKey) {
      throw new NotFoundException(`Task ${id} not found for agent ${agentKey}`);
    }
    return task;
  }

  async listTasks(agentKey: AgentKey, status?: TaskStatus): Promise<Task[]> {
    this.assertAgentExists(agentKey);
    return this.repo.findByAgent(agentKey, status);
  }

  async getCapabilities(agentKey: AgentKey): Promise<string[]> {
    return this.assertAgentExists(agentKey).capabilities;
  }

  async claimNext(agentKey?: AgentKey): Promise<Task | null> {
    const task = await this.repo.claimNext(agentKey);
    if (task) {
      await this.audit.record({ actorType: 'system', actorId: 'task-worker', action: 'task.claimed', entityType: 'task', entityId: task.id, metadata: { agentKey: task.agentKey, attempt: (task as Task & { attemptCount?: number }).attemptCount ?? null } });
    }
    return task;
  }

  async releaseExpiredLeases(): Promise<number> { return this.repo.releaseExpiredLeases(); }

  async updateStatus(
    id: string,
    status: TaskStatus,
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task> {
    const task = await this.repo.updateStatus(id, status, patch);
    await this.audit.record({ actorType: 'system', actorId: task.requestedBy, action: 'task.status_changed', entityType: 'task', entityId: task.id, metadata: { status, agentKey: task.agentKey } });
    return task;
  }
}
