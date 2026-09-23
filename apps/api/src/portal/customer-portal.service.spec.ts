import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { CustomerPortalModule } from './customer-portal.module';
import { CustomerPortalService } from './customer-portal.service';

describe('CustomerPortalService', () => {
  let portalService: CustomerPortalService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, CustomerPortalModule],
    }).compile();

    portalService = moduleRef.get(CustomerPortalService);
  });

  it('provisions portal token and generates SVG QR code', async () => {
    const res = await portalService.provisionPortal({
      projectId: 'proj-501',
      projectName: 'SAXI E-Commerce Portal',
      customerName: 'Thabo Mokoena',
    });

    expect(res.portalToken).toBeDefined();
    expect(res.portalUrl).toContain('proj-501');
    expect(res.qrCodeUrl).toContain('svg');
  });

  it('fetches portal timeline overview for project with valid token', async () => {
    const provisioned = await portalService.provisionPortal({ projectId: 'proj-1001', projectName: 'Existing Project', customerName: 'Existing Customer' });
    const overview = await portalService.getPortalOverview('proj-1001', provisioned.portalToken);
    expect(overview.projectId).toBe('proj-1001');
    expect(overview.milestones.length).toBeGreaterThan(0);
  });

  it('rejects unauthorized access without valid token', async () => {
    await expect(portalService.getPortalOverview('proj-1001', 'invalid-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
