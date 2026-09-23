import { AgentKey, Task, TaskStatus } from '@saxi-os/agent-contracts';

export interface CreateTaskInput {
  agentKey: AgentKey;
  type: string;
  payload?: Record<string, unknown>;
  priority?: number;
  projectId?: string | null;
  requestedBy: string;
}

export interface TasksRepository {
  create(input: CreateTaskInput): Promise<Task>;
  findById(id: string): Promise<Task | null>;
  findByAgent(agentKey: AgentKey, status?: TaskStatus): Promise<Task[]>;
  updateStatus(
    id: string,
    status: TaskStatus,
    patch?: Partial<Pick<Task, 'result' | 'error' | 'startedAt' | 'completedAt'>>,
  ): Promise<Task>;
  claimNext(agentKey?: AgentKey): Promise<Task | null>;
  releaseExpiredLeases(): Promise<number>;
}

export const TASKS_REPOSITORY = Symbol('TASKS_REPOSITORY');
