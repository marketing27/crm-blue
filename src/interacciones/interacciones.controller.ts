import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateInteraccionDto } from './dto/create-interaccion.dto.js';
import { InteraccionesService } from './interacciones.service.js';

@Controller('interacciones')
@UseGuards(JwtAuthGuard)
export class InteraccionesController {
  constructor(private readonly interaccionesService: InteraccionesService) {}

  @Get()
  findAll(
    @Request() req: any,
    @Query('lead_id') leadId?: string,
    @Query('gestion_id') gestionId?: string,
  ) {
    const tenantId = req.user.tenantId ?? req.user.tenant_id;
    return this.interaccionesService.findAll(tenantId, {
      lead_id: leadId ? Number(leadId) : undefined,
      gestion_id: gestionId ? Number(gestionId) : undefined,
    });
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateInteraccionDto) {
    const tenantId = req.user.tenantId ?? req.user.tenant_id;
    const userId = req.user.sub ?? req.user.id;
    return this.interaccionesService.create(tenantId, userId, dto);
  }
}