import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';
import { DevOpsModule } from './devops.module';
import { DevOpsService } from './devops.service';

describe('DevOpsService', () => {
  let devopsService: DevOpsService;
  let tasksService: TasksService;
  let directorService: DirectorService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DirectorModule, DevOpsModule],
    }).compile();

    devopsService = moduleRef.get(DevOpsService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });

  it('deploys preview build to Vercel without approval gate', async () => {
    const res = await devopsService.deployVercel({
      projectId: 'proj-901',
      targetEnvironment: 'preview',
      commitHash: 'git-commit-abc1234',
    });

    expect(res.status).toBe('completed');
    expect(res.deploymentUrl).toContain('preview.vercel.app');
  });

  it('routes production Vercel deployment through Operations Director approval gate', async () => {
    const res = await devopsService.deployVercel({
      projectId: 'proj-902',
      targetEnvironment: 'production',
      commitHash: 'git-commit-def5678',
    });

    expect(res.status).toBe('needs_approval');
    expect(res.approval).toBeDefined();

    // Verify task is in needs_approval status
    const task = await tasksService.getTask('devops', res.task.id);
    expect(task.status).toBe('needs_approval');

    // Owner approves production deployment
    await directorService.decide(res.approval!.id, 'approve', 'Production ready');

    // Task transitions to queued for release
    const updatedTask = await tasksService.getTask('devops', res.task.id);
    expect(updatedTask.status).toBe('queued');
  });

  it('executes GitHub push and Docker build tasks', async () => {
    const pushRes = await devopsService.pushGithub('proj-901', 'git-commit-111', 'main');
    expect(pushRes.pushed).toBe(true);

    const buildRes = await devopsService.buildDockerImage('proj-901', 'v1.0.0');
    expect(buildRes.imageTag).toBe('saxi-os/proj-901:v1.0.0');
  });

  it('validates input params', async () => {
    await expect(
      devopsService.deployVercel({ projectId: '', targetEnvironment: 'preview', commitHash: '' }),
    ).rejects.toThrow(BadRequestException);
  });
});
