import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';
import { ApiKeysService } from '../api-keys/api-keys.service.js';

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly apiKeysService: ApiKeysService,
  ) {}

  async findAll() {
    const orm = this.prisma.client.orm.public as any;
    const tenants = await orm.Tenant.where({}).all();
    return tenants.sort((a: any, b: any) => a.id - b.id);
  }

  async findOne(id: number) {
    const orm = this.prisma.client.orm.public as any;
    const tenants = await orm.Tenant.where({ id }).all();

    if (!tenants?.length) {
      throw new NotFoundException('Empresa (Tenant) no encontrada.');
    }

    return tenants[0];
  }

  async create(dto: CreateTenantDto) {
    const orm = this.prisma.client.orm.public as any;

    if (dto.dominio) {
      const existente = await orm.Tenant.where({
        dominio: dto.dominio.trim().toLowerCase(),
      }).all();
      if (existente?.length) {
        throw new ConflictException('Ya existe un tenant con ese dominio.');
      }
    }

    const tenant = await orm.Tenant.create({
      nombre: dto.nombre.trim(),
      dominio: dto.dominio ? dto.dominio.trim().toLowerCase() : null,
      configuracion: dto.configuracion ?? {},
      limite_leads_mensual: dto.limite_leads_mensual ?? 10000,
      permitir_excedentes: dto.permitir_excedentes ?? false,
    });

    // Generamos automáticamente su primera API Key operativa
    const initialApiKey = await this.apiKeysService.create(tenant.id, {});

    return {
      tenant,
      initial_api_key: initialApiKey,
    };
  }

  async update(id: number, dto: UpdateTenantDto) {
    const orm = this.prisma.client.orm.public as any;
    const actual = await this.findOne(id);

    const dataToUpdate: Record<string, any> = {};

    if (dto.nombre !== undefined) {
      dataToUpdate.nombre = dto.nombre.trim();
    }
    if (dto.dominio !== undefined) {
      const domNorm = dto.dominio ? dto.dominio.trim().toLowerCase() : null;
      if (domNorm && domNorm !== actual.dominio) {
        const duplicado = await orm.Tenant.where({ dominio: domNorm }).all();
        if (duplicado?.length) {
          throw new ConflictException('Ese dominio ya pertenece a otro tenant.');
        }
      }
      dataToUpdate.dominio = domNorm;
    }
    if (dto.configuracion !== undefined) {
      dataToUpdate.configuracion = dto.configuracion;
    }
    if (dto.limite_leads_mensual !== undefined) {
      dataToUpdate.limite_leads_mensual = dto.limite_leads_mensual;
    }
    if (dto.permitir_excedentes !== undefined) {
      dataToUpdate.permitir_excedentes = dto.permitir_excedentes;
    }

    await orm.Tenant.where({ id }).update(dataToUpdate);
    return this.findOne(id);
  }

}