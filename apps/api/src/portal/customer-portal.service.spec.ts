import { Test } from '@nestjs/testing';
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

  it('fetches portal timeline overview for project', async () => {
    const overview = await portalService.getPortalOverview('proj-501');
    expect(overview.projectId).toBe('proj-501');
    expect(overview.milestones.length).toBeGreaterThan(0);
  });
});
