import { Body, Controller, Post } from '@nestjs/common';
import { QaService } from './qa.service';
import { TestingService } from './testing.service';

interface VerifyProjectBody {
  projectId: string;
}

interface RunTestBody {
  projectId: string;
  suiteType: 'unit' | 'integration' | 'accessibility' | 'performance' | 'security' | 'seo';
}

@Controller('qa')
export class QaController {
  constructor(
    private readonly qaService: QaService,
    private readonly testingService: TestingService,
  ) {}

  @Post('verify')
  verifyProject(@Body() body: VerifyProjectBody) {
    return this.qaService.verifyProject(body.projectId);
  }

  @Post('test')
  runTest(@Body() body: RunTestBody) {
    return this.testingService.runTestSuite(body.projectId, body.suiteType);
  }
}
