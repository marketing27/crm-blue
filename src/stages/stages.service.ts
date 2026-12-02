import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStageDto } from './dto/create-stage.dto.js';
import { UpdateStageDto } from './dto/update-stage.dto.js';

@Injectable()
export class StagesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllByTenant(tenantId: number) {
    const orm = this.prisma.client.orm.public as any;

    const stages = await orm.Stage.where({
      tenant_id: tenantId,
    }).all();

    return stages.sort((a: any, b: any) => a.orden - b.orden);
  }

  async getInitialStage(tenantId: number) {
    const stages = await this.findAllByTenant(tenantId);
    const inicial = stages.find((s: any) => s.tipo === 'INICIAL');
    return inicial || stages?.[0] || null;
  }

  async create(tenantId: number, dto: CreateStageDto) {
    const orm = this.prisma.client.orm.public as any;

    return orm.Stage.create({
      tenant_id: tenantId,
      nombre_fase: dto.nombre_fase.trim(),
      tipo: dto.tipo ?? 'PROCESO',
      orden: dto.orden,
    });
  }

  async update(tenantId: number, id: number, dto: UpdateStageDto) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.Stage.where({
      id,
      tenant_id: tenantId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException('Fase no encontrada en tu organización.');
    }

    const dataToUpdate: Record<string, any> = {};
    if (dto.nombre_fase !== undefined) {
      dataToUpdate.nombre_fase = dto.nombre_fase.trim();
    }
    if (dto.tipo !== undefined) {
      dataToUpdate.tipo = dto.tipo;
    }
    if (dto.orden !== undefined) {
      dataToUpdate.orden = dto.orden;
    }

    await orm.Stage.where({ id }).update(dataToUpdate);

    const updated = await orm.Stage.where({ id }).all();
    return updated?.[0];
  }

  async remove(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.Stage.where({
      id,
      tenant_id: tenantId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException('Fase no encontrada en tu organización.');
    }

    const gestionesAsociadas = await orm.Gestion.where({
      stage_id: id,
      tenant_id: tenantId,
    }).all();

    if (gestionesAsociadas?.length) {
      throw new BadRequestException(
        'No se puede eliminar esta fase porque tiene gestiones activas asociadas.',
      );
    }

    await orm.Stage.where({ id }).delete();

    return {
      deleted: true,
      id,
      mensaje: 'Fase eliminada correctamente.',
    };
  }
}