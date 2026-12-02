import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { InteraccionesController } from './interacciones.controller.js';
import { InteraccionesService } from './interacciones.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [InteraccionesController],
  providers: [InteraccionesService],
  exports: [InteraccionesService],
})
export class InteraccionesModule {}