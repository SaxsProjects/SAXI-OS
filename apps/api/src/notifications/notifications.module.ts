import { Module, forwardRef } from '@nestjs/common';
import { DirectorModule } from '../director/director.module';
import { WhatsappService } from './whatsapp.service';
import { EmailService } from './email.service';
import { WhatsappController } from './whatsapp.controller';

@Module({
  imports: [forwardRef(() => DirectorModule)],
  controllers: [WhatsappController],
  providers: [WhatsappService, EmailService],
  exports: [WhatsappService, EmailService],
})
export class NotificationsModule {}
