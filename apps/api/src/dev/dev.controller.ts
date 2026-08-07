import { Body, Controller, Post } from '@nestjs/common';
import { DeveloperCoordinatorService, CreateBriefInput } from './developer-coordinator.service';
import { CodeReviewService, CodeReviewInput } from './code-review.service';

@Controller('dev')
export class DevController {
  constructor(
    private readonly devCoordService: DeveloperCoordinatorService,
    private readonly codeReviewService: CodeReviewService,
  ) {}

  @Post('brief')
  createBrief(@Body() body: CreateBriefInput) {
    return this.devCoordService.createDevelopmentBrief(body, 'pm-agent');
  }

  @Post('review')
  reviewPullRequest(@Body() body: CodeReviewInput) {
    return this.codeReviewService.reviewPullRequest(body);
  }
}
