import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ComercialService } from './comercial.service.js';
import { CreateComercialDto } from './dto/create-comercial.dto.js';
import { UpdateComercialDto } from './dto/update-comercial.dto.js';

@Controller('comerciales')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ComercialController {
  constructor(private readonly comercialService: ComercialService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any, @Query('activo') activo?: string) {
    const soloActivos = activo === 'true';
    return this.comercialService.findAllByTenant(
      this.getTenantId(req),
      soloActivos,
    );
  }

  @Post()
  @Roles('superadmin', 'admin_agency', 'admin')
  create(@Request() req: any, @Body() dto: CreateComercialDto) {
    return this.comercialService.create(this.getTenantId(req), dto);
  }

  @Patch(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateComercialDto,
  ) {
    return this.comercialService.update(this.getTenantId(req), id, dto);
  }

  @Delete(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.comercialService.remove(this.getTenantId(req), id);
  }
}