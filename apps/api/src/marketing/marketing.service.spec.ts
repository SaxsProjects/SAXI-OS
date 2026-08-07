import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { TasksService } from '../agents/tasks.service';
import { DirectorService } from '../director/director.service';
import { MarketingModule } from './marketing.module';
import { MarketingService } from './marketing.service';
import { ContentCreatorService } from './content-creator.service';
import { BrandGuardianService } from './brand-guardian.service';
import { SeoService } from './seo.service';
import { SocialMediaService } from './social-media.service';

describe('Growth Agents (Marketing, ContentCreator, BrandGuardian, Seo, SocialMedia)', () => {
  let marketingService: MarketingService;
  let contentCreatorService: ContentCreatorService;
  let brandGuardianService: BrandGuardianService;
  let seoService: SeoService;
  let socialMediaService: SocialMediaService;
  let tasksService: TasksService;
  let directorService: DirectorService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DirectorModule, MarketingModule],
    }).compile();

    marketingService = moduleRef.get(MarketingService);
    contentCreatorService = moduleRef.get(ContentCreatorService);
    brandGuardianService = moduleRef.get(BrandGuardianService);
    seoService = moduleRef.get(SeoService);
    socialMediaService = moduleRef.get(SocialMediaService);
    tasksService = moduleRef.get(TasksService);
    directorService = moduleRef.get(DirectorService);
  });

  it('creates marketing draft post', async () => {
    const res = await marketingService.createPost({
      title: 'AI Operating System Launch',
      topic: 'SAXI OS',
      targetPlatform: 'linkedin',
    });

    expect(res.draft.id).toBeDefined();
    expect(res.draft.headline).toContain('SAXI OS');
  });

  it('generates content creator image asset', async () => {
    const res = await contentCreatorService.generateAsset({
      type: 'flyer',
      prompt: 'Modern AI business operating system promotional flyer',
    });

    expect(res.assetId).toBeDefined();
    expect(res.assetUrl).toContain('flyer');
  });

  it('audits brand compliance via Brand Guardian', async () => {
    const res = await brandGuardianService.auditContent({
      content: 'SAXI OS provides automated business operations.',
    });

    expect(res.compliant).toBe(true);
    expect(res.auditChecks).toHaveLength(5);
  });

  it('optimizes SEO metadata and structured data', async () => {
    const res = await seoService.optimizePageSeo('https://saxi.co.za', ['AI OS', 'Business Automation']);
    expect(res.seoRecommendation.metaTitle).toContain('SAXI OS');
    expect(res.seoRecommendation.keywordDensityScore).toBe(94);
  });

  it('routes social media post publish through Brand Guardian audit and Operations Director approval gate', async () => {
    const res = await socialMediaService.publishPost({
      platform: 'linkedin',
      content: 'Automate your business with SAXI OS! Launching today.',
    });

    expect(res.status).toBe('needs_approval');
    expect(res.brandAudit.compliant).toBe(true);
    expect(res.approval).toBeDefined();

    // Verify task is in needs_approval status
    const task = await tasksService.getTask('social-media', res.task.id);
    expect(task.status).toBe('needs_approval');

    // Owner approves social post
    await directorService.decide(res.approval.id, 'approve', 'Approved for posting');

    const updatedTask = await tasksService.getTask('social-media', res.task.id);
    expect(updatedTask.status).toBe('queued');
  });

  it('validates input parameters', async () => {
    await expect(marketingService.createPost({ title: '', topic: '', targetPlatform: '' })).rejects.toThrow(
      BadRequestException,
    );
  });
});
