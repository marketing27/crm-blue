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
import { ComercialService } from './comercial.service.js';
import { CreateComercialDto } from './dto/create-comercial.dto.js';
import { UpdateComercialDto } from './dto/update-comercial.dto.js';
import { AuthGuard } from '@nestjs/passport';

@Controller('comerciales')
@UseGuards(AuthGuard('jwt'))
export class ComercialController {
  constructor(private readonly comercialService: ComercialService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(@Request() req: any) {
    return this.comercialService.findAllByTenant(this.getTenantId(req));
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateComercialDto) {
    return this.comercialService.create(this.getTenantId(req), dto);
  }

  @Patch(':id')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateComercialDto,
  ) {
    return this.comercialService.update(this.getTenantId(req), id, dto);
  }

  @Delete(':id')
  remove(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.comercialService.remove(this.getTenantId(req), id);
  }
}