import { Module, forwardRef } from '@nestjs/common';
import { DirectorModule } from '../director/director.module';
import { WhatsappService } from './whatsapp.service';
import { WhatsappController } from './whatsapp.controller';

@Module({
  imports: [forwardRef(() => DirectorModule)],
  controllers: [WhatsappController],
  providers: [WhatsappService],
  exports: [WhatsappService],
})
export class NotificationsModule {}
