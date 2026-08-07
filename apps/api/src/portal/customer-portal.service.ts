import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface ProvisionPortalInput {
  projectId: string;
  projectName: string;
  customerName: string;
}

@Injectable()
export class CustomerPortalService {
  constructor(private readonly tasksService: TasksService) {}

  async provisionPortal(input: ProvisionPortalInput) {
    if (!input.projectId || !input.projectName) {
      throw new NotFoundException('projectId and projectName are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'customer-portal',
      type: 'provision_portal',
      payload: input as unknown as Record<string, unknown>,
      projectId: input.projectId,
      requestedBy: 'system',
    });

    const portalToken = randomUUID();
    const portalUrl = `http://saxi.localhost/portal/${input.projectId}?token=${portalToken}`;
    const qrCodeUrl = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="black"/><text x="10" y="50" fill="white" font-size="10">QR:${input.projectId}</text></svg>`;

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        portalToken,
        portalUrl,
        qrCodeUrl,
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      projectId: input.projectId,
      portalToken,
      portalUrl,
      qrCodeUrl,
    };
  }

  async getPortalOverview(projectId: string) {
    return {
      projectId,
      status: 'in_progress',
      milestones: [
        { name: 'Requirements & Architecture', phase: 'intake', status: 'done' },
        { name: 'UI/UX Design & Prototyping', phase: 'design', status: 'in_progress' },
        { name: 'Development & Integration', phase: 'development', status: 'pending' },
        { name: 'QA & Testing', phase: 'testing', status: 'pending' },
      ],
      documents: [
        { title: 'Business Requirements Document (BRD)', url: '#' },
        { title: 'Software Requirements Spec (SRS)', url: '#' },
      ],
      invoices: [],
    };
  }
}
