import { Body, Controller, Post } from '@nestjs/common';
import { MarketingService, CreatePostInput } from './marketing.service';
import { ContentCreatorService, GenerateAssetInput } from './content-creator.service';
import { SocialMediaService, PublishSocialInput } from './social-media.service';
import { BrandGuardianService, AuditBrandInput } from './brand-guardian.service';
import { SeoService } from './seo.service';

interface OptimizeSeoBody {
  url: string;
  targetKeywords: string[];
}

@Controller('marketing')
export class MarketingController {
  constructor(
    private readonly marketingService: MarketingService,
    private readonly contentCreatorService: ContentCreatorService,
    private readonly socialMediaService: SocialMediaService,
    private readonly brandGuardianService: BrandGuardianService,
    private readonly seoService: SeoService,
  ) {}

  @Post('posts')
  createPost(@Body() body: CreatePostInput) {
    return this.marketingService.createPost(body);
  }

  @Post('assets')
  generateAsset(@Body() body: GenerateAssetInput) {
    return this.contentCreatorService.generateAsset(body);
  }

  @Post('publish')
  publishSocial(@Body() body: PublishSocialInput) {
    return this.socialMediaService.publishPost(body);
  }

  @Post('audit')
  auditBrand(@Body() body: AuditBrandInput) {
    return this.brandGuardianService.auditContent(body);
  }

  @Post('seo')
  optimizeSeo(@Body() body: OptimizeSeoBody) {
    return this.seoService.optimizePageSeo(body.url, body.targetKeywords);
  }
}
