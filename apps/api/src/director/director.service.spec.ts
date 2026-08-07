import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorModule } from './director.module';
import { DirectorService } from './director.service';

describe('DirectorService', () => {
  let directorService: DirectorService;
  let tasksService: TasksService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule] }).compile();
    directorService = moduleRef.get(DirectorService);
    tasksService = moduleRef.get(TasksService);
  });

  it('lists all 27 registered agents', () => {
    expect(directorService.listAgents()).toHaveLength(27);
  });

  it('requesting approval sets the task to needs_approval', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('needs_approval');
  });

  it('approving resumes the task to queued', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    const approval = await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    await directorService.decide(approval.id, 'approve');
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('queued');
  });

  it('rejecting cancels the task', async () => {
    const task = await tasksService.createTask({ agentKey: 'finance', type: 'send_quote', requestedBy: 'sales-agent' });
    const approval = await directorService.requestApproval({ taskId: task.id, agentKey: 'finance', title: 'Send quote Q-1001' });
    await directorService.decide(approval.id, 'reject', 'Price too low');
    const updated = await tasksService.getTask('finance', task.id);
    expect(updated.status).toBe('cancelled');
  });

  it('throws on deciding an unknown approval', async () => {
    await expect(
      directorService.decide('00000000-0000-0000-0000-000000000000', 'approve'),
    ).rejects.toThrow(NotFoundException);
  });
});
