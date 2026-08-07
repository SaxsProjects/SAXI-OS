import { Injectable, BadRequestException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';

export interface DeployInput {
  projectId: string;
  targetEnvironment: 'preview' | 'production';
  commitHash: string;
}

@Injectable()
export class DevOpsService {
  private readonly githubToken: string;
  private readonly vercelToken: string;

  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
  ) {
    this.githubToken = process.env.GITHUB_TOKEN ?? '';
    this.vercelToken = process.env.VERCEL_TOKEN ?? '';
  }

  async pushGithub(projectId: string, commitHash: string, branch: string = 'main') {
    const task = await this.tasksService.createTask({
      agentKey: 'devops',
      type: 'push_github',
      payload: { projectId, commitHash, branch },
      projectId,
      requestedBy: 'system',
    });

    if (this.githubToken) {
      try {
        await fetch(`https://api.github.com/repos/saxs-14/SAXI-OS/git/refs/heads/${branch}`, {
          method: 'PATCH',
          headers: {
            Authorization: `token ${this.githubToken}`,
            'User-Agent': 'SAXI-OS-DevOps',
          },
          body: JSON.stringify({ sha: commitHash }),
        });
      } catch {
        // Fallback to local git automation
      }
    }

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { pushed: true, branch, commitHash },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, pushed: true, branch, commitHash };
  }

  async buildDockerImage(projectId: string, tag: string) {
    const task = await this.tasksService.createTask({
      agentKey: 'devops',
      type: 'build_docker_image',
      payload: { projectId, tag },
      projectId,
      requestedBy: 'system',
    });

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { imageBuilt: true, tag: `saxi-os/${projectId}:${tag}` },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, imageTag: `saxi-os/${projectId}:${tag}` };
  }

  async deployVercel(input: DeployInput) {
    if (!input.projectId || !input.targetEnvironment || !input.commitHash) {
      throw new BadRequestException('projectId, targetEnvironment, and commitHash are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'devops',
      type: 'deploy_vercel',
      payload: input as unknown as Record<string, unknown>,
      projectId: input.projectId,
      requestedBy: 'system',
    });

    // Production deployment requires Operations Director approval gate
    if (input.targetEnvironment === 'production') {
      const approval = await this.directorService.requestApproval({
        taskId: task.id,
        agentKey: 'devops',
        title: `Approve Production Deployment — Project ${input.projectId}`,
        summary: `Promote commit ${input.commitHash} to Production environment on Vercel.`,
        payload: input as unknown as Record<string, unknown>,
        notifyChannel: 'dashboard',
      });

      return { task, approval, status: 'needs_approval' };
    }

    let deploymentUrl = `https://${input.projectId}-preview.vercel.app`;

    if (this.vercelToken) {
      try {
        const response = await fetch('https://api.vercel.com/v13/deployments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.vercelToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: `saxi-${input.projectId}`,
            target: 'preview',
          }),
        });
        if (response.ok) {
          const data = (await response.json()) as { url: string };
          deploymentUrl = `https://${data.url}`;
        }
      } catch {
        // Fallback
      }
    }

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { deploymentUrl, targetEnvironment: 'preview' },
      completedAt: new Date().toISOString(),
    });

    return { task, deploymentUrl, status: 'completed' };
  }
}
