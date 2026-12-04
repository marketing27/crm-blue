import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { nowInstant, toInstant, toEpochMs } from '../common/utils/temporal.util.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private sanitizeUser(user: any) {
    if (!user) return null;
    const { password, ...safeUser } = user;
    return safeUser;
  }

  async findAllByTenant(tenantId: number) {
    const orm = this.prisma.client.orm.public as any;

    const [users, allRoles] = await Promise.all([
      orm.User.where({ tenant_id: tenantId }).all(),
      orm.Role.where({}).all(),
    ]);

    const rolesMap = new Map(allRoles.map((r: any) => [r.id, r]));
    const usersMap = new Map(users.map((u: any) => [u.id, u]));

    return users
      .map((user: any) => {
        const safeUser = this.sanitizeUser(user);
        const supervisor: any = user.supervisor_id
          ? usersMap.get(user.supervisor_id)
          : null;

        return {
          ...safeUser,
          rol: rolesMap.get(user.role_id) || null,
          supervisor: supervisor
            ? {
                id: supervisor.id,
                nombres: supervisor.nombres,
                apellidos: supervisor.apellidos,
              }
            : null,
        };
      })
      .sort((a: any, b: any) => a.id - b.id);
  }

  /**
   * Ruleta Round-Robin para Fase A:
   * 1. Prioriza usuarios activos con recibe_leads = true, ordenados por ultima_asignacion ASC (null primero).
   * 2. Si nadie tiene recibe_leads = true, hace fallback al primer usuario activo del tenant.
   * 3. Actualiza ultima_asignacion = now() en el usuario seleccionado.
   */
  async resolveAdvisorForLead(tenantId: number) {
    const orm = this.prisma.client.orm.public as any;

    const activos = await orm.User.where({
      tenant_id: tenantId,
      status: true,
    }).all();

    if (!activos?.length) {
      throw new BadRequestException(
        'No existen usuarios activos en la organización para asignar el lead.',
      );
    }

    const elegibles = activos.filter((u: any) => u.recibe_leads === true);
    const pool = elegibles.length > 0 ? elegibles : activos;

    const seleccionado = pool.sort((a: any, b: any) => {
      if (!a.ultima_asignacion && !b.ultima_asignacion) return a.id - b.id;
      if (!a.ultima_asignacion) return -1;
      if (!b.ultima_asignacion) return 1;

      const timeDiff =
        new Date(a.ultima_asignacion).getTime() -
        new Date(b.ultima_asignacion).getTime();
      return timeDiff !== 0 ? timeDiff : a.id - b.id;
    })[0];

    await orm.User.where({ id: seleccionado.id }).update({
      ultima_asignacion: nowInstant(),
    });

    return seleccionado;
  }

  async create(tenantId: number, dto: CreateUserDto) {
    const orm = this.prisma.client.orm.public as any;
    const correoNormalizado = dto.correo.trim().toLowerCase();

    const correoExistente = await orm.User.where({
      correo: correoNormalizado,
    }).all();

    if (correoExistente?.length) {
      throw new ConflictException('Ya existe un usuario registrado con ese correo.');
    }

    // Validar que el rol sea global o pertenezca al tenant
    const roles = await orm.Role.where({ id: dto.role_id }).all();
    const rol = roles?.[0];
    if (!rol || (rol.tenant_id !== null && rol.tenant_id !== tenantId)) {
      throw new BadRequestException('El rol seleccionado no es válido para tu empresa.');
    }

    if (dto.supervisor_id) {
      const supervisor = await orm.User.where({
        id: dto.supervisor_id,
        tenant_id: tenantId,
      }).all();

      if (!supervisor?.length) {
        throw new BadRequestException(
          'El supervisor seleccionado no pertenece a tu organización.',
        );
      }
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const created = await orm.User.create({
      nombres: dto.nombres.trim(),
      apellidos: dto.apellidos.trim(),
      correo: correoNormalizado,
      password: hashedPassword,
      role_id: dto.role_id,
      tenant_id: tenantId,
      supervisor_id: dto.supervisor_id ?? null,
      status: dto.status ?? true,
      recibe_leads: dto.recibe_leads ?? false,
    });

    return this.sanitizeUser(created);
  }

  async update(tenantId: number, id: number, dto: UpdateUserDto) {
    const orm = this.prisma.client.orm.public as any;

    const existingList = await orm.User.where({
      id,
      tenant_id: tenantId,
    }).all();

    const existing = existingList?.[0];
    if (!existing) {
      throw new NotFoundException('Usuario no encontrado en tu organización.');
    }

    const dataToUpdate: Record<string, any> = {};

    if (dto.nombres !== undefined) {
      dataToUpdate.nombres = dto.nombres.trim();
    }
    if (dto.apellidos !== undefined) {
      dataToUpdate.apellidos = dto.apellidos.trim();
    }
    if (dto.correo !== undefined) {
      const correoNormalizado = dto.correo.trim().toLowerCase();
      if (correoNormalizado !== existing.correo) {
        const duplicado = await orm.User.where({ correo: correoNormalizado }).all();
        if (duplicado?.length) {
          throw new ConflictException('Ese correo ya está en uso por otro usuario.');
        }
      }
      dataToUpdate.correo = correoNormalizado;
    }
    if (dto.password !== undefined) {
      dataToUpdate.password = await bcrypt.hash(dto.password, 10);
    }
    if (dto.role_id !== undefined) {
      const roles = await orm.Role.where({ id: dto.role_id }).all();
      const rol = roles?.[0];
      if (!rol || (rol.tenant_id !== null && rol.tenant_id !== tenantId)) {
        throw new BadRequestException('El rol seleccionado no es válido.');
      }
      dataToUpdate.role_id = dto.role_id;
    }
    if (dto.supervisor_id !== undefined) {
      if (dto.supervisor_id === id) {
        throw new BadRequestException('Un usuario no puede ser su propio supervisor.');
      }
      if (dto.supervisor_id !== null) {
        const supervisor = await orm.User.where({
          id: dto.supervisor_id,
          tenant_id: tenantId,
        }).all();
        if (!supervisor?.length) {
          throw new BadRequestException('El supervisor seleccionado no es válido.');
        }
      }
      dataToUpdate.supervisor_id = dto.supervisor_id;
    }
    if (dto.status !== undefined) {
      dataToUpdate.status = dto.status;
    }
    if (dto.recibe_leads !== undefined) {
      dataToUpdate.recibe_leads = dto.recibe_leads;
    }

    await orm.User.where({ id }).update(dataToUpdate);

    const updated = await orm.User.where({ id }).all();
    return this.sanitizeUser(updated?.[0]);
  }
}