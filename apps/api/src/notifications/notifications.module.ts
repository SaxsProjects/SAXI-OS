import { Module, forwardRef } from '@nestjs/common';
import { DirectorModule } from '../director/director.module';
import { WhatsappService } from './whatsapp.service';

@Module({
  imports: [forwardRef(() => DirectorModule)],
  providers: [WhatsappService],
  exports: [WhatsappService],
})
export class NotificationsModule {}
