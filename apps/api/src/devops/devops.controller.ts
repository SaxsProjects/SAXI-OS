import { Body, Controller, Post } from '@nestjs/common';
import { DevOpsService, DeployInput } from './devops.service';

interface PushGithubBody {
  projectId: string;
  commitHash: string;
  branch?: string;
}

interface BuildDockerBody {
  projectId: string;
  tag: string;
}

@Controller('devops')
export class DevOpsController {
  constructor(private readonly devopsService: DevOpsService) {}

  @Post('push')
  pushGithub(@Body() body: PushGithubBody) {
    return this.devopsService.pushGithub(body.projectId, body.commitHash, body.branch);
  }

  @Post('build')
  buildDocker(@Body() body: BuildDockerBody) {
    return this.devopsService.buildDockerImage(body.projectId, body.tag);
  }

  @Post('deploy')
  deployVercel(@Body() body: DeployInput) {
    return this.devopsService.deployVercel(body);
  }
}
