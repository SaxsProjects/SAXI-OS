import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DevModule } from './dev.module';
import { DeveloperCoordinatorService } from './developer-coordinator.service';
import { CodeReviewService } from './code-review.service';

describe('DeveloperCoordinator & CodeReview Services', () => {
  let devCoordService: DeveloperCoordinatorService;
  let codeReviewService: CodeReviewService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DevModule],
    }).compile();

    devCoordService = moduleRef.get(DeveloperCoordinatorService);
    codeReviewService = moduleRef.get(CodeReviewService);
  });

  it('creates development brief for project feature', async () => {
    const res = await devCoordService.createDevelopmentBrief(
      {
        projectId: 'proj-701',
        featureTitle: 'Invoice PDF Download',
        userStories: ['As a customer, I want to download invoice PDFs from my portal.'],
      },
      'pm-agent',
    );

    expect(res.brief.id).toBeDefined();
    expect(res.brief.title).toBe('Invoice PDF Download');
    expect(res.brief.targetFiles.length).toBeGreaterThan(0);
  });

  it('dispatches spec to Claude Code', async () => {
    const res = await devCoordService.sendSpecToClaudeCode('brief-701', 'proj-701');
    expect(res.promptPackage.status).toBe('dispatched');
    expect(res.promptPackage.prompt).toContain('brief-701');
  });

  it('performs 6-point code review on pull request', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-42',
      projectId: 'proj-701',
      modifiedFiles: ['apps/api/src/finance/finance.service.ts'],
    });

    expect(res.approved).toBe(true);
    expect(res.reviewDetails).toHaveLength(6);
  });

  it('validates input parameters', async () => {
    await expect(
      devCoordService.createDevelopmentBrief(
        { projectId: '', featureTitle: '', userStories: [] },
        'user',
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
