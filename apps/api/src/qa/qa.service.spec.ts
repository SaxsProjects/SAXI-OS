import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { QaModule } from './qa.module';
import { QaService } from './qa.service';
import { TestingService } from './testing.service';

describe('Qa & Testing Services', () => {
  let qaService: QaService;
  let testingService: TestingService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, QaModule],
    }).compile();

    qaService = moduleRef.get(QaService);
    testingService = moduleRef.get(TestingService);
  });

  it('runs individual test suite via TestingService', async () => {
    const res = await testingService.runTestSuite('proj-801', 'accessibility');
    expect(res.status).toBe('failed');
    expect(res.message).toMatch(/real test runner/i);
  });

  it('enforces 12-point QA verification gate matching spec §13', async () => {
    const res = await qaService.verifyProject('proj-801');
    expect(res.status).toBe('not_verified');
    expect(res.suites).toHaveLength(3);
  });

  it('validates projectId param', async () => {
    await expect(qaService.verifyProject('')).rejects.toThrow(BadRequestException);
  });
});
