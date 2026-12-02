import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { IndicadoresController } from './indicadores.controller.js';
import { IndicadoresService } from './indicadores.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [IndicadoresController],
  providers: [IndicadoresService],
  exports: [IndicadoresService],
})
export class IndicadoresModule {}