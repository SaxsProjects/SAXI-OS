import { Module, forwardRef } from '@nestjs/common';
import { DirectorModule } from '../director/director.module';
import { WhatsappService } from './whatsapp.service';
import { EmailService } from './email.service';

@Module({
  imports: [forwardRef(() => DirectorModule)],
  providers: [WhatsappService, EmailService],
  exports: [WhatsappService, EmailService],
})
export class NotificationsModule {}
