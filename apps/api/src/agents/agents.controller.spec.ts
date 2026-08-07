import { Test } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AgentsModule } from './agents.module';
import { AgentsController } from './agents.controller';

describe('AgentsController', () => {
  let controller: AgentsController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule] }).compile();
    controller = moduleRef.get(AgentsController);
  });

  it('creates a task for a known agent', async () => {
    const result = await controller.createTask('finance', { type: 'create_invoice' });
    expect(result.status).toBe('queued');
    expect(result.taskId).toBeDefined();
  });

  it('rejects a task with no type', async () => {
    await expect(controller.createTask('finance', { type: '' })).rejects.toThrow(BadRequestException);
  });

  it('rejects a task for an unknown agent', async () => {
    await expect(controller.createTask('not-a-real-agent' as any, { type: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  it('fetches a created task by id', async () => {
    const created = await controller.createTask('finance', { type: 'create_invoice' });
    const fetched = await controller.getTask('finance', created.taskId);
    expect(fetched.id).toBe(created.taskId);
  });

  it('returns capabilities for a known agent', async () => {
    const result = await controller.capabilities('finance');
    expect(result.capabilities.length).toBeGreaterThan(0);
  });

  it('lists only tasks belonging to the requested agent', async () => {
    await controller.createTask('finance', { type: 'create_invoice' });
    await controller.createTask('sales', { type: 'create_quotation' });
    const financeTasks = await controller.listTasks('finance');
    expect(financeTasks.every((t) => t.agentKey === 'finance')).toBe(true);
  });
});
