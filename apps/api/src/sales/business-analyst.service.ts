import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface RequirementsInterviewInput {
  customerId: string;
  businessName: string;
  goals: string;
  targetAudience: string;
  budget?: number;
  timeline?: string;
  stylePreference?: string;
  referenceSites?: string[];
}

@Injectable()
export class BusinessAnalystService {
  constructor(private readonly tasksService: TasksService) {}

  async processRequirementsInterview(input: RequirementsInterviewInput, requestedBy: string) {
    if (!input.customerId || !input.businessName || !input.goals) {
      throw new BadRequestException('customerId, businessName, and goals are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'business-analyst',
      type: 'run_requirements_interview',
      payload: input as unknown as Record<string, unknown>,
      requestedBy,
    });

    const projectId = randomUUID();
    const projectSlug = input.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const customerProfile = {
      id: randomUUID(),
      customerId: input.customerId,
      goals: input.goals,
      targetAudience: input.targetAudience,
      budget: input.budget ?? null,
      timeline: input.timeline ?? null,
      style: input.stylePreference ?? null,
      referenceSites: input.referenceSites ?? [],
      rawInterview: input,
      createdAt: new Date().toISOString(),
    };

    const brd = {
      title: `Business Requirements Document — ${input.businessName}`,
      projectSlug,
      objectives: input.goals,
      targetAudience: input.targetAudience,
      budget: input.budget,
      timeline: input.timeline,
    };

    const srs = {
      title: `Software Requirements Specification — ${input.businessName}`,
      functionalRequirements: ['Responsive web application layout', 'Owner administration dashboard', 'Customer project portal access', 'Invoice and quote tracking'],
      nonFunctionalRequirements: ['Responsive design', 'Accessibility target to be verified during QA', 'Transport security to be enforced by deployment configuration'],
      status: 'draft — requires customer validation and technical review',
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        projectId,
        projectSlug,
        customerProfile,
        brd,
        srs,
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      projectId,
      projectSlug,
      customerProfile,
      brd,
      srs,
    };
  }
}
