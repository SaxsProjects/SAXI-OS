import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { FinanceModule } from '../finance/finance.module';
import { SalesModule } from './sales.module';
import { SalesService } from './sales.service';
import { BusinessAnalystService } from './business-analyst.service';

describe('Sales & Business Analyst Services', () => {
  let salesService: SalesService;
  let baService: BusinessAnalystService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AgentsModule, DirectorModule, FinanceModule, SalesModule],
    }).compile();

    salesService = moduleRef.get(SalesService);
    baService = moduleRef.get(BusinessAnalystService);
  });

  it('records a new sales lead without falsely qualifying it', async () => {
    const res = await salesService.handleLead({
      contactName: 'Thabo Mokoena',
      businessName: 'Mokoena Tech',
      email: 'thabo@mokoenatech.co.za',
      serviceInterest: 'E-commerce platform',
    });

    expect(res.leadStatus).toBe('new');
    expect(res.businessName).toBe('Mokoena Tech');
  });

  it('validates required lead fields', async () => {
    await expect(
      salesService.handleLead({ contactName: '', businessName: '', email: '', serviceInterest: '' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('processes requirements interview and generates BRD & SRS documents', async () => {
    const res = await baService.processRequirementsInterview(
      {
        customerId: 'cust-201',
        businessName: 'Zonke Retail',
        goals: 'Build online store with inventory management',
        targetAudience: 'South African retail shoppers',
        budget: 45000,
        timeline: '6 weeks',
      },
      'customer',
    );

    expect(res.projectSlug).toBe('zonke-retail');
    expect(res.brd.title).toContain('Zonke Retail');
    expect(res.srs.functionalRequirements.length).toBeGreaterThan(0);
  });

  it('routes quote requests through Finance & Director approval gate', async () => {
    const quoteRes = await salesService.createQuotation({
      projectId: 'proj-301',
      customerId: 'cust-301',
      quoteNumber: 'Q-3001',
      subtotal: 35000,
      tax: 5250,
      total: 40250,
    });

    expect(quoteRes.status).toBe('needs_approval');
    expect(quoteRes.approval).toBeDefined();
  });
});
