import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { DirectorService } from './director.service';

interface DecisionBody {
  decision: 'approve' | 'reject';
  note?: string;
}

@Controller('director')
export class DirectorController {
  constructor(private readonly directorService: DirectorService) {}

  @Get('agents')
  agents() {
    return this.directorService.listAgents();
  }

  @Get('approvals')
  approvals(@Query('status') status?: 'pending' | 'approved' | 'rejected') {
    return this.directorService.listApprovals(status ?? 'pending');
  }

  @Post('approvals/:id/decision')
  decide(@Param('id') id: string, @Body() body: DecisionBody) {
    return this.directorService.decide(id, body.decision, body.note);
  }
}
