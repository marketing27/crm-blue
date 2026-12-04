import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
// import { CurrentTenant } from '../auth/decorators/current-tenant.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { RolesService } from './roles.service.js';
import { CurrentTenant } from '../auth/decorators/current-tenant.decorator.js';

@Controller('roles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll(@CurrentTenant() tenantId: number, @Request() req: any) {
    return this.rolesService.findAllByTenant(tenantId, req.user.rol);
  }

  @Post()
  @Roles('superadmin', 'admin_agency', 'admin')
  create(
    @CurrentTenant() tenantId: number,
    @Request() req: any,
    @Body() dto: CreateRoleDto,
  ) {
    return this.rolesService.create(tenantId, dto, req.user.rol);
  }

  @Patch(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  update(
    @CurrentTenant() tenantId: number,
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.rolesService.update(tenantId, id, dto, req.user.rol);
  }

  @Delete(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  remove(
    @CurrentTenant() tenantId: number,
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.rolesService.remove(tenantId, id, req.user.rol);
  }
}