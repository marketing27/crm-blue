import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ComercialService } from '../comercial/comercial.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StagesService } from '../stages/stages.service.js';
import { UsersService } from '../users/users.service.js';
import { CreateCompanionDto, UpdateCompanionDto } from './dto/companion.dto.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { UpdateLeadDto } from './dto/update-lead.dto.js';
import { nowInstant, toInstant, toEpochMs } from '../common/utils/temporal.util.js';

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stagesService: StagesService,
    private readonly comercialService: ComercialService,
    private readonly usersService: UsersService,
  ) {}

  async registerFromWebhook(tenantId: number, data: CreateLeadDto) {
    await this.createLead(tenantId, data);

    return {
      success: true,
      message: 'Registro exitoso',
    };
  }

  async createLead(tenantId: number, data: CreateLeadDto) {
    const orm = this.prisma.client.orm.public as any;

    // 1. Validar límite mensual de leads del Tenant
    const tenants = await orm.Tenant.where({ id: tenantId }).all();
    const tenant = tenants?.[0];
    if (!tenant) {
      throw new NotFoundException('Empresa (Tenant) no encontrada.');
    }

    if (!tenant.permitir_excedentes) {
      const inicioMes = new Date();
      inicioMes.setDate(1);
      inicioMes.setHours(0, 0, 0, 0);

      const leadsTenant = await orm.Lead.where({ tenant_id: tenantId }).all();
      const leadsEsteMes = leadsTenant.filter(
        (l: any) => toEpochMs(l.createdAt) >= inicioMes.getTime(),
      );

      if (leadsEsteMes.length >= tenant.limite_leads_mensual) {
        throw new ForbiddenException(
          'Se alcanzó el límite mensual de leads configurado para esta empresa.',
        );
      }
    }

    // 2. Resolver etapa inicial, producto comercial y asesor por round-robin
    const initialStage = await this.stagesService.getInitialStage(tenantId);
    if (!initialStage) {
      throw new BadRequestException(
        'La empresa no tiene etapas configuradas en /stages. Crea al menos una etapa inicial antes de capturar leads.',
      );
    }

    const [comercial, advisor] = await Promise.all([
      this.comercialService.resolveComercialForLead(
        tenantId,
        data.unidad_negocio,
        data.producto,
      ),
      this.usersService.resolveAdvisorForLead(tenantId),
    ]);

    // 3. Detectar duplicados dentro del mismo tenant por correo_1 o celular_1
    const correoNorm = data.correo_1?.trim().toLowerCase();
    const celularNorm = data.celular_1?.trim();

    let existingContactoId: number | null = null;
    let duplicateLeadIds: number[] = [];

    if (correoNorm || celularNorm) {
      const leadsTenant = await orm.Lead.where({ tenant_id: tenantId }).all();
      const contactoIds = [
        ...new Set(
          leadsTenant
            .map((l: any) => l.contacto_id)
            .filter((id: any) => id !== null && id !== undefined),
        ),
      ];

      if (contactoIds.length > 0) {
        const allContactos = await orm.Contacto.where({}).all();
        const matchingContactos = allContactos.filter(
          (c: any) =>
            contactoIds.includes(c.id) &&
            ((correoNorm && c.correo_1?.trim().toLowerCase() === correoNorm) ||
              (celularNorm && c.celular_1?.trim() === celularNorm)),
        );

        if (matchingContactos.length > 0) {
          const matchedContacto = matchingContactos[0];
          existingContactoId = matchedContacto.id;

          duplicateLeadIds = leadsTenant
            .filter((l: any) => l.contacto_id === existingContactoId)
            .map((l: any) => l.id);

          // Incrementar contador_duplicados en los registros previos del mismo cliente
          for (const prevLeadId of duplicateLeadIds) {
            const indList = await orm.IndicadoresGestion.where({
              lead_id: prevLeadId,
            }).all();
            if (indList?.[0]) {
              await orm.IndicadoresGestion.where({ id: indList[0].id }).update({
                contador_duplicados: (indList[0].contador_duplicados || 0) + 1,
              });
            }
          }
        }
      }
    }

    const hasContactFields = Boolean(
      data.celular_1 ||
        data.celular_2 ||
        data.correo_1 ||
        data.correo_2 ||
        data.zona ||
        data.distrito ||
        data.provincia ||
        data.departamento ||
        data.pais ||
        data.direccion ||
        data.horario_preferido_contacto,
    );

    const hasAcademicaFields = Boolean(
      data.nivel_estudios ||
        data.institucion_educativa ||
        data.grado_estudio_actual ||
        data.ano_egreso ||
        data.carrera_especialidad,
    );

    const hasLaboralFields = Boolean(
      data.lugar_trabajo ||
        data.cargo ||
        data.profesion ||
        data.sector_economico,
    );

    const hasMarketingFields = Boolean(
      data.campaign_origin ||
        data.fuente ||
        data.utm_campaign ||
        data.utm_medium ||
        data.utm_source ||
        data.utm_content ||
        data.utm_term ||
        data.utm_id ||
        data.url_referencia ||
        data.fuente_heredada ||
        data.utm_campaign_heredada ||
        data.utm_id_heredada ||
        data.utm_term_heredada ||
        data.utm_content_heredada ||
        data.utm_source_heredada ||
        data.utm_medium_heredada,
    );

    // 4. Crear Lead y sus relaciones
    const createdLead = await orm.Lead.create({
      tenant_id: tenantId,
      primer_nombre: data.primer_nombre.trim(),
      segundo_nombre: data.segundo_nombre?.trim() || null,
      apellido_paterno: data.apellido_paterno?.trim() || null,
      apellido_materno: data.apellido_materno?.trim() || null,
      tipo_documento: data.tipo_documento?.trim() || null,
      numero_documento: data.numero_documento?.trim() || null,
      genero: data.genero?.trim() || null,
      fecha_nacimiento: data.fecha_nacimiento
        ? toInstant(data.fecha_nacimiento)
        : null,
      edad: data.edad ?? null,
      estado_civil: data.estado_civil?.trim() || null,
      cliente_potencial: data.cliente_potencial ?? true,
      datos_adicionales: data.datos_adicionales ?? {},

      // Si ya existía contacto en este tenant, reutilizamos la relación N:1
      ...(existingContactoId
        ? { contacto_id: existingContactoId }
        : hasContactFields
          ? {
              contacto_rel: (m: any) =>
                m.create({
                  celular_1: celularNorm || null,
                  celular_2: data.celular_2?.trim() || null,
                  correo_1: correoNorm || null,
                  correo_2: data.correo_2?.trim().toLowerCase() || null,
                  zona: data.zona || null,
                  distrito: data.distrito || null,
                  provincia: data.provincia || null,
                  departamento: data.departamento || null,
                  pais: data.pais || null,
                  direccion: data.direccion || null,
                  horario_preferido_contacto:
                    data.horario_preferido_contacto || null,
                }),
            }
          : {}),

      ...(hasAcademicaFields
        ? {
            academica_rel: (m: any) =>
              m.create({
                nivel_estudios: data.nivel_estudios || null,
                institucion_educativa: data.institucion_educativa || null,
                grado_estudio_actual: data.grado_estudio_actual || null,
                ano_egreso: data.ano_egreso || null,
                carrera_especialidad: data.carrera_especialidad || null,
              }),
          }
        : {}),

      ...(hasLaboralFields
        ? {
            laboral_rel: (m: any) =>
              m.create({
                lugar_trabajo: data.lugar_trabajo || null,
                cargo: data.cargo || null,
                profesion: data.profesion || null,
                sector_economico: data.sector_economico || null,
              }),
          }
        : {}),

      ...(hasMarketingFields
        ? {
            marketing_rel: (m: any) =>
              m.create({
                campaign_origin: data.campaign_origin || null,
                fuente: data.fuente || null,
                utm_campaign: data.utm_campaign || null,
                utm_medium: data.utm_medium || null,
                utm_source: data.utm_source || null,
                utm_content: data.utm_content || null,
                utm_term: data.utm_term || null,
                utm_id: data.utm_id || null,
                url_referencia: data.url_referencia || null,
                fuente_heredada: data.fuente_heredada || null,
                utm_campaign_heredada: data.utm_campaign_heredada || null,
                utm_id_heredada: data.utm_id_heredada || null,
                utm_term_heredada: data.utm_term_heredada || null,
                utm_content_heredada: data.utm_content_heredada || null,
                utm_source_heredada: data.utm_source_heredada || null,
                utm_medium_heredada: data.utm_medium_heredada || null,
              }),
          }
        : {}),

      ...(data.companions && data.companions.length > 0
        ? {
            companions: (m: any) =>
              m.create(
                data.companions!.map((comp) => ({
                  nombre: comp.nombre.trim(),
                  apellido: comp.apellido.trim(),
                  parentesco_relacion: comp.parentesco_relacion.trim(),
                  tipo_documento: comp.tipo_documento?.trim() || null,
                  numero_documento: comp.numero_documento?.trim() || null,
                  celular: comp.celular?.trim() || null,
                  correo: comp.correo?.trim().toLowerCase() || null,
                  datos_adicionales: comp.datos_adicionales ?? {},
                })),
              ),
          }
        : {}),
    });

    // 5. Autogenerar Gestión inicial vinculada al Lead, Stage, Comercial y Asesor
    const estadoInicial =
      initialStage.tipo === 'GANADO'
        ? 'GANADO'
        : initialStage.tipo === 'PERDIDO'
          ? 'PERDIDO'
          : 'ABIERTO';

    const gestion = await orm.Gestion.create({
      tenant_id: tenantId,
      lead_id: createdLead.id,
      user_id: advisor.id,
      comercial_id: comercial.id,
      stage_id: initialStage.id,
      estado: estadoInicial,
      nivel_interes: data.nivel_interes || null,
    });

    // 6. Autogenerar IndicadoresGestion (1:1 con Lead)
    const indicadores = await orm.IndicadoresGestion.create({
      lead_id: createdLead.id,
      tenant_id: tenantId,
      modificado_por: advisor.id,
      contador_total_interacciones: 0,
      contador_llamadas: 0,
      contador_llamadas_efectivas: 0,
      contador_whatsapp: 0,
      contador_correos: 0,
      contador_duplicados: duplicateLeadIds.length,
    });

    return {
      ...createdLead,
      es_duplicado: duplicateLeadIds.length > 0,
      leads_previos_ids: duplicateLeadIds,
      gestion_activa: {
        ...gestion,
        stage: initialStage,
        comercial,
        propietario: {
          id: advisor.id,
          nombres: advisor.nombres,
          apellidos: advisor.apellidos,
          correo: advisor.correo,
        },
      },
      indicadores_gestion: indicadores,
    };
  }

  async getLeadsByTenant(
    tenantId: number,
    currentUser?: any,
    filters?: {
      stage_id?: number;
      user_id?: number;
      estado?: string;
      search?: string;
    },
  ) {
    const orm = this.prisma.client.orm.public as any;

    const [
      leads,
      gestiones,
      stages,
      comerciales,
      users,
      indicadores,
      allContactos,
      allMarketings,
      allCompanions,
    ] = await Promise.all([
      orm.Lead.where({ tenant_id: tenantId }).all(),
      orm.Gestion.where({ tenant_id: tenantId }).all(),
      orm.Stage.where({ tenant_id: tenantId }).all(),
      orm.Comercial.where({ tenant_id: tenantId }).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
      orm.IndicadoresGestion.where({ tenant_id: tenantId }).all(),
      orm.Contacto.where({}).all(),
      orm.Marketing.where({}).all(),
      orm.Companion.where({}).all(),
    ]);

    const stagesMap = new Map(stages.map((s: any) => [s.id, s]));
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );
    const contactosMap = new Map(allContactos.map((c: any) => [c.id, c]));
    const marketingsMap = new Map(allMarketings.map((m: any) => [m.id, m]));
    const indicadoresMap = new Map(indicadores.map((i: any) => [i.lead_id, i]));

    const companionsByLead = new Map<number, any[]>();
    for (const comp of allCompanions) {
      const list = companionsByLead.get(comp.lead_id) || [];
      list.push(comp);
      companionsByLead.set(comp.lead_id, list);
    }

    const gestionesByLead = new Map<number, any[]>();
    for (const g of gestiones) {
      const list = gestionesByLead.get(g.lead_id) || [];
      list.push({
        ...g,
        stage: stagesMap.get(g.stage_id) || null,
        comercial: comercialesMap.get(g.comercial_id) || null,
        propietario: usersMap.get(g.user_id) || null,
      });
      gestionesByLead.set(g.lead_id, list);
    }

    const isAsesorSoloPropio =
      currentUser?.rol?.toLowerCase() === 'asesor' &&
      !currentUser?.permisos?.ver_equipo;

    let resultado = leads.map((lead: any) => {
      const leadGestiones = (gestionesByLead.get(lead.id) || []).sort(
        (a: any, b: any) => b.id - a.id,
      );
      const gestionActiva = leadGestiones[0] || null;

      return {
        ...lead,
        contacto_rel: lead.contacto_id ? contactosMap.get(lead.contacto_id) || null : null,
        marketing_rel: lead.marketing_id ? marketingsMap.get(lead.marketing_id) || null : null,
        companions: companionsByLead.get(lead.id) || [],
        indicadores_gestion: indicadoresMap.get(lead.id) || null,
        gestion_activa: gestionActiva,
        gestiones: leadGestiones,
      };
    });

    // Restricción automática de cartera si es asesor sin permiso ver_equipo
    if (isAsesorSoloPropio) {
      const myUserId = currentUser.sub ?? currentUser.id;
      resultado = resultado.filter(
        (item: any) => item.gestion_activa?.user_id === myUserId,
      );
    }

    // Filtros opcionales por query params
    if (filters?.stage_id) {
      resultado = resultado.filter(
        (item: any) => item.gestion_activa?.stage_id === filters.stage_id,
      );
    }
    if (filters?.user_id) {
      resultado = resultado.filter(
        (item: any) => item.gestion_activa?.user_id === filters.user_id,
      );
    }
    if (filters?.estado) {
      const estadoNorm = filters.estado.trim().toUpperCase();
      resultado = resultado.filter(
        (item: any) => item.gestion_activa?.estado?.toUpperCase() === estadoNorm,
      );
    }
    if (filters?.search?.trim()) {
      const term = filters.search.trim().toLowerCase();
      resultado = resultado.filter((item: any) => {
        const nombreCompleto = `${item.primer_nombre || ''} ${item.segundo_nombre || ''} ${item.apellido_paterno || ''} ${item.apellido_materno || ''}`.toLowerCase();
        const doc = (item.numero_documento || '').toLowerCase();
        const correo = (item.contacto_rel?.correo_1 || '').toLowerCase();
        const celular = (item.contacto_rel?.celular_1 || '').toLowerCase();
        return (
          nombreCompleto.includes(term) ||
          doc.includes(term) ||
          correo.includes(term) ||
          celular.includes(term)
        );
      });
    }

    return resultado.sort((a: any, b: any) => b.id - a.id);
  }

  async getLeadById(tenantId: number, leadId: number) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({
      id: leadId,
      tenant_id: tenantId,
    }).all();

    const lead = leads?.[0];
    if (!lead) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    const [
      contactos,
      academicas,
      laborales,
      marketings,
      companions,
      indicadores,
      gestiones,
      interacciones,
      stages,
      comerciales,
      users,
    ] = await Promise.all([
      lead.contacto_id ? orm.Contacto.where({ id: lead.contacto_id }).all() : Promise.resolve([]),
      lead.academica_id
        ? orm.InformacionAcademica.where({ id: lead.academica_id }).all()
        : Promise.resolve([]),
      lead.laboral_id
        ? orm.InformacionLaboral.where({ id: lead.laboral_id }).all()
        : Promise.resolve([]),
      lead.marketing_id
        ? orm.Marketing.where({ id: lead.marketing_id }).all()
        : Promise.resolve([]),
      orm.Companion.where({ lead_id: leadId }).all(),
      orm.IndicadoresGestion.where({ lead_id: leadId }).all(),
      orm.Gestion.where({ lead_id: leadId, tenant_id: tenantId }).all(),
      orm.Interaccion.where({ lead_id: leadId, tenant_id: tenantId }).all(),
      orm.Stage.where({ tenant_id: tenantId }).all(),
      orm.Comercial.where({ tenant_id: tenantId }).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
    ]);

    const stagesMap = new Map(stages.map((s: any) => [s.id, s]));
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );

    const gestionesEnriquecidas = gestiones
      .map((g: any) => ({
        ...g,
        stage: stagesMap.get(g.stage_id) || null,
        comercial: comercialesMap.get(g.comercial_id) || null,
        propietario: usersMap.get(g.user_id) || null,
      }))
      .sort((a: any, b: any) => b.id - a.id);

    const interaccionesEnriquecidas = interacciones
      .map((i: any) => ({
        ...i,
        usuario: usersMap.get(i.user_id) || null,
      }))
      .sort((a: any, b: any) => b.id - a.id);

    return {
      ...lead,
      contacto_rel: contactos?.[0] || null,
      academica_rel: academicas?.[0] || null,
      laboral_rel: laborales?.[0] || null,
      marketing_rel: marketings?.[0] || null,
      companions: companions || [],
      indicadores_gestion: indicadores?.[0] || null,
      gestion_activa: gestionesEnriquecidas[0] || null,
      gestiones: gestionesEnriquecidas,
      interacciones: interaccionesEnriquecidas,
    };
  }

  async updateLead(tenantId: number, leadId: number, dto: UpdateLeadDto) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({
      id: leadId,
      tenant_id: tenantId,
    }).all();

    const lead = leads?.[0];
    if (!lead) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    const leadUpdates: Record<string, any> = {};
    if (dto.primer_nombre !== undefined) leadUpdates.primer_nombre = dto.primer_nombre.trim();
    if (dto.segundo_nombre !== undefined) leadUpdates.segundo_nombre = dto.segundo_nombre?.trim() || null;
    if (dto.apellido_paterno !== undefined) leadUpdates.apellido_paterno = dto.apellido_paterno?.trim() || null;
    if (dto.apellido_materno !== undefined) leadUpdates.apellido_materno = dto.apellido_materno?.trim() || null;
    if (dto.cliente_potencial !== undefined) leadUpdates.cliente_potencial = dto.cliente_potencial;
    if (dto.tipo_documento !== undefined) leadUpdates.tipo_documento = dto.tipo_documento?.trim() || null;
    if (dto.numero_documento !== undefined) leadUpdates.numero_documento = dto.numero_documento?.trim() || null;
    if (dto.genero !== undefined) leadUpdates.genero = dto.genero?.trim() || null;
    if (dto.fecha_nacimiento !== undefined) {
      leadUpdates.fecha_nacimiento = dto.fecha_nacimiento ? new Date(dto.fecha_nacimiento) : null;
    }
    if (dto.edad !== undefined) leadUpdates.edad = dto.edad;
    if (dto.estado_civil !== undefined) leadUpdates.estado_civil = dto.estado_civil?.trim() || null;
    if (dto.datos_adicionales !== undefined) leadUpdates.datos_adicionales = dto.datos_adicionales;

    // Upsert Contacto
    if (dto.contacto) {
      if (lead.contacto_id) {
        await orm.Contacto.where({ id: lead.contacto_id }).update(dto.contacto);
      } else {
        const createdContacto = await orm.Contacto.create(dto.contacto);
        leadUpdates.contacto_id = createdContacto.id;
      }
    }

    // Upsert InformacionAcademica
    if (dto.academica) {
      if (lead.academica_id) {
        await orm.InformacionAcademica.where({ id: lead.academica_id }).update(dto.academica);
      } else {
        const createdAcademica = await orm.InformacionAcademica.create(dto.academica);
        leadUpdates.academica_id = createdAcademica.id;
      }
    }

    // Upsert InformacionLaboral
    if (dto.laboral) {
      if (lead.laboral_id) {
        await orm.InformacionLaboral.where({ id: lead.laboral_id }).update(dto.laboral);
      } else {
        const createdLaboral = await orm.InformacionLaboral.create(dto.laboral);
        leadUpdates.laboral_id = createdLaboral.id;
      }
    }

    if (Object.keys(leadUpdates).length > 0) {
      await orm.Lead.where({ id: leadId }).update(leadUpdates);
    }

    return this.getLeadById(tenantId, leadId);
  }

  // --- Gestión de Companions (Acompañantes) ---
  async addCompanion(tenantId: number, leadId: number, dto: CreateCompanionDto) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({ id: leadId, tenant_id: tenantId }).all();
    if (!leads?.length) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    return orm.Companion.create({
      lead_id: leadId,
      parentesco_relacion: dto.parentesco_relacion.trim(),
      nombre: dto.nombre.trim(),
      apellido: dto.apellido.trim(),
      tipo_documento: dto.tipo_documento?.trim() || null,
      numero_documento: dto.numero_documento?.trim() || null,
      celular: dto.celular?.trim() || null,
      correo: dto.correo?.trim().toLowerCase() || null,
      datos_adicionales: dto.datos_adicionales ?? {},
    });
  }

  async updateCompanion(
    tenantId: number,
    leadId: number,
    companionId: number,
    dto: UpdateCompanionDto,
  ) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({ id: leadId, tenant_id: tenantId }).all();
    if (!leads?.length) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    const existing = await orm.Companion.where({
      id: companionId,
      lead_id: leadId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException('Acompañante no encontrado para este lead.');
    }

    await orm.Companion.where({ id: companionId }).update(dto);
    const updated = await orm.Companion.where({ id: companionId }).all();
    return updated?.[0];
  }

  async removeCompanion(tenantId: number, leadId: number, companionId: number) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({ id: leadId, tenant_id: tenantId }).all();
    if (!leads?.length) {
      throw new NotFoundException('Lead no encontrado en tu organización.');
    }

    const existing = await orm.Companion.where({
      id: companionId,
      lead_id: leadId,
    }).all();

    if (!existing?.length) {
      throw new NotFoundException('Acompañante no encontrado para este lead.');
    }

    await orm.Companion.where({ id: companionId }).delete();
    return { deleted: true, id: companionId };
  }

  async deleteLead(tenantId: number, leadId: number) {
    const orm = this.prisma.client.orm.public as any;

    const leads = await orm.Lead.where({
      id: leadId,
      tenant_id: tenantId,
    }).all();

    const lead = leads?.[0];
    if (!lead) {
      throw new NotFoundException('Lead no encontrado o no pertenece a tu organización.');
    }

    // 1. Eliminar dependencias hijas directas
    const gestiones = await orm.Gestion.where({ lead_id: leadId }).all();
    if (gestiones?.length) {
      for (const gestion of gestiones) {
        const ventas = await orm.Venta.where({ gestion_id: gestion.id }).all();
        for (const venta of ventas) {
          await orm.Pago.where({ venta_id: venta.id }).delete();
        }
        await orm.Venta.where({ gestion_id: gestion.id }).delete();
        await orm.Interaccion.where({ gestion_id: gestion.id }).delete();
      }
      await orm.Gestion.where({ lead_id: leadId }).delete();
    }

    await orm.Interaccion.where({ lead_id: leadId }).delete();
    await orm.Companion.where({ lead_id: leadId }).delete();
    await orm.IndicadoresGestion.where({ lead_id: leadId }).delete();

    // 2. Eliminar el Lead principal
    await orm.Lead.where({ id: leadId }).delete();

    // 3. Eliminar satélites N:1 solo si ningún otro Lead los está referenciando
    if (lead.contacto_id) {
      const otros = await orm.Lead.where({ contacto_id: lead.contacto_id }).all();
      if (!otros?.length) {
        await orm.Contacto.where({ id: lead.contacto_id }).delete();
      }
    }
    if (lead.marketing_id) {
      const otros = await orm.Lead.where({ marketing_id: lead.marketing_id }).all();
      if (!otros?.length) {
        await orm.Marketing.where({ id: lead.marketing_id }).delete();
      }
    }
    if (lead.academica_id) {
      const otros = await orm.Lead.where({ academica_id: lead.academica_id }).all();
      if (!otros?.length) {
        await orm.InformacionAcademica.where({ id: lead.academica_id }).delete();
      }
    }
    if (lead.laboral_id) {
      const otros = await orm.Lead.where({ laboral_id: lead.laboral_id }).all();
      if (!otros?.length) {
        await orm.InformacionLaboral.where({ id: lead.laboral_id }).delete();
      }
    }

    return {
      deleted: true,
      id: leadId,
      mensaje: 'Lead y sus registros asociados fueron eliminados correctamente.',
    };
  }
}