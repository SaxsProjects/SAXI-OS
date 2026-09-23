import { Test } from '@nestjs/testing';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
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
    delete process.env.GITHUB_TOKEN;
    delete process.env.VERCEL_TOKEN;
    const moduleRef = await Test.createTestingModule({ imports: [AgentsModule, DirectorModule, DevOpsModule] }).compile();
    devopsService = moduleRef.get(DevOpsService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });

  it('fails honestly when preview deployment integration is not configured', async () => {
    await expect(devopsService.deployVercel({ projectId: 'proj-901', targetEnvironment: 'preview', commitHash: 'git-commit-abc1234' })).rejects.toThrow(ServiceUnavailableException);
  });

  it('routes production deployment through owner approval before external execution', async () => {
    const res = await devopsService.deployVercel({ projectId: 'proj-902', targetEnvironment: 'production', commitHash: 'git-commit-def5678' });
    expect(res.status).toBe('needs_approval');
    await directorService.decide(res.approval!.id, 'approve', 'Production ready');
    expect((await tasksService.getTask('devops', res.task.id)).status).toBe('queued');
  });

  it('fails honestly when GitHub integration is not configured', async () => {
    await expect(devopsService.pushGithub('proj-901', 'git-commit-111', 'main')).rejects.toThrow(ServiceUnavailableException);
  });

  it('fails honestly when Docker execution worker is unavailable', async () => {
    await expect(devopsService.buildDockerImage('proj-901', 'v1.0.0')).rejects.toThrow(ServiceUnavailableException);
  });

  it('validates deployment input', async () => {
    await expect(devopsService.deployVercel({ projectId: '', targetEnvironment: 'preview', commitHash: '' })).rejects.toThrow(BadRequestException);
  });
});