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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any) {
    return this.rolesService.findAllByTenant(
      this.getTenantId(req),
      req.user.rol,
    );
  }

  @Post()
  @Roles('superadmin', 'admin_agency', 'admin')
  create(@Request() req: any, @Body() dto: CreateRoleDto) {
    return this.rolesService.create(
      this.getTenantId(req),
      dto,
      req.user.rol,
    );
  }

  @Patch(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.rolesService.update(
      this.getTenantId(req),
      id,
      dto,
      req.user.rol,
    );
  }

  @Delete(':id')
  @Roles('superadmin', 'admin_agency', 'admin')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.rolesService.remove(
      this.getTenantId(req),
      id,
      req.user.rol,
    );
  }
}