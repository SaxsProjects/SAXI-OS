import { Injectable, BadRequestException } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';
import { FinanceService, CreateQuotePayload } from '../finance/finance.service';

export interface LeadInput {
  contactName: string;
  businessName: string;
  email: string;
  phone?: string;
  serviceInterest: string;
  notes?: string;
}

@Injectable()
export class SalesService {
  constructor(
    private readonly tasksService: TasksService,
    private readonly financeService: FinanceService,
  ) {}

  async handleLead(input: LeadInput) {
    if (!input.contactName || !input.email || !input.businessName) {
      throw new BadRequestException('contactName, email, and businessName are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'sales',
      type: 'handle_lead',
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'system',
    });

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        leadStatus: 'qualified',
        assignedTo: 'sales',
        notes: `Qualified lead for ${input.businessName} interested in ${input.serviceInterest}`,
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      leadStatus: 'qualified',
      contactName: input.contactName,
      businessName: input.businessName,
    };
  }

  async createQuotation(quotePayload: CreateQuotePayload) {
    return this.financeService.createQuoteTask(quotePayload, 'sales');
  }
}
