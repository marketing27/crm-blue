import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateComercialDto } from './dto/create-comercial.dto.js';
import { UpdateComercialDto } from './dto/update-comercial.dto.js';

@Injectable()
export class ComercialService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllByTenant(tenantId: number, soloActivos = false) {
    const orm = this.prisma.client.orm.public as any;

    const filter: Record<string, any> = { tenant_id: tenantId };
    if (soloActivos) {
      filter.activo = true;
    }

    const comerciales = await orm.Comercial.where(filter).all();
    return comerciales.sort((a: any, b: any) => a.id - b.id);
  }

  async resolveComercialForLead(
    tenantId: number,
    unidadNegocio?: string,
    producto?: string,
  ) {
    const orm = this.prisma.client.orm.public as any;
    const activos = await this.findAllByTenant(tenantId, true);

    const prodNorm = producto?.trim().toLowerCase();
    const unidadNorm = unidadNegocio?.trim().toLowerCase();

    if (prodNorm || unidadNorm) {
      const match = activos.find((item: any) => {
        const itemProd = item.producto?.trim().toLowerCase();
        const itemUnidad = item.unidad_negocio?.trim().toLowerCase();

        if (prodNorm && unidadNorm) {
          return itemProd === prodNorm && itemUnidad === unidadNorm;
        }
        if (prodNorm) {
          return itemProd === prodNorm;
        }
        return itemUnidad === unidadNorm;
      });

      if (match) return match;
    }

    const fallback = activos.find(
      (item: any) =>
        item.unidad_negocio?.trim().toLowerCase() === 'general' ||
        item.producto?.trim().toLowerCase() === 'sin clasificar',
    );

    if (fallback) return fallback;
    if (activos.length > 0) return activos[0];

    return orm.Comercial.create({
      tenant_id: tenantId,
      unidad_negocio: 'General',
      producto: 'Sin clasificar',
      precio: 0,
      activo: true,
    });
  }

  async create(tenantId: number, dto: CreateComercialDto) {
    if (!dto.unidad_negocio?.trim() && !dto.producto?.trim()) {
      throw new BadRequestException(
        'Debes indicar al menos una unidad de negocio o un producto.',
      );
    }

    const orm = this.prisma.client.orm.public as any;

    return orm.Comercial.create({
      tenant_id: tenantId,
      unidad_negocio: dto.unidad_negocio?.trim() || null,
      producto: dto.producto?.trim() || null,
      precio: dto.precio ?? 0,
      activo: dto.activo ?? true,
    });
  }

  async update(tenantId: number, id: number, dto: UpdateComercialDto) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.Comercial.where({
      id,
      tenant_id: tenantId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException(
        'Registro comercial no encontrado en tu organización.',
      );
    }

    const dataToUpdate: Record<string, any> = {};
    if (dto.unidad_negocio !== undefined) {
      dataToUpdate.unidad_negocio = dto.unidad_negocio.trim() || null;
    }
    if (dto.producto !== undefined) {
      dataToUpdate.producto = dto.producto.trim() || null;
    }
    if (dto.precio !== undefined) {
      dataToUpdate.precio = dto.precio;
    }
    if (dto.activo !== undefined) {
      dataToUpdate.activo = dto.activo;
    }

    await orm.Comercial.where({ id }).update(dataToUpdate);

    const updated = await orm.Comercial.where({ id }).all();
    return updated?.[0];
  }

  async remove(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.Comercial.where({
      id,
      tenant_id: tenantId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException(
        'Registro comercial no encontrado en tu organización.',
      );
    }

    const gestionesAsociadas = await orm.Gestion.where({
      comercial_id: id,
      tenant_id: tenantId,
    }).all();

    if (gestionesAsociadas?.length) {
      throw new BadRequestException(
        'No se puede eliminar este producto porque tiene gestiones asociadas; desactívalo con activo = false.',
      );
    }

    await orm.Comercial.where({ id }).delete();

    return {
      deleted: true,
      id,
      mensaje: 'Registro comercial eliminado correctamente.',
    };
  }
}