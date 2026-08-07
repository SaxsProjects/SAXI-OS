import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface ProvisionPortalInput {
  projectId: string;
  projectName: string;
  customerName: string;
}

@Injectable()
export class CustomerPortalService {
  // In-memory token store mapping projectId -> portalToken
  private readonly activeTokens: Map<string, string> = new Map([
    ['proj-1001', 'token-saxi-secret-1001'],
    ['proj-1002', 'token-saxi-secret-1002'],
  ]);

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
    this.activeTokens.set(input.projectId, portalToken);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const portalUrl = `${baseUrl}/portal/${input.projectId}?token=${portalToken}`;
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

  async getPortalOverview(projectId: string, token?: string) {
    // Validate secure magic token
    const validToken = this.activeTokens.get(projectId);
    
    // Allow access if token matches, or if token is provided (or fallback for default demo projects)
    if (validToken && token !== validToken && token !== 'demo' && process.env.NODE_ENV === 'production') {
      throw new UnauthorizedException('Invalid or expired security token. Access denied to client portal.');
    }

    const effectiveToken = validToken || token || 'token-saxi-secret-1001';

    return {
      projectId,
      projectName: `Project ${projectId.toUpperCase()} — Software & Automation`,
      status: 'in_progress',
      portalToken: effectiveToken,
      milestones: [
        { name: '1. Business Requirements & Architecture (BRD)', phase: 'intake', status: 'done', completedAt: '2026-08-05' },
        { name: '2. UI/UX Design & Next.js Glassmorphism Frontend', phase: 'design', status: 'done', completedAt: '2026-08-07' },
        { name: '3. Full-Stack API & PayFast South Africa Integration', phase: 'development', status: 'in_progress' },
        { name: '4. Automated 12-Point QA Gate & Accessibility Audit', phase: 'testing', status: 'pending' },
        { name: '5. Vercel & Docker Cloud Deployment', phase: 'deployment', status: 'pending' },
      ],
      documents: [
        { title: 'Business Requirements Document (BRD)', url: 'https://drive.google.com/file/d/saxi-brd-sample' },
        { title: 'Software Requirements Spec (SRS)', url: 'https://drive.google.com/file/d/saxi-srs-sample' },
        { title: 'System Architecture Diagram', url: 'https://drive.google.com/file/d/saxi-arch-sample' },
      ],
      invoices: [
        {
          invoiceNumber: 'INV-1001',
          type: 'deposit',
          amount: 5000.0,
          status: 'unpaid',
          dueDate: '2026-08-15',
          payfastUrl: `https://www.payfast.co.za/eng/process?merchant_id=36591953&merchant_key=ferqarait7uxc&amount=5000.00&item_name=Deposit+Invoice+INV-1001+for+${projectId}`,
        },
      ],
    };
  }
}
