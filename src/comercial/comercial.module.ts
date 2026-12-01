import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ComercialController } from './comercial.controller.js';
import { ComercialService } from './comercial.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ComercialController],
  providers: [ComercialService],
  exports: [ComercialService],
})
export class ComercialModule {}