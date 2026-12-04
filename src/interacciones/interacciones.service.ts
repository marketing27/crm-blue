import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateInteraccionDto } from './dto/create-interaccion.dto.js';
import { nowInstant, toEpochMs, toInstant } from '../common/utils/temporal.util.js';

@Injectable()
export class InteraccionesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    tenantId: number,
    filters?: { lead_id?: number; gestion_id?: number },
  ) {
    const orm = this.prisma.client.orm.public as any;

    const whereClause: Record<string, any> = { tenant_id: tenantId };
    if (filters?.lead_id) whereClause.lead_id = filters.lead_id;
    if (filters?.gestion_id) whereClause.gestion_id = filters.gestion_id;

    const [interacciones, users] = await Promise.all([
      orm.Interaccion.where(whereClause).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
    ]);

    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );

    return interacciones
      .map((i: any) => ({
        ...i,
        usuario: usersMap.get(i.user_id) || null,
      }))
      .sort((a: any, b: any) => b.id - a.id);
  }

  async create(tenantId: number, userId: number, dto: CreateInteraccionDto) {
    const orm = this.prisma.client.orm.public as any;
    const ahora = nowInstant();

    // 1. Verificar que el Lead pertenezca al tenant
    const leads = await orm.Lead.where({
      id: dto.lead_id,
      tenant_id: tenantId,
    }).all();

    const lead = leads?.[0];
    if (!lead) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    // 2. Resolver gestión vinculada (la enviada o la última gestión del lead)
    let targetGestion: any = null;
    if (dto.gestion_id) {
      const gestiones = await orm.Gestion.where({
        id: dto.gestion_id,
        lead_id: dto.lead_id,
        tenant_id: tenantId,
      }).all();
      targetGestion = gestiones?.[0];
      if (!targetGestion) {
        throw new BadRequestException(
          'La gestión indicada no corresponde a este lead.',
        );
      }
    } else {
      const gestionesLead = await orm.Gestion.where({
        lead_id: dto.lead_id,
        tenant_id: tenantId,
      }).all();
      targetGestion = gestionesLead.sort((a: any, b: any) => b.id - a.id)[0] || null;
    }

    // 3. Crear la interacción
    const interaccion = await orm.Interaccion.create({
      tenant_id: tenantId,
      lead_id: dto.lead_id,
      user_id: userId,
      gestion_id: targetGestion ? targetGestion.id : null,
      tipo_interaccion: dto.tipo_interaccion,
      comentarios_texto: dto.comentarios_texto?.trim() || null,
      duracion: dto.duracion ?? null,
    });

    // 4. Transición automática si la gestión estaba en etapa INICIAL y hubo contacto real
    const esContactoReal = [
      'LLAMADA',
      'LLAMADA_EFECTIVA',
      'WHATSAPP',
      'CORREO',
      'REUNION',
    ].includes(dto.tipo_interaccion);

    let huboTransicionFase = false;

    if (targetGestion && esContactoReal) {
      const stages = await orm.Stage.where({ tenant_id: tenantId }).all();
      const stagesOrdenados = stages.sort((a: any, b: any) => a.orden - b.orden);
      const etapaActual = stagesOrdenados.find(
        (s: any) => s.id === targetGestion.stage_id,
      );

      if (etapaActual?.tipo === 'INICIAL') {
        const siguienteEtapa = stagesOrdenados.find(
          (s: any) => s.tipo === 'PROCESO',
        );
        if (siguienteEtapa) {
          await orm.Gestion.where({ id: targetGestion.id }).update({
            stage_id: siguienteEtapa.id,
            estado: 'ABIERTO',
          });
          huboTransicionFase = true;
        }
      }
    }

    // 5. Actualizar IndicadoresGestion del Lead
    const indList = await orm.IndicadoresGestion.where({
      lead_id: dto.lead_id,
    }).all();

    let indicador = indList?.[0];
    if (!indicador) {
      indicador = await orm.IndicadoresGestion.create({
        lead_id: dto.lead_id,
        tenant_id: tenantId,
        modificado_por: userId,
      });
    }

    const indUpdates: Record<string, any> = {
      modificado_por: userId,
      contador_total_interacciones:
        (indicador.contador_total_interacciones || 0) + 1,
    };

    if (esContactoReal) {
      indUpdates.fecha_ultimo_contacto = ahora;

      if (!indicador.fecha_primer_contacto) {
        indUpdates.fecha_primer_contacto = ahora;
        const diffMs = Date.now() - toEpochMs(lead.createdAt);
        indUpdates.tiempo_primer_contacto_min = Math.max(
          0,
          Math.round(diffMs / 60000),
        );
      }
    }

    if (huboTransicionFase) {
      indUpdates.fecha_transicion_fase = ahora;
    }

    if (dto.fecha_promesa_pago) {
      indUpdates.fecha_promesa_pago = toInstant(dto.fecha_promesa_pago);
    }

    if (dto.tipo_interaccion === 'LLAMADA') {
      indUpdates.contador_llamadas = (indicador.contador_llamadas || 0) + 1;
    } else if (dto.tipo_interaccion === 'LLAMADA_EFECTIVA') {
      indUpdates.contador_llamadas = (indicador.contador_llamadas || 0) + 1;
      indUpdates.contador_llamadas_efectivas =
        (indicador.contador_llamadas_efectivas || 0) + 1;
    } else if (dto.tipo_interaccion === 'WHATSAPP') {
      indUpdates.contador_whatsapp = (indicador.contador_whatsapp || 0) + 1;
    } else if (dto.tipo_interaccion === 'CORREO') {
      indUpdates.contador_correos = (indicador.contador_correos || 0) + 1;
    }

    await orm.IndicadoresGestion.where({ id: indicador.id }).update(indUpdates);

    const updatedIndicador = await orm.IndicadoresGestion.where({
      id: indicador.id,
    }).all();

    return {
      interaccion,
      etapa_avanzada_automaticamente: huboTransicionFase,
      indicadores_gestion: updatedIndicador?.[0] || null,
    };
  }
}