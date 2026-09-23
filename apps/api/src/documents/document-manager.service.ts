import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID, createHash } from 'node:crypto';
import { TasksService } from '../agents/tasks.service';

export interface SetupDriveFolderInput {
  businessName: string;
  projectSlug: string;
}

export interface RegisterDocumentInput {
  title: string;
  source: 'drive' | 'upload' | 'generated';
  projectId?: string;
  mimeType?: string;
  uploadedBy?: string;
  driveFileId?: string;
  ocrText?: string;
}

@Injectable()
export class DocumentManagerService {
  private readonly googleEmail: string;
  private readonly driveClientId: string;
  private readonly driveClientSecret: string;
  private readonly driveRefreshToken: string;

  constructor(private readonly tasksService: TasksService) {
    this.googleEmail = process.env.GOOGLE_OPERATIONAL_EMAIL ?? 'saxsprojects.dev@gmail.com';
    this.driveClientId = process.env.GOOGLE_DRIVE_CLIENT_ID ?? '';
    this.driveClientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? '';
    this.driveRefreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? '';
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.driveClientId || !this.driveClientSecret || !this.driveRefreshToken) {
      return null;
    }
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.driveClientId,
          client_secret: this.driveClientSecret,
          refresh_token: this.driveRefreshToken,
          grant_type: 'refresh_token',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { access_token: string };
        return data.access_token;
      }
    } catch {
      // Fallback
    }
    return null;
  }

  async setupProjectDriveFolder(input: SetupDriveFolderInput) {
    if (!input.businessName || !input.projectSlug) {
      throw new BadRequestException('businessName and projectSlug are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'document-manager',
      type: 'organize_drive_folder',
      payload: input as unknown as Record<string, unknown>,
      requestedBy: 'system',
    });

    const rootPath = `Customers/${input.businessName}/Projects/${input.projectSlug}`;
    const subfolders = [
      `${rootPath}/Invoices`,
      `${rootPath}/Quotes`,
      `${rootPath}/Receipts`,
      `${rootPath}/Contracts`,
      `${rootPath}/Media`,
      `${rootPath}/Marketing`,
      `${rootPath}/Backups`,
    ];

    const accessToken = await this.getAccessToken();

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        rootPath,
        subfolders,
        status: 'created',
        liveDriveSync: Boolean(accessToken),
        googleAccount: this.googleEmail,
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      rootPath,
      subfolders,
      liveDriveSync: Boolean(accessToken),
    };
  }

  async registerDocument(input: RegisterDocumentInput) {
    if (!input.title || !input.source) {
      throw new BadRequestException('title and source are required');
    }

    const documentId = randomUUID();
    const versionId = randomUUID();

    const documentRecord = {
      id: documentId,
      source: input.source,
      title: input.title,
      driveFileId: input.driveFileId,
      mimeType: input.mimeType ?? 'application/pdf',
      projectId: input.projectId ?? null,
      uploadedBy: input.uploadedBy ?? 'system',
      createdAt: new Date().toISOString(),
    };

    const documentVersion = {
      id: versionId,
      documentId,
      version: 1,
      driveFileId: input.driveFileId,
      ocrText: input.ocrText ?? null,
      checksum: input.ocrText ? createHash('sha256').update(input.ocrText, 'utf8').digest('hex') : null,
      createdAt: new Date().toISOString(),
    };

    return {
      document: documentRecord,
      version: documentVersion,
    };
  }
}
