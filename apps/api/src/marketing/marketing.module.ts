import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { DirectorModule } from '../director/director.module';
import { MarketingController } from './marketing.controller';
import { MarketingService } from './marketing.service';
import { ContentCreatorService } from './content-creator.service';
import { BrandGuardianService } from './brand-guardian.service';
import { SeoService } from './seo.service';
import { SocialMediaService } from './social-media.service';

@Module({
  imports: [AgentsModule, DirectorModule],
  controllers: [MarketingController],
  providers: [
    MarketingService,
    ContentCreatorService,
    BrandGuardianService,
    SeoService,
    SocialMediaService,
  ],
  exports: [
    MarketingService,
    ContentCreatorService,
    BrandGuardianService,
    SeoService,
    SocialMediaService,
  ],
})
export class MarketingModule {}
