import {
  Body,
  Controller,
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
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any) {
    return this.usersService.findAllByTenant(this.getTenantId(req));
  }

  @Post()
  @Roles('superadmin', 'admin_agency', 'admin')
  create(@Request() req: any, @Body() dto: CreateUserDto) {
    return this.usersService.create(this.getTenantId(req), dto);
  }

  @Patch(':id')
  @Roles('superadmin', 'admin_agency', 'admin', 'supervisor')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(this.getTenantId(req), id, dto);
  }
}