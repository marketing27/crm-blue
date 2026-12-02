import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
// import { JwtAuthGuard } from './../auth/jwt-auth.guard.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';
import { TenantsService } from './tenants.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get()
  @Roles('superadmin', 'admin_agency')
  findAll() {
    return this.tenantsService.findAll();
  }

  @Get('current')
  getCurrent(@Request() req: any) {
    const tenantId = req.user.tenantId ?? req.user.tenant_id;
    return this.tenantsService.findOne(tenantId);
  }

  @Get(':id')
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    const userRole = req.user.rol?.toLowerCase();
    const userTenantId = req.user.tenantId ?? req.user.tenant_id;

    if (
      userRole !== 'superadmin' &&
      userRole !== 'admin_agency' &&
      userTenantId !== id
    ) {
      throw new ForbiddenException('No puedes consultar otra empresa.');
    }

    return this.tenantsService.findOne(id);
  }

  @Post()
  @Roles('superadmin', 'admin_agency')
  create(@Body() dto: CreateTenantDto) {
    return this.tenantsService.create(dto);
  }

  @Patch(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTenantDto,
  ) {
    const userRole = req.user.rol?.toLowerCase();
    const userTenantId = req.user.tenantId ?? req.user.tenant_id;

    if (userRole === 'admin' && userTenantId !== id) {
      throw new ForbiddenException('Solo puedes editar tu propia empresa.');
    }

    return this.tenantsService.update(id, dto);
  }
}