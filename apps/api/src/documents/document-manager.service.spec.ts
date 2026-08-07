import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DocumentManagerModule } from './document-manager.module';
import { DocumentManagerService } from './document-manager.service';

describe('DocumentManagerService', () => {
  let docService: DocumentManagerService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DocumentManagerModule],
    }).compile();

    docService = moduleRef.get(DocumentManagerService);
  });

  it('creates project Drive folder hierarchy matching spec §11', async () => {
    const res = await docService.setupProjectDriveFolder({
      businessName: 'Acme Corp',
      projectSlug: 'acme-website',
    });

    expect(res.rootPath).toBe('Customers/Acme Corp/Projects/acme-website');
    expect(res.subfolders).toContain('Customers/Acme Corp/Projects/acme-website/Invoices');
    expect(res.subfolders).toContain('Customers/Acme Corp/Projects/acme-website/Contracts');
  });

  it('registers a document and version record', async () => {
    const res = await docService.registerDocument({
      title: 'BRD Document — Acme',
      source: 'generated',
      mimeType: 'application/pdf',
      ocrText: 'Extracted text for search embeddings',
    });

    expect(res.document.id).toBeDefined();
    expect(res.version.version).toBe(1);
    expect(res.version.ocrText).toContain('Extracted text');
  });

  it('validates input params', async () => {
    await expect(docService.setupProjectDriveFolder({ businessName: '', projectSlug: '' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
