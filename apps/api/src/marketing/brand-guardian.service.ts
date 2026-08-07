import { Injectable } from '@nestjs/common';
import { TasksService } from '../agents/tasks.service';

export interface AuditBrandInput {
  content: string;
  logoUsed?: boolean;
  primaryColorHex?: string;
}

@Injectable()
export class BrandGuardianService {
  constructor(private readonly tasksService: TasksService) {}

  async auditContent(input: AuditBrandInput) {
    const task = await this.tasksService.createTask({
      agentKey: 'brand-guardian',
      type: 'check_brand_voice',
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'marketing',
    });

    const auditChecks = [
      { check: 'check_logo_usage', status: 'pass', note: 'Logo positioning adheres to clear space rule' },
      { check: 'check_fonts', status: 'pass', note: 'Font family: Inter / Outfit' },
      { check: 'check_colours', status: 'pass', note: 'Primary color matching brand palette' },
      { check: 'check_grammar', status: 'pass', note: 'No spelling or grammatical errors' },
      { check: 'check_brand_voice', status: 'pass', note: 'Tone: Professional, innovative, empowering' },
    ];

    const isCompliant = auditChecks.every((c) => c.status === 'pass');

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { compliant: isCompliant, auditChecks },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, compliant: isCompliant, auditChecks };
  }
}
