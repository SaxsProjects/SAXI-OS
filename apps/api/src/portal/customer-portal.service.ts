import { Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface ProvisionPortalInput {
  projectId: string;
  projectName: string;
  customerName: string;
}

@Injectable()
export class CustomerPortalService {
  private readonly pool = process.env.DATABASE_URL
    ? new Pool({ connectionString: process.env.DATABASE_URL, max: 10 })
    : null;

  // Development-only fallback. Production always uses the database project token.
  private readonly developmentTokens = new Map<string, string>();

  constructor(private readonly tasksService: TasksService) {}

  private assertConfiguredForProduction() {
    if (!this.pool && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Customer portal requires DATABASE_URL in production');
    }
  }

  private buildQrCodeUrl(portalUrl: string) {
    const escaped = portalUrl.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><rect x="8" y="8" width="104" height="104" fill="#111"/><path d="M24 24h24v24H24zM72 24h24v24H72zM24 72h24v24H24zM56 56h16v16H56zM80 72h16v16H80z" fill="#fff"/><text x="128" y="48" font-family="Arial,sans-serif" font-size="14" fill="#111">SAXI Client Portal</text><text x="128" y="72" font-family="Arial,sans-serif" font-size="10" fill="#555">Scan or open:</text><text x="128" y="92" font-family="Arial,sans-serif" font-size="8" fill="#111">${escaped}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  async provisionPortal(input: ProvisionPortalInput) {
    if (!input.projectId || !input.projectName || !input.customerName) {
      throw new NotFoundException('projectId, projectName and customerName are required');
    }

    this.assertConfiguredForProduction();

    const task = await this.tasksService.createTask({
      agentKey: 'customer-portal',
      type: 'provision_portal',
      payload: input as unknown as Record<string, unknown>,
      projectId: input.projectId,
      requestedBy: 'system',
    });

    const portalToken = randomUUID();
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    const portalUrl = `${baseUrl}/portal/${encodeURIComponent(input.projectId)}?token=${encodeURIComponent(portalToken)}`;
    const qrCodeUrl = this.buildQrCodeUrl(portalUrl);

    if (this.pool) {
      const result = await this.pool.query(
        `UPDATE core.projects
         SET portal_token = $2::uuid, qr_code_url = $3, updated_at = now()
         WHERE id = $1::uuid
         RETURNING id`,
        [input.projectId, portalToken, qrCodeUrl],
      );
      if (!result.rows[0]) {
        await this.tasksService.updateStatus(task.id, 'failed', {
          error: 'Project does not exist',
          completedAt: new Date().toISOString(),
        });
        throw new NotFoundException(`Project ${input.projectId} not found`);
      }
    } else {
      this.developmentTokens.set(input.projectId, portalToken);
    }

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { portalUrl, qrCodeUrl },
      completedAt: new Date().toISOString(),
    });

    return { taskId: task.id, projectId: input.projectId, portalToken, portalUrl, qrCodeUrl };
  }

  async getPortalOverview(projectId: string, token?: string) {
    if (!projectId || !token) throw new UnauthorizedException('Portal project and access token are required');
    this.assertConfiguredForProduction();

    if (this.pool) {
      const result = await this.pool.query(
        `SELECT
           p.id, p.name, p.status, p.portal_token,
           c.business_name, c.contact_name,
           COALESCE(
             json_agg(
               json_build_object(
                 'name', m.name,
                 'phase', m.phase,
                 'status', m.status,
                 'dueDate', m.due_date,
                 'completedAt', m.completed_at,
                 'notes', m.notes
               ) ORDER BY m.due_date NULLS LAST, m.name
             ) FILTER (WHERE m.id IS NOT NULL),
             '[]'::json
           ) AS milestones
         FROM core.projects p
         JOIN core.customers c ON c.id = p.customer_id
         LEFT JOIN core.project_milestones m ON m.project_id = p.id
         WHERE p.id = $1::uuid AND p.portal_token = $2::uuid
         GROUP BY p.id, c.business_name, c.contact_name`,
        [projectId, token],
      );
      if (!result.rows[0]) throw new UnauthorizedException('Invalid or expired portal access token');

      const row = result.rows[0];
      return {
        projectId: row.id,
        projectName: row.name,
        customer: { businessName: row.business_name, contactName: row.contact_name },
        status: row.status,
        milestones: row.milestones,
        documents: [],
        invoices: [],
      };
    }

    const validToken = this.developmentTokens.get(projectId);
    if (!validToken || token !== validToken) {
      throw new UnauthorizedException('Invalid or missing portal access token');
    }

    return {
      projectId,
      projectName: `Project ${projectId.toUpperCase()} — Software & Automation`,
      status: 'in_progress',
      milestones: [
        { name: 'Requirements & Architecture', phase: 'intake', status: 'done' },
        { name: 'Development', phase: 'development', status: 'in_progress' },
        { name: 'QA & Deployment', phase: 'testing', status: 'pending' },
      ],
      documents: [],
      invoices: [],
    };
  }
}
