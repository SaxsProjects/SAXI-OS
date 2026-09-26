import { Test } from '@nestjs/testing';
import { AgentsModule } from '../agents/agents.module';
import { DevModule } from './dev.module';
import { CodeReviewService } from './code-review.service';

describe('CodeReviewService', () => {
  let codeReviewService: CodeReviewService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DevModule],
    }).compile();

    codeReviewService = moduleRef.get(CodeReviewService);
  });

  it('approves a real, clean file after actually inspecting its content', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-1',
      projectId: 'proj-1',
      modifiedFiles: ['apps/api/src/finance/finance.service.ts'],
    });

    expect(res.approved).toBe(true);
    const security = res.reviewDetails.find((r) => r.check === 'review_security');
    expect(security?.status).toBe('pass');
  });

  it('fails the security check when a modified file contains a hardcoded secret', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-2',
      projectId: 'proj-1',
      modifiedFiles: ['apps/api/src/dev/__fixtures__/insecure-example.ts'],
    });

    expect(res.approved).toBe(false);
    const security = res.reviewDetails.find((r) => r.check === 'review_security');
    expect(security?.status).toBe('fail');
    expect(security?.note).toContain('insecure-example.ts');
  });

  it('fails the complexity check for a file with high branching density', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-3',
      projectId: 'proj-1',
      modifiedFiles: ['apps/api/src/dev/__fixtures__/complex-example.ts'],
    });

    const complexity = res.reviewDetails.find((r) => r.check === 'review_complexity');
    expect(complexity?.status).toBe('fail');
  });

  it('fails the architecture check when a frontend file accesses the database directly', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-4',
      projectId: 'proj-1',
      modifiedFiles: ['apps/web/__fixtures__/frontend-db-access.tsx'],
    });

    const architecture = res.reviewDetails.find((r) => r.check === 'review_architecture');
    expect(architecture?.status).toBe('fail');
  });

  it('reports not_verified rather than a fake pass when a modified file cannot be read', async () => {
    const res = await codeReviewService.reviewPullRequest({
      pullRequestId: 'PR-5',
      projectId: 'proj-1',
      modifiedFiles: ['apps/api/src/dev/__fixtures__/does-not-exist.ts'],
    });

    expect(res.approved).toBe(false);
    const security = res.reviewDetails.find((r) => r.check === 'review_security');
    expect(security?.status).toBe('not_verified');
  });
});
