import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AgentKey, TaskStatus } from '@saxi-os/agent-contracts';
import { TasksService } from './tasks.service';

interface CreateTaskBody {
  type: string;
  payload?: Record<string, unknown>;
  priority?: number;
  projectId?: string;
}

@Controller('agents/:agentKey')
export class AgentsController {
  constructor(private readonly tasksService: TasksService) {}

  @Post('tasks')
  async createTask(@Param('agentKey') agentKey: AgentKey, @Body() body: CreateTaskBody) {
    if (!body?.type) {
      throw new BadRequestException('type is required');
    }
    const task = await this.tasksService.createTask({
      agentKey,
      type: body.type,
      payload: body.payload,
      priority: body.priority,
      projectId: body.projectId,
      requestedBy: 'owner',
    });
    return { taskId: task.id, status: task.status };
  }

  @Post('tasks/claim')
  async claimTask(@Param('agentKey') agentKey: AgentKey) {
    const task = await this.tasksService.claimNext(agentKey);
    return task ? { task, status: 'claimed' } : { task: null, status: 'empty' };
  }

  @Get('tasks/:id')
  async getTask(@Param('agentKey') agentKey: AgentKey, @Param('id') id: string) {
    return this.tasksService.getTask(agentKey, id);
  }

  @Get('tasks')
  async listTasks(@Param('agentKey') agentKey: AgentKey, @Query('status') status?: TaskStatus) {
    return this.tasksService.listTasks(agentKey, status);
  }

  @Get('health')
  async health(@Param('agentKey') agentKey: AgentKey) {
    await this.tasksService.getCapabilities(agentKey);
    return { status: 'ok', agentKey };
  }

  @Get('capabilities')
  async capabilities(@Param('agentKey') agentKey: AgentKey) {
    return { agentKey, capabilities: await this.tasksService.getCapabilities(agentKey) };
  }
}
