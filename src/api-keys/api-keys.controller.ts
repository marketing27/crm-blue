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
import { RolesGuard } from '../auth/guards/roles.guard.js';
// import { JwtAuthGuard } from './../auth/jwt-auth.guard.js';
import { ApiKeysService } from './api-keys.service.js';
import { CreateApiKeyDto } from './dto/create-api-key.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('api-keys')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('superadmin', 'admin_agency', 'admin')
export class ApiKeysController {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any) {
    return this.apiKeysService.findAllByTenant(this.getTenantId(req));
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateApiKeyDto) {
    return this.apiKeysService.create(this.getTenantId(req), dto);
  }

  @Patch(':id/toggle')
  toggleStatus(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.apiKeysService.toggleStatus(this.getTenantId(req), id);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.apiKeysService.remove(this.getTenantId(req), id);
  }
}