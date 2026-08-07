import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CustomerPortalService, ProvisionPortalInput } from './customer-portal.service';

@Controller('portal')
export class CustomerPortalController {
  constructor(private readonly portalService: CustomerPortalService) {}

  @Post('provision')
  provision(@Body() body: ProvisionPortalInput) {
    return this.portalService.provisionPortal(body);
  }

  @Get(':projectId')
  getOverview(@Param('projectId') projectId: string) {
    return this.portalService.getPortalOverview(projectId);
  }
}
