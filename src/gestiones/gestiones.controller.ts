import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateGestionDto } from './dto/create-gestion.dto.js';
import { ReassignGestionesDto } from './dto/reassign-gestiones.dto.js';
import { UpdateGestionDto } from './dto/update-gestion.dto.js';
import { GestionesService } from './gestiones.service.js';

@Controller('gestiones')
@UseGuards(JwtAuthGuard)
export class GestionesController {
  constructor(private readonly gestionesService: GestionesService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(
    @Request() req: any,
    @Query('stage_id') stageId?: string,
    @Query('user_id') userId?: string,
    @Query('comercial_id') comercialId?: string,
    @Query('estado') estado?: string,
  ) {
    return this.gestionesService.findAllByTenant(
      this.getTenantId(req),
      req.user,
      {
        stage_id: stageId ? Number(stageId) : undefined,
        user_id: userId ? Number(userId) : undefined,
        comercial_id: comercialId ? Number(comercialId) : undefined,
        estado,
      },
    );
  }

  @Get(':id')
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.findOne(this.getTenantId(req), id);
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateGestionDto) {
    return this.gestionesService.create(
      this.getTenantId(req),
      req.user,
      dto,
    );
  }

  @Post('reasignar-masivo')
  reassignBulk(@Request() req: any, @Body() dto: ReassignGestionesDto) {
    return this.gestionesService.reassignBulk(
      this.getTenantId(req),
      req.user,
      dto,
    );
  }

  @Patch(':id')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateGestionDto,
  ) {
    return this.gestionesService.update(
      this.getTenantId(req),
      id,
      req.user,
      dto,
    );
  }
}