import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GestionesController } from './gestiones.controller.js';
import { GestionesService } from './gestiones.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [GestionesController],
  providers: [GestionesService],
  exports: [GestionesService],
})
export class GestionesModule {}