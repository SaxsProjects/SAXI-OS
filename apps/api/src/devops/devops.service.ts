import { Injectable, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';

export interface DeployInput {
  projectId: string;
  targetEnvironment: 'preview' | 'production';
  commitHash: string;
}

@Injectable()
export class DevOpsService {
  private readonly githubToken = process.env.GITHUB_TOKEN ?? '';
  private readonly vercelToken = process.env.VERCEL_TOKEN ?? '';
  constructor(private readonly tasksService: TasksService, private readonly directorService: DirectorService) {}

  async pushGithub(projectId: string, commitHash: string, branch = 'main') {
    const task = await this.tasksService.createTask({ agentKey: 'devops', type: 'push_github', payload: { projectId, commitHash, branch }, projectId, requestedBy: 'system' });
    if (!this.githubToken) {
      await this.tasksService.updateStatus(task.id, 'failed', { error: 'GITHUB_TOKEN is not configured', completedAt: new Date().toISOString() });
      throw new ServiceUnavailableException('GitHub integration is not configured');
    }
    try {
      const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_OWNER ?? 'saxs-14'}/${projectId}/git/refs/heads/${branch}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${this.githubToken}`, 'User-Agent': 'SAXI-OS-DevOps', Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha: commitHash }),
      });
      if (!response.ok) {
        const detail = await response.text();
        await this.tasksService.updateStatus(task.id, 'failed', { error: `GitHub returned ${response.status}: ${detail.slice(0, 500)}`, completedAt: new Date().toISOString() });
        throw new BadRequestException('GitHub push failed');
      }
      await this.tasksService.updateStatus(task.id, 'completed', { result: { pushed: true, branch, commitHash }, completedAt: new Date().toISOString() });
      return { taskId: task.id, pushed: true, branch, commitHash, status: 'completed' };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      await this.tasksService.updateStatus(task.id, 'failed', { error: error instanceof Error ? error.message : 'GitHub request failed', completedAt: new Date().toISOString() });
      throw new BadRequestException('GitHub push failed');
    }
  }

  async buildDockerImage(projectId: string, tag: string) {
    const task = await this.tasksService.createTask({ agentKey: 'devops', type: 'build_docker_image', payload: { projectId, tag }, projectId, requestedBy: 'system' });
    await this.tasksService.updateStatus(task.id, 'failed', { error: 'Docker execution worker is not configured; no fake success is reported.', completedAt: new Date().toISOString() });
    throw new ServiceUnavailableException('Docker execution worker is not configured');
  }

  async deployVercel(input: DeployInput) {
    if (!input.projectId || !input.targetEnvironment || !input.commitHash) throw new BadRequestException('projectId, targetEnvironment, and commitHash are required');
    const task = await this.tasksService.createTask({ agentKey: 'devops', type: 'deploy_vercel', payload: input as unknown as Record<string, unknown>, projectId: input.projectId, requestedBy: 'system' });

    if (input.targetEnvironment === 'production') {
      const approval = await this.directorService.requestApproval({
        taskId: task.id, agentKey: 'devops',
        title: `Approve Production Deployment — Project ${input.projectId}`,
        summary: `Promote commit ${input.commitHash} to Production on Vercel.`,
        payload: input as unknown as Record<string, unknown>, notifyChannel: 'dashboard',
      });
      return { task, approval, status: 'needs_approval' };
    }

    if (!this.vercelToken) {
      await this.tasksService.updateStatus(task.id, 'failed', { error: 'VERCEL_TOKEN is not configured', completedAt: new Date().toISOString() });
      throw new ServiceUnavailableException('Vercel integration is not configured');
    }

    try {
      const response = await fetch('https://api.vercel.com/v13/deployments', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.vercelToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `saxi-${input.projectId}`, target: 'preview', gitSource: { type: 'github', repo: `${process.env.GITHUB_OWNER ?? 'saxs-14'}/${input.projectId}`, ref: input.commitHash } }),
      });
      if (!response.ok) {
        const detail = await response.text();
        await this.tasksService.updateStatus(task.id, 'failed', { error: `Vercel returned ${response.status}: ${detail.slice(0, 500)}`, completedAt: new Date().toISOString() });
        throw new BadRequestException('Vercel deployment failed');
      }
      const data = await response.json() as { url?: string };
      if (!data.url) throw new Error('Vercel did not return a deployment URL');
      const deploymentUrl = `https://${data.url}`;
      await this.tasksService.updateStatus(task.id, 'completed', { result: { deploymentUrl, targetEnvironment: 'preview', commitHash: input.commitHash }, completedAt: new Date().toISOString() });
      return { task: await this.tasksService.getTask('devops', task.id), deploymentUrl, status: 'completed' };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      await this.tasksService.updateStatus(task.id, 'failed', { error: error instanceof Error ? error.message : 'Vercel deployment failed', completedAt: new Date().toISOString() });
      throw new BadRequestException('Vercel deployment failed');
    }
  }
}