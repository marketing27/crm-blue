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

  async findAllByTenant(tenantId: number) {
    const orm = this.prisma.client.orm.public as any;

    const comerciales = await orm.Comercial.where({
      tenant_id: tenantId,
    }).all();

    return comerciales.sort((a: any, b: any) => a.id - b.id);
  }

  async resolveComercialForLead(
    tenantId: number,
    unidadNegocio?: string,
    producto?: string,
  ) {
    const orm = this.prisma.client.orm.public as any;
    const existentes = await this.findAllByTenant(tenantId);

    const prodNorm = producto?.trim().toLowerCase();
    const unidadNorm = unidadNegocio?.trim().toLowerCase();

    // 1. Buscar coincidencia exacta (insensible a mayúsculas)
    if (prodNorm || unidadNorm) {
      const match = existentes.find((item: any) => {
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

    // 2. Buscar un registro por defecto ("General" o "Sin clasificar")
    const fallback = existentes.find(
      (item: any) =>
        item.unidad_negocio?.trim().toLowerCase() === 'general' ||
        item.producto?.trim().toLowerCase() === 'sin clasificar',
    );

    if (fallback) return fallback;

    // 3. Si el tenant ya tiene registros pero ninguno es "General", usar el primero
    if (existentes.length > 0) {
      return existentes[0];
    }

    // 4. Si el tenant aún no tiene ningún comercial creado, crear el fallback para no perder el lead
    return orm.Comercial.create({
      tenant_id: tenantId,
      unidad_negocio: 'General',
      producto: 'Sin clasificar',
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
        'No se puede eliminar este registro comercial porque tiene gestiones asociadas.',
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