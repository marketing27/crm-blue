import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { IndicadoresService } from './indicadores.service.js';

@Controller('indicadores')
@UseGuards(JwtAuthGuard)
export class IndicadoresController {
  constructor(private readonly indicadoresService: IndicadoresService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get('dashboard')
  getDashboard(
    @Request() req: any,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('comercial_id') comercialId?: string,
    @Query('user_id') userId?: string,
  ) {
    return this.indicadoresService.getDashboard(
      this.getTenantId(req),
      req.user,
      {
        desde,
        hasta,
        comercial_id: comercialId ? Number(comercialId) : undefined,
        user_id: userId ? Number(userId) : undefined,
      },
    );
  }

  @Get('alertas-sla')
  getAlertasSla(
    @Request() req: any,
    @Query('horas') horas?: string,
  ) {
    const umbralHoras = horas ? Number(horas) : 24;
    return this.indicadoresService.getAlertasSla(
      this.getTenantId(req),
      req.user,
      umbralHoras,
    );
  }
}