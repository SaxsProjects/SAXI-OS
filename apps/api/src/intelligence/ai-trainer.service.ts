import { Injectable, BadRequestException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';

export interface DecisionFeedbackInput {
  approvalId: string;
  decision: 'approved' | 'rejected';
  note?: string;
}

@Injectable()
export class AiTrainerService {
  constructor(
    private readonly tasksService: TasksService,
    private readonly directorService: DirectorService,
  ) {}

  async learnFromDecision(input: DecisionFeedbackInput) {
    if (!input.approvalId || !input.decision) {
      throw new BadRequestException('approvalId and decision are required');
    }

    const approval = await this.directorService.getApproval(input.approvalId);
    if (!approval) {
      throw new BadRequestException(`Approval ${input.approvalId} not found`);
    }

    const task = await this.tasksService.createTask({
      agentKey: 'ai-trainer',
      type: 'learn_from_decision',
      payload: { approvalId: input.approvalId, decision: input.decision, note: input.note },
      requestedBy: 'system',
    });

    const adjustment = {
      targetAgent: approval.agentKey,
      feedbackType: input.decision,
      ruleUpdated: input.decision === 'approved' ? 'Reinforce pricing threshold' : 'Adjust discount limit',
      note: input.note ?? 'Learned from owner decision feedback',
      adjustedAt: new Date().toISOString(),
    };

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: adjustment,
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, adjustment };
  }
}
