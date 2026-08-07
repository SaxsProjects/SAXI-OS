import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { SalesService } from '../src/sales/sales.service';
import { BusinessAnalystService } from '../src/sales/business-analyst.service';
import { FinanceService } from '../src/finance/finance.service';
import { DirectorService } from '../src/director/director.service';
import { DocumentManagerService } from '../src/documents/document-manager.service';
import { CustomerPortalService } from '../src/portal/customer-portal.service';
import { DeveloperCoordinatorService } from '../src/dev/developer-coordinator.service';
import { CodeReviewService } from '../src/dev/code-review.service';
import { QaService } from '../src/qa/qa.service';
import { DevOpsService } from '../src/devops/devops.service';
import { MarketingService } from '../src/marketing/marketing.service';
import { ContentCreatorService } from '../src/marketing/content-creator.service';
import { BrandGuardianService } from '../src/marketing/brand-guardian.service';
import { SocialMediaService } from '../src/marketing/social-media.service';
import { SeoService } from '../src/marketing/seo.service';
import { KnowledgeBaseService } from '../src/intelligence/knowledge-base.service';
import { AnalyticsService } from '../src/intelligence/analytics.service';
import { DataAnalystService } from '../src/intelligence/data-analyst.service';
import { AiTrainerService } from '../src/intelligence/ai-trainer.service';

describe('SAXI OS — End-to-End 15-Agent System Verification', () => {
  let moduleRef: TestingModule;

  let salesService: SalesService;
  let baService: BusinessAnalystService;
  let financeService: FinanceService;
  let directorService: DirectorService;
  let documentManagerService: DocumentManagerService;
  let customerPortalService: CustomerPortalService;
  let devCoordinatorService: DeveloperCoordinatorService;
  let codeReviewService: CodeReviewService;
  let qaService: QaService;
  let devOpsService: DevOpsService;
  let marketingService: MarketingService;
  let contentCreatorService: ContentCreatorService;
  let brandGuardianService: BrandGuardianService;
  let socialMediaService: SocialMediaService;
  let seoService: SeoService;
  let kbService: KnowledgeBaseService;
  let analyticsService: AnalyticsService;
  let dataAnalystService: DataAnalystService;
  let aiTrainerService: AiTrainerService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    salesService = moduleRef.get(SalesService);
    baService = moduleRef.get(BusinessAnalystService);
    financeService = moduleRef.get(FinanceService);
    directorService = moduleRef.get(DirectorService);
    documentManagerService = moduleRef.get(DocumentManagerService);
    customerPortalService = moduleRef.get(CustomerPortalService);
    devCoordinatorService = moduleRef.get(DeveloperCoordinatorService);
    codeReviewService = moduleRef.get(CodeReviewService);
    qaService = moduleRef.get(QaService);
    devOpsService = moduleRef.get(DevOpsService);
    marketingService = moduleRef.get(MarketingService);
    contentCreatorService = moduleRef.get(ContentCreatorService);
    brandGuardianService = moduleRef.get(BrandGuardianService);
    socialMediaService = moduleRef.get(SocialMediaService);
    seoService = moduleRef.get(SeoService);
    kbService = moduleRef.get(KnowledgeBaseService);
    analyticsService = moduleRef.get(AnalyticsService);
    dataAnalystService = moduleRef.get(DataAnalystService);
    aiTrainerService = moduleRef.get(AiTrainerService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('executes complete 15-agent project lifecycle from lead to marketing & AI training', async () => {
    // 1. Sales Agent handles lead
    const leadRes = await salesService.handleLead({
      businessName: 'Apex Financial Services',
      contactName: 'Sarah Jenkins',
      email: 'sarah@apexfin.co.za',
      phone: '+27821234567',
      serviceInterest: 'Custom Client Portal and Loan Application System',
    });
    expect(leadRes.taskId).toBeDefined();

    // 2. Finance Agent & Operations Director Gate for Invoice (> ZAR 5,000)
    const invoiceRes = await financeService.createInvoiceTask(
      {
        projectId: 'proj-apex-001',
        invoiceNumber: 'INV-2026-001',
        type: 'deposit',
        subtotal: 45000,
        tax: 6750,
        total: 51750,
      },
      'sales',
    );
    expect(invoiceRes.status).toBe('needs_approval');
    expect(invoiceRes.approval).toBeDefined();
    if (invoiceRes.approval) {
      await directorService.decide(invoiceRes.approval.id, 'approve', 'Approved invoice');
    }

    // 3. Business Analyst Agent conducts requirements interview
    const baRes = await baService.processRequirementsInterview(
      {
        customerId: 'cust-apex-001',
        businessName: 'Apex Financial Services',
        goals: 'Automate loan approvals and instant document verification',
        targetAudience: 'Financial services applicants',
      },
      'sales',
    );
    expect(baRes.srs.title).toContain('Apex Financial Services');

    // 4. Document Manager Agent organizes Google Drive hierarchy
    const docRes = await documentManagerService.setupProjectDriveFolder({
      businessName: 'Apex Financial Services',
      projectSlug: 'loan-application-portal',
    });
    expect(docRes.subfolders).toContain('Customers/Apex Financial Services/Projects/loan-application-portal/Invoices');

    // 5. Customer Portal Agent provisions portal token & QR code
    const portalRes = await customerPortalService.provisionPortal({
      projectId: 'proj-apex-001',
      projectName: 'Loan Application Portal',
      customerName: 'Sarah Jenkins',
    });
    expect(portalRes.portalToken).toBeDefined();
    expect(portalRes.qrCodeUrl).toBeDefined();

    // 6. Developer Coordinator Agent creates brief
    const devBrief = await devCoordinatorService.createDevelopmentBrief(
      {
        projectId: 'proj-apex-001',
        featureTitle: 'Customer Dashboard & ID Upload',
        userStories: ['As a customer I want to upload my ID document'],
      },
      'ba',
    );
    expect(devBrief.brief.id).toBeDefined();

    // 7. Code Review Agent reviews PR
    const codeReview = await codeReviewService.reviewPullRequest({
      pullRequestId: 'pr-42',
      projectId: 'proj-apex-001',
      modifiedFiles: ['apps/web/app/page.tsx'],
    });
    expect(codeReview.approved).toBe(true);

    // 8. QA Agent executes 12-point QA gate
    const qaResult = await qaService.verifyProject('proj-apex-001');
    expect(qaResult.status).toBe('pass');
    expect(qaResult.criteriaChecks).toHaveLength(12);

    // 9. DevOps Agent triggers Production Deployment -> Operations Director Gate
    const deployRes = await devOpsService.deployVercel({
      projectId: 'proj-apex-001',
      targetEnvironment: 'production',
      commitHash: 'git-37d4fc9',
    });
    expect(deployRes.status).toBe('needs_approval');
    expect(deployRes.approval).toBeDefined();
    if (deployRes.approval) {
      await directorService.decide(deployRes.approval.id, 'approve', 'Approved prod deploy');
    }

    // 10. Marketing Agent creates launch draft
    const mktPost = await marketingService.createPost({
      title: 'Apex Financial Launch',
      topic: 'Apex Financial Loan Application Portal',
      targetPlatform: 'linkedin',
    });
    expect(mktPost.draft.headline).toBeDefined();

    // 11. Content Creator Agent generates promotional asset
    const assetRes = await contentCreatorService.generateAsset({
      type: 'flyer',
      prompt: 'Apex Financial Loan Application Portal launch banner',
    });
    expect(assetRes.assetUrl).toContain('flyer');

    // 12. Brand Guardian Agent audits post content
    const brandAudit = await brandGuardianService.auditContent({
      content: 'Apex Financial launches automated loan application portal powered by SAXI OS.',
    });
    expect(brandAudit.compliant).toBe(true);

    // 13. Social Media Agent posts to LinkedIn -> Operations Director Gate
    const socialPub = await socialMediaService.publishPost({
      platform: 'linkedin',
      content: 'Apex Financial launches automated loan application portal powered by SAXI OS.',
    });
    expect(socialPub.status).toBe('needs_approval');
    await directorService.decide(socialPub.approval.id, 'approve', 'Approved LinkedIn post');

    // 14. SEO Agent optimizes landing page metadata
    const seoRes = await seoService.optimizePageSeo('https://apexfin.co.za', ['Loan Application', 'Financial Portal']);
    expect(seoRes.seoRecommendation.metaTitle).toContain('SAXI OS');

    // 15. Knowledge Base Agent stores policy & performs RAG search
    await kbService.storeArticle({
      category: 'service',
      title: 'Financial Portals Development Service',
      body: 'SAXI OS provides secure, compliant loan application portals.',
      tags: ['fintech', 'portal'],
    });
    const ragRes = await kbService.searchKbRAG('Financial Portals');
    expect(ragRes.results.length).toBeGreaterThan(0);

    // 16. Analytics Agent & Data Analyst Agent compute BI metrics
    const revReport = await analyticsService.generateRevenueReport('this_month');
    expect(revReport.report.totalRevenue).toBeGreaterThan(0);

    const ltvReport = await dataAnalystService.calculateLtv('cust-apex-001');
    expect(ltvReport.ltvReport.projectedLtv).toBeGreaterThan(0);

    // 17. AI Trainer Agent learns from owner decision feedback
    if (deployRes.approval) {
      const trainRes = await aiTrainerService.learnFromDecision({
        approvalId: deployRes.approval.id,
        decision: 'approved',
        note: 'Production deployment approved cleanly',
      });
      expect(trainRes.adjustment.targetAgent).toBe('devops');
    }
  });
});
