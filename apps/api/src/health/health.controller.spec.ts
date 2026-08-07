import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns status ok', () => {
    expect(controller.check().status).toBe('ok');
  });

  it('returns a valid ISO timestamp', () => {
    const { timestamp } = controller.check();
    expect(() => new Date(timestamp).toISOString()).not.toThrow();
  });
});
