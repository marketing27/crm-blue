import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateApiKeyDto } from './dto/create-api-key.dto.js';

@Injectable()
export class ApiKeysService {
  constructor(private readonly prisma: PrismaService) {}

  private hashKey(rawKey: string): string {
    return createHash('sha256').update(rawKey).digest('hex');
  }

  async findAllByTenant(tenantId: number) {
    const orm = this.prisma.client.orm.public as any;

    const keys = await orm.ApiKey.where({
      tenant_id: tenantId,
    }).all();

    // Nunca exponer key_hash en respuestas
    return keys
      .map(({ key_hash, ...safeKey }: any) => safeKey)
      .sort((a: any, b: any) => b.id - a.id);
  }

  async create(tenantId: number, dto: CreateApiKeyDto) {
    const orm = this.prisma.client.orm.public as any;

    const rawKey = `blue_${randomBytes(24).toString('hex')}`;
    const prefix = rawKey.slice(0, 8); // Respeta VarChar(8) del esquema
    const keyHash = this.hashKey(rawKey);

    const created = await orm.ApiKey.create({
      tenant_id: tenantId,
      key_hash: keyHash,
      prefix,
      status: true,
      allowed_ips: dto.allowed_ips ?? [],
    });

    const { key_hash, ...safeCreated } = created;

    return {
      ...safeCreated,
      api_key: rawKey, // Se muestra una única vez al crearse
      aviso: 'Guarda esta API Key ahora; por seguridad no volverá a mostrarse.',
    };
  }

  async toggleStatus(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.ApiKey.where({
      id,
      tenant_id: tenantId,
    }).all();

    const current = existing?.[0];
    if (!current) {
      throw new NotFoundException('API Key no encontrada en tu organización.');
    }

    const newStatus = !current.status;
    await orm.ApiKey.where({ id }).update({ status: newStatus });

    return {
      id,
      prefix: current.prefix,
      status: newStatus,
    };
  }

  async remove(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const existing = await orm.ApiKey.where({
      id,
      tenant_id: tenantId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException('API Key no encontrada en tu organización.');
    }

    await orm.ApiKey.where({ id }).delete();

    return {
      deleted: true,
      id,
      mensaje: 'API Key eliminada correctamente.',
    };
  }

  async validateApiKey(rawKey: string, clientIp?: string) {
    const orm = this.prisma.client.orm.public as any;
    const prefix = rawKey.slice(0, 8);
    const keyHash = this.hashKey(rawKey);

    const candidates = await orm.ApiKey.where({
      prefix,
      status: true,
    }).all();

    const match = candidates?.find((k: any) => k.key_hash === keyHash);
    if (!match) {
      return null;
    }

    // Validar whitelist de IPs si el tenant configuró allowed_ips
    if (Array.isArray(match.allowed_ips) && match.allowed_ips.length > 0 && clientIp) {
      const ipPermitida = match.allowed_ips.some((ip: string) =>
        clientIp.includes(ip.trim()),
      );
      if (!ipPermitida) {
        return null;
      }
    }

    return match;
  }
}