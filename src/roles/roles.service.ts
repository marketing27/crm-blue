import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllByTenant(tenantId: number, userRole?: string) {
    const orm = this.prisma.client.orm.public as any;
    const allRoles = await orm.Role.where({}).all();
    const isSuperadmin = userRole?.toLowerCase() === 'superadmin';

    return allRoles
      .filter((r: any) => {
        if (isSuperadmin) return true;
        // Mostrar roles del tenant y roles base globales (excepto superadmin)
        if (r.tenant_id === tenantId) return true;
        if (r.tenant_id === null && r.nombre_rol.toLowerCase() !== 'superadmin') {
          return true;
        }
        return false;
      })
      .sort((a: any, b: any) => a.id - b.id);
  }

  async create(tenantId: number, dto: CreateRoleDto, userRole?: string) {
    const orm = this.prisma.client.orm.public as any;
    const nombreNormalizado = dto.nombre_rol.trim();
    const isSuperadmin = userRole?.toLowerCase() === 'superadmin';

    if (dto.is_global && !isSuperadmin) {
      throw new ForbiddenException(
        'Solo un superadmin puede crear roles globales.',
      );
    }

    const targetTenantId = dto.is_global ? null : tenantId;
    const existentes = await this.findAllByTenant(tenantId, userRole);

    const duplicado = existentes.find(
      (r: any) =>
        r.nombre_rol.toLowerCase() === nombreNormalizado.toLowerCase() &&
        r.tenant_id === targetTenantId,
    );

    if (duplicado) {
      throw new BadRequestException(
        `El rol "${nombreNormalizado}" ya existe.`,
      );
    }

    return orm.Role.create({
      nombre_rol: nombreNormalizado,
      permisos: dto.permisos ?? {},
      tenant_id: targetTenantId,
    });
  }

  async update(
    tenantId: number,
    id: number,
    dto: UpdateRoleDto,
    userRole?: string,
  ) {
    const orm = this.prisma.client.orm.public as any;
    const isSuperadmin = userRole?.toLowerCase() === 'superadmin';

    const existingList = await orm.Role.where({ id }).all();
    const existing = existingList?.[0];

    if (!existing) {
      throw new NotFoundException('Rol no encontrado.');
    }

    if (!isSuperadmin && existing.tenant_id !== tenantId) {
      throw new ForbiddenException(
        'No puedes modificar un rol global o de otra empresa.',
      );
    }

    const dataToUpdate: Record<string, any> = {};
    if (dto.nombre_rol !== undefined) {
      dataToUpdate.nombre_rol = dto.nombre_rol.trim();
    }
    if (dto.permisos !== undefined) {
      dataToUpdate.permisos = dto.permisos;
    }

    await orm.Role.where({ id }).update(dataToUpdate);

    const updated = await orm.Role.where({ id }).all();
    return updated?.[0];
  }

  async remove(tenantId: number, id: number, userRole?: string) {
    const orm = this.prisma.client.orm.public as any;
    const isSuperadmin = userRole?.toLowerCase() === 'superadmin';

    const existingList = await orm.Role.where({ id }).all();
    const existing = existingList?.[0];

    if (!existing) {
      throw new NotFoundException('Rol no encontrado.');
    }

    if (!isSuperadmin && existing.tenant_id !== tenantId) {
      throw new ForbiddenException(
        'No puedes eliminar un rol global o de otra empresa.',
      );
    }

    const usuariosConRol = await orm.User.where({ role_id: id }).all();
    if (usuariosConRol?.length) {
      throw new BadRequestException(
        'No se puede eliminar este rol porque tiene usuarios asignados.',
      );
    }

    await orm.Role.where({ id }).delete();

    return {
      deleted: true,
      id,
      mensaje: 'Rol eliminado correctamente.',
    };
  }
}