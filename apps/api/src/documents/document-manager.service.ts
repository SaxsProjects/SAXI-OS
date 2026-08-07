import { Injectable, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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
  constructor(private readonly tasksService: TasksService) {}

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

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: {
        rootPath,
        subfolders,
        status: 'created',
      },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      rootPath,
      subfolders,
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
      driveFileId: input.driveFileId ?? `drive-${documentId}`,
      mimeType: input.mimeType ?? 'application/pdf',
      projectId: input.projectId ?? null,
      uploadedBy: input.uploadedBy ?? 'system',
      createdAt: new Date().toISOString(),
    };

    const documentVersion = {
      id: versionId,
      documentId,
      version: 1,
      driveFileId: input.driveFileId ?? `drive-${documentId}`,
      ocrText: input.ocrText ?? null,
      checksum: 'sha256-mock-checksum',
      createdAt: new Date().toISOString(),
    };

    return {
      document: documentRecord,
      version: documentVersion,
    };
  }
}
