import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateGestionDto } from './dto/create-gestion.dto.js';
import { ReassignGestionesDto } from './dto/reassign-gestiones.dto.js';
import { UpdateGestionDto } from './dto/update-gestion.dto.js';
import { nowInstant } from '../common/utils/temporal.util.js';

@Injectable()
export class GestionesService {
  constructor(private readonly prisma: PrismaService) {}

  private canRotateLeads(currentUser: any): boolean {
    const role = currentUser?.rol?.toLowerCase();
    if (['superadmin', 'admin_agency', 'admin', 'supervisor'].includes(role)) {
      return true;
    }
    return currentUser?.permisos?.rotar_leads === true;
  }

  private mapStageTipoToEstado(stageTipo?: string): string {
    if (stageTipo === 'GANADO') return 'GANADO';
    if (stageTipo === 'PERDIDO') return 'PERDIDO';
    return 'ABIERTO';
  }

  async findAllByTenant(
    tenantId: number,
    currentUser: any,
    filters?: {
      stage_id?: number;
      user_id?: number;
      comercial_id?: number;
      estado?: string;
    },
  ) {
    const orm = this.prisma.client.orm.public as any;

    const [gestiones, leads, stages, comerciales, users, contactos] =
      await Promise.all([
        orm.Gestion.where({ tenant_id: tenantId }).all(),
        orm.Lead.where({ tenant_id: tenantId }).all(),
        orm.Stage.where({ tenant_id: tenantId }).all(),
        orm.Comercial.where({ tenant_id: tenantId }).all(),
        orm.User.where({ tenant_id: tenantId }).all(),
        orm.Contacto.where({}).all(),
      ]);

    const contactosMap = new Map(contactos.map((c: any) => [c.id, c]));
    const leadsMap = new Map(
      leads.map((l: any) => [
        l.id,
        {
          ...l,
          contacto_rel: l.contacto_id ? contactosMap.get(l.contacto_id) || null : null,
        },
      ]),
    );
    const stagesMap = new Map(stages.map((s: any) => [s.id, s]));
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );

    const isAsesorSoloPropio =
      currentUser?.rol?.toLowerCase() === 'asesor' &&
      !currentUser?.permisos?.ver_equipo;

    let resultado = gestiones.map((g: any) => ({
      ...g,
      lead: leadsMap.get(g.lead_id) || null,
      stage: stagesMap.get(g.stage_id) || null,
      comercial: comercialesMap.get(g.comercial_id) || null,
      propietario: usersMap.get(g.user_id) || null,
    }));

    if (isAsesorSoloPropio) {
      const myUserId = currentUser.sub ?? currentUser.id;
      resultado = resultado.filter((g: any) => g.user_id === myUserId);
    }

    if (filters?.stage_id) {
      resultado = resultado.filter((g: any) => g.stage_id === filters.stage_id);
    }
    if (filters?.user_id) {
      resultado = resultado.filter((g: any) => g.user_id === filters.user_id);
    }
    if (filters?.comercial_id) {
      resultado = resultado.filter(
        (g: any) => g.comercial_id === filters.comercial_id,
      );
    }
    if (filters?.estado) {
      const estadoNorm = filters.estado.trim().toUpperCase();
      resultado = resultado.filter(
        (g: any) => g.estado?.toUpperCase() === estadoNorm,
      );
    }

    return resultado.sort((a: any, b: any) => b.id - a.id);
  }

  async findOne(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const gestiones = await orm.Gestion.where({
      id,
      tenant_id: tenantId,
    }).all();

    const gestion = gestiones?.[0];
    if (!gestion) {
      throw new NotFoundException('Gestión no encontrada en tu organización.');
    }

    const [leads, stages, comerciales, users, interacciones, ventas] =
      await Promise.all([
        orm.Lead.where({ id: gestion.lead_id }).all(),
        orm.Stage.where({ id: gestion.stage_id }).all(),
        orm.Comercial.where({ id: gestion.comercial_id }).all(),
        orm.User.where({ tenant_id: tenantId }).all(),
        orm.Interaccion.where({ gestion_id: id, tenant_id: tenantId }).all(),
        orm.Venta.where({ gestion_id: id, tenant_id: tenantId }).all(),
      ]);

    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );

    return {
      ...gestion,
      lead: leads?.[0] || null,
      stage: stages?.[0] || null,
      comercial: comerciales?.[0] || null,
      propietario: usersMap.get(gestion.user_id) || null,
      interacciones: interacciones
        .map((i: any) => ({
          ...i,
          usuario: usersMap.get(i.user_id) || null,
        }))
        .sort((a: any, b: any) => b.id - a.id),
      ventas: ventas.sort((a: any, b: any) => b.id - a.id),
    };
  }

  async create(tenantId: number, currentUser: any, dto: CreateGestionDto) {
    const orm = this.prisma.client.orm.public as any;
    const currentUserId = currentUser.sub ?? currentUser.id;

    // 1. Validar Lead y Comercial dentro del tenant
    const [leads, comerciales, stages] = await Promise.all([
      orm.Lead.where({ id: dto.lead_id, tenant_id: tenantId }).all(),
      orm.Comercial.where({ id: dto.comercial_id, tenant_id: tenantId }).all(),
      orm.Stage.where({ tenant_id: tenantId }).all(),
    ]);

    if (!leads?.length) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }
    if (!comerciales?.length) {
      throw new NotFoundException('Producto comercial no encontrado.');
    }
    if (!stages?.length) {
      throw new BadRequestException('No hay etapas configuradas para esta empresa.');
    }

    // 2. Resolver etapa (enviada o la inicial por orden)
    const stagesOrdenados = stages.sort((a: any, b: any) => a.orden - b.orden);
    let targetStage = dto.stage_id
      ? stagesOrdenados.find((s: any) => s.id === dto.stage_id)
      : stagesOrdenados.find((s: any) => s.tipo === 'INICIAL') || stagesOrdenados[0];

    if (!targetStage) {
      throw new BadRequestException('La etapa seleccionada no es válida.');
    }

    // 3. Resolver asesor propietario
    const targetUserId = dto.user_id ?? currentUserId;
    const targetUsers = await orm.User.where({
      id: targetUserId,
      tenant_id: tenantId,
      status: true,
    }).all();

    if (!targetUsers?.length) {
      throw new BadRequestException('El asesor asignado no es válido o está inactivo.');
    }

    const created = await orm.Gestion.create({
      tenant_id: tenantId,
      lead_id: dto.lead_id,
      user_id: targetUserId,
      comercial_id: dto.comercial_id,
      stage_id: targetStage.id,
      estado: this.mapStageTipoToEstado(targetStage.tipo),
      nivel_interes: dto.nivel_interes ?? null,
    });

    return this.findOne(tenantId, created.id);
  }

  async update(
    tenantId: number,
    id: number,
    currentUser: any,
    dto: UpdateGestionDto,
  ) {
    const orm = this.prisma.client.orm.public as any;
    const currentUserId = currentUser.sub ?? currentUser.id;

    const existingList = await orm.Gestion.where({
      id,
      tenant_id: tenantId,
    }).all();

    const actual = existingList?.[0];
    if (!actual) {
      throw new NotFoundException('Gestión no encontrada en tu organización.');
    }

    const updates: Record<string, any> = {};
    const ahora = nowInstant();

    // 1. Cambio de etapa (Stage)
    if (dto.stage_id !== undefined && dto.stage_id !== actual.stage_id) {
      const stages = await orm.Stage.where({
        id: dto.stage_id,
        tenant_id: tenantId,
      }).all();
      const targetStage = stages?.[0];

      if (!targetStage) {
        throw new BadRequestException('La etapa seleccionada no pertenece a tu empresa.');
      }

      updates.stage_id = targetStage.id;
      // Sincroniza automáticamente el estado operativo según el tipo de etapa
      updates.estado = dto.estado ?? this.mapStageTipoToEstado(targetStage.tipo);

      // Actualiza fecha_transicion_fase en IndicadoresGestion
      const indList = await orm.IndicadoresGestion.where({
        lead_id: actual.lead_id,
      }).all();
      if (indList?.[0]) {
        await orm.IndicadoresGestion.where({ id: indList[0].id }).update({
          fecha_transicion_fase: ahora,
          modificado_por: currentUserId,
        });
      }
    } else if (dto.estado !== undefined) {
      updates.estado = dto.estado;
    }

    // 2. Cambio de nivel de interés o producto comercial
    if (dto.nivel_interes !== undefined) {
      updates.nivel_interes = dto.nivel_interes;
    }

    if (dto.comercial_id !== undefined) {
      const comerciales = await orm.Comercial.where({
        id: dto.comercial_id,
        tenant_id: tenantId,
      }).all();
      if (!comerciales?.length) {
        throw new BadRequestException('El producto comercial no es válido.');
      }
      updates.comercial_id = dto.comercial_id;
    }

    // 3. Reasignación de asesor (rotación manual)
    if (dto.user_id !== undefined && dto.user_id !== actual.user_id) {
      if (!this.canRotateLeads(currentUser)) {
        throw new ForbiddenException(
          'No tienes permisos para reasignar gestiones a otro asesor.',
        );
      }

      const nuevoAsesorList = await orm.User.where({
        id: dto.user_id,
        tenant_id: tenantId,
        status: true,
      }).all();

      const nuevoAsesor = nuevoAsesorList?.[0];
      if (!nuevoAsesor) {
        throw new BadRequestException(
          'El nuevo asesor no existe en tu empresa o está inactivo.',
        );
      }

      updates.user_id = nuevoAsesor.id;

      await orm.User.where({ id: nuevoAsesor.id }).update({
        ultima_asignacion: ahora,
      });

      // Registrar log de auditoría en Interacciones
      await orm.Interaccion.create({
        tenant_id: tenantId,
        lead_id: actual.lead_id,
        user_id: currentUserId,
        gestion_id: actual.id,
        tipo_interaccion: 'REASIGNACION',
        comentarios_texto:
          dto.motivo_reasignacion?.trim() ||
          `Lead reasignado a ${nuevoAsesor.nombres} ${nuevoAsesor.apellidos}`,
      });
    }

    if (Object.keys(updates).length > 0) {
      await orm.Gestion.where({ id }).update(updates);
    }

    return this.findOne(tenantId, id);
  }

  async reassignBulk(
    tenantId: number,
    currentUser: any,
    dto: ReassignGestionesDto,
  ) {
    if (!this.canRotateLeads(currentUser)) {
      throw new ForbiddenException(
        'No tienes permisos para reasignar gestiones masivamente.',
      );
    }

    const resultados = [];
    for (const gestionId of dto.gestion_ids) {
      const updated = await this.update(tenantId, gestionId, currentUser, {
        user_id: dto.nuevo_user_id,
        motivo_reasignacion: dto.motivo,
      });
      resultados.push(updated);
    }

    return {
      reasignadas: resultados.length,
      nuevo_user_id: dto.nuevo_user_id,
      gestiones: resultados,
    };
  }
}