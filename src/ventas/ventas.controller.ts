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
import { CreatePagoDto } from './dto/create-pago.dto.js';
import { CreateVentaDto } from './dto/create-venta.dto.js';
import { UpdateVentaDto } from './dto/update-venta.dto.js';
import { VentasService } from './ventas.service.js';

@Controller('ventas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class VentasController {
  constructor(private readonly ventasService: VentasService) {}

  private getTenantId(req: any): number {
    return req.user.tenantId ?? req.user.tenant_id;
  }

  @Get()
  findAll(
    @Request() req: any,
    @Query('estado_venta') estadoVenta?: string,
    @Query('gestion_id') gestionId?: string,
    @Query('user_id') userId?: string,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.ventasService.findAllByTenant(
      this.getTenantId(req),
      req.user,
      {
        estado_venta: estadoVenta,
        gestion_id: gestionId ? Number(gestionId) : undefined,
        user_id: userId ? Number(userId) : undefined,
        desde,
        hasta,
      },
    );
  }

  @Get('calendario')
  getCalendario(
    @Request() req: any,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
  ) {
    return this.ventasService.getCalendario(
      this.getTenantId(req),
      req.user,
      desde,
      hasta,
    );
  }

  @Get(':id')
  findOne(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.ventasService.findOne(this.getTenantId(req), id);
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateVentaDto) {
    const userId = req.user.sub ?? req.user.id;
    return this.ventasService.create(this.getTenantId(req), userId, dto);
  }

  @Patch(':id')
  update(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVentaDto,
  ) {
    return this.ventasService.update(this.getTenantId(req), id, dto);
  }

  // Endpoints de Pagos / Cobranzas
  @Get(':id/pagos')
  listPagos(@Request() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.ventasService.listPagos(this.getTenantId(req), id);
  }

  @Post(':id/pagos')
  addPago(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreatePagoDto,
  ) {
    return this.ventasService.addPago(this.getTenantId(req), id, dto);
  }

  @Delete(':id/pagos/:pagoId')
  @Roles('superadmin', 'admin_agency', 'admin', 'supervisor')
  removePago(
    @Request() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('pagoId', ParseIntPipe) pagoId: number,
  ) {
    return this.ventasService.removePago(
      this.getTenantId(req),
      id,
      pagoId,
    );
  }
}