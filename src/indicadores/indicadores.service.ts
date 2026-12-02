import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class IndicadoresService {
  constructor(private readonly prisma: PrismaService) {}

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  async getDashboard(
    tenantId: number,
    currentUser: any,
    filters?: {
      desde?: string;
      hasta?: string;
      comercial_id?: number;
      user_id?: number;
    },
  ) {
    const orm = this.prisma.client.orm.public as any;

    const [
      leads,
      gestiones,
      indicadores,
      stages,
      comerciales,
      users,
      ventas,
      allPagos,
      allMarketings,
    ] = await Promise.all([
      orm.Lead.where({ tenant_id: tenantId }).all(),
      orm.Gestion.where({ tenant_id: tenantId }).all(),
      orm.IndicadoresGestion.where({ tenant_id: tenantId }).all(),
      orm.Stage.where({ tenant_id: tenantId }).all(),
      orm.Comercial.where({ tenant_id: tenantId }).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
      orm.Venta.where({ tenant_id: tenantId }).all(),
      orm.Pago.where({}).all(),
      orm.Marketing.where({}).all(),
    ]);

    const stagesOrdenados = stages.sort((a: any, b: any) => a.orden - b.orden);
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const marketingsMap = new Map(allMarketings.map((m: any) => [m.id, m]));
    const indicadoresMap = new Map(indicadores.map((i: any) => [i.lead_id, i]));

    const pagosByVenta = new Map<number, number>();
    for (const p of allPagos) {
      const prev = pagosByVenta.get(p.venta_id) || 0;
      pagosByVenta.set(p.venta_id, prev + Number(p.monto_pagado || 0));
    }

    const ventasByGestion = new Map<number, any[]>();
    for (const v of ventas) {
      if (v.estado_venta === 'ANULADO') continue;
      const list = ventasByGestion.get(v.gestion_id) || [];
      list.push(v);
      ventasByGestion.set(v.gestion_id, list);
    }

    // Si es asesor sin permiso ver_equipo, limitar métricas a su propia cartera
    const isAsesorSoloPropio =
      currentUser?.rol?.toLowerCase() === 'asesor' &&
      !currentUser?.permisos?.ver_equipo;
    const effectiveUserId = isAsesorSoloPropio
      ? (currentUser.sub ?? currentUser.id)
      : filters?.user_id;

    const desdeDate = filters?.desde ? new Date(filters.desde) : null;
    const hastaDate = filters?.hasta ? new Date(filters.hasta) : null;

    // Filtrar gestiones según período, producto y asesor
    const gestionesFiltradas = gestiones.filter((g: any) => {
      if (effectiveUserId && g.user_id !== effectiveUserId) return false;
      if (filters?.comercial_id && g.comercial_id !== filters.comercial_id) {
        return false;
      }
      if (desdeDate && new Date(g.createdAt) < desdeDate) return false;
      if (hastaDate && new Date(g.createdAt) > hastaDate) return false;
      return true;
    });

    const leadIdsFiltrados = new Set(
      gestionesFiltradas.map((g: any) => g.lead_id),
    );
    const leadsFiltrados = leads.filter((l: any) =>
      leadIdsFiltrados.has(l.id),
    );

    // 1. KPIs Generales y SLA
    const ahora = new Date();
    const limite48hMs = 48 * 60 * 60 * 1000;

    let sinContactar = 0;
    let sinSeguimiento48h = 0;
    let sumaTiempoPrimerContacto = 0;
    let countPrimerContacto = 0;
    let totalInteracciones = 0;
    let totalLlamadas = 0;
    let totalLlamadasEfectivas = 0;
    let totalWhatsapp = 0;
    let totalCorreos = 0;
    let totalDuplicados = 0;

    for (const lead of leadsFiltrados) {
      const ind: any = indicadoresMap.get(lead.id);
      const gestionLead = gestionesFiltradas.find(
        (g: any) => g.lead_id === lead.id,
      );

      if (!ind?.fecha_primer_contacto) {
        sinContactar++;
      } else {
        if (
          ind.tiempo_primer_contacto_min !== null &&
          ind.tiempo_primer_contacto_min !== undefined
        ) {
          sumaTiempoPrimerContacto += Number(ind.tiempo_primer_contacto_min);
          countPrimerContacto++;
        }
      }

      if (gestionLead?.estado === 'ABIERTO') {
        const ultimaActividad = ind?.fecha_ultimo_contacto
          ? new Date(ind.fecha_ultimo_contacto)
          : new Date(lead.createdAt);
        if (ahora.getTime() - ultimaActividad.getTime() > limite48hMs) {
          sinSeguimiento48h++;
        }
      }

      if (ind) {
        totalInteracciones += ind.contador_total_interacciones || 0;
        totalLlamadas += ind.contador_llamadas || 0;
        totalLlamadasEfectivas += ind.contador_llamadas_efectivas || 0;
        totalWhatsapp += ind.contador_whatsapp || 0;
        totalCorreos += ind.contador_correos || 0;
        totalDuplicados += ind.contador_duplicados || 0;
      }
    }

    const totalLeads = leadsFiltrados.length;
    const gestionesGanadas = gestionesFiltradas.filter(
      (g: any) => g.estado === 'GANADO',
    ).length;
    const gestionesPerdidas = gestionesFiltradas.filter(
      (g: any) => g.estado === 'PERDIDO',
    ).length;
    const gestionesAbiertas = gestionesFiltradas.filter(
      (g: any) => g.estado === 'ABIERTO',
    ).length;

    // 2. KPIs Financieros (Ventas y Cobranzas)
    let ventasCerradas = 0;
    let ingresosTotales = 0;
    let totalRecaudado = 0;
    let saldoPorCobrar = 0;

    for (const g of gestionesFiltradas) {
      const ventasGestion = ventasByGestion.get(g.id) || [];
      for (const v of ventasGestion) {
        ventasCerradas++;
        ingresosTotales += Number(v.monto_final || 0);
        saldoPorCobrar += Number(v.saldo_pendiente || 0);
        totalRecaudado += pagosByVenta.get(v.id) || 0;
      }
    }

    // 3. Embudo por Etapas (Stages)
    const embudoEtapas = stagesOrdenados.map((stage: any) => {
      const enEtapa = gestionesFiltradas.filter(
        (g: any) => g.stage_id === stage.id,
      );
      const valorPotencial = enEtapa.reduce((acc: number, g: any) => {
        const prod: any = comercialesMap.get(g.comercial_id);
        return acc + Number(prod?.precio || 0);
      }, 0);

      return {
        stage_id: stage.id,
        nombre_fase: stage.nombre_fase,
        tipo: stage.tipo,
        orden: stage.orden,
        cantidad: enEtapa.length,
        porcentaje:
          gestionesFiltradas.length > 0
            ? this.round2((enEtapa.length / gestionesFiltradas.length) * 100)
            : 0,
        valor_estimado: this.round2(valorPotencial),
      };
    });

    // 4. Rendimiento por Asesor
    const usuariosEvaluar = effectiveUserId
      ? users.filter((u: any) => u.id === effectiveUserId)
      : users.filter((u: any) => u.status === true);

    const rendimientoAsesores = usuariosEvaluar
      .map((u: any) => {
        const gestionesAsesor = gestionesFiltradas.filter(
          (g: any) => g.user_id === u.id,
        );
        const ganadas = gestionesAsesor.filter(
          (g: any) => g.estado === 'GANADO',
        ).length;

        let sinContactoAsesor = 0;
        let interaccionesAsesor = 0;
        let efectivasAsesor = 0;
        let whatsappAsesor = 0;
        let sumaMinutos = 0;
        let countRespuestas = 0;
        let vendidoAsesor = 0;
        let recaudadoAsesor = 0;

        for (const g of gestionesAsesor) {
          const ind: any = indicadoresMap.get(g.lead_id);
          if (!ind?.fecha_primer_contacto) {
            sinContactoAsesor++;
          } else if (
            ind.tiempo_primer_contacto_min !== null &&
            ind.tiempo_primer_contacto_min !== undefined
          ) {
            sumaMinutos += Number(ind.tiempo_primer_contacto_min);
            countRespuestas++;
          }

          if (ind) {
            interaccionesAsesor += ind.contador_total_interacciones || 0;
            efectivasAsesor += ind.contador_llamadas_efectivas || 0;
            whatsappAsesor += ind.contador_whatsapp || 0;
          }

          const ventasG = ventasByGestion.get(g.id) || [];
          for (const v of ventasG) {
            vendidoAsesor += Number(v.monto_final || 0);
            recaudadoAsesor += pagosByVenta.get(v.id) || 0;
          }
        }

        return {
          user_id: u.id,
          asesor: `${u.nombres} ${u.apellidos}`.trim(),
          correo: u.correo,
          leads_asignados: gestionesAsesor.length,
          sin_contactar: sinContactoAsesor,
          gestiones_ganadas: ganadas,
          tasa_conversion_pct:
            gestionesAsesor.length > 0
              ? this.round2((ganadas / gestionesAsesor.length) * 100)
              : 0,
          tiempo_promedio_respuesta_min:
            countRespuestas > 0
              ? Math.round(sumaMinutos / countRespuestas)
              : null,
          total_interacciones: interaccionesAsesor,
          llamadas_efectivas: efectivasAsesor,
          whatsapp: whatsappAsesor,
          monto_vendido: this.round2(vendidoAsesor),
          monto_recaudado: this.round2(recaudadoAsesor),
        };
      })
      .sort((a: any, b: any) => b.monto_vendido - a.monto_vendido);

    // 5. Atribución de Marketing (por Fuente y Campaña UTM)
    const leadsMap = new Map(leadsFiltrados.map((l: any) => [l.id, l]));
    const porCampana = new Map<string, any>();
    const porFuente = new Map<string, any>();

    for (const g of gestionesFiltradas) {
      const lead: any = leadsMap.get(g.lead_id);
      if (!lead) continue;

      const mkt: any = lead.marketing_id
        ? marketingsMap.get(lead.marketing_id)
        : null;
      const ind: any = indicadoresMap.get(lead.id);

      const campanaKey = mkt?.utm_campaign || 'Sin campaña (Orgánico / Directo)';
      const fuenteKey = mkt?.fuente || mkt?.utm_source || 'Directo';

      const ventasG = ventasByGestion.get(g.id) || [];
      const ingresosG = ventasG.reduce(
        (acc: number, v: any) => acc + Number(v.monto_final || 0),
        0,
      );

      // Acumular por campaña
      const itemCamp = porCampana.get(campanaKey) || {
        utm_campaign: campanaKey,
        total_leads: 0,
        contactados: 0,
        ganados: 0,
        ingresos: 0,
      };
      itemCamp.total_leads++;
      if (ind?.fecha_primer_contacto) itemCamp.contactados++;
      if (g.estado === 'GANADO') itemCamp.ganados++;
      itemCamp.ingresos += ingresosG;
      porCampana.set(campanaKey, itemCamp);

      // Acumular por fuente
      const itemFuente = porFuente.get(fuenteKey) || {
        fuente: fuenteKey,
        total_leads: 0,
        contactados: 0,
        ganados: 0,
        ingresos: 0,
      };
      itemFuente.total_leads++;
      if (ind?.fecha_primer_contacto) itemFuente.contactados++;
      if (g.estado === 'GANADO') itemFuente.ganados++;
      itemFuente.ingresos += ingresosG;
      porFuente.set(fuenteKey, itemFuente);
    }

    const formatAtribucion = (map: Map<string, any>) =>
      Array.from(map.values())
        .map((item) => ({
          ...item,
          ingresos: this.round2(item.ingresos),
          tasa_conversion_pct:
            item.total_leads > 0
              ? this.round2((item.ganados / item.total_leads) * 100)
              : 0,
        }))
        .sort((a, b) => b.total_leads - a.total_leads);

    return {
      resumen: {
        total_leads: totalLeads,
        gestiones_abiertas: gestionesAbiertas,
        gestiones_ganadas: gestionesGanadas,
        gestiones_perdidas: gestionesPerdidas,
        tasa_conversion_pct:
          gestionesFiltradas.length > 0
            ? this.round2((gestionesGanadas / gestionesFiltradas.length) * 100)
            : 0,
        leads_sin_contactar: sinContactar,
        leads_sin_seguimiento_48h: sinSeguimiento48h,
        tiempo_promedio_primer_contacto_min:
          countPrimerContacto > 0
            ? Math.round(sumaTiempoPrimerContacto / countPrimerContacto)
            : null,
        total_duplicados: totalDuplicados,
      },
      finanzas: {
        ventas_cerradas: ventasCerradas,
        ingresos_totales: this.round2(ingresosTotales),
        total_recaudado: this.round2(totalRecaudado),
        saldo_por_cobrar: this.round2(saldoPorCobrar),
      },
      actividad_canales: {
        total_interacciones: totalInteracciones,
        llamadas: totalLlamadas,
        llamadas_efectivas: totalLlamadasEfectivas,
        whatsapp: totalWhatsapp,
        correos: totalCorreos,
      },
      embudo_etapas: embudoEtapas,
      rendimiento_asesores: rendimientoAsesores,
      atribucion_marketing: {
        por_campana: formatAtribucion(porCampana),
        por_fuente: formatAtribucion(porFuente),
      },
    };
  }

  async getAlertasSla(tenantId: number, currentUser: any, horasSinContacto = 24) {
    const orm = this.prisma.client.orm.public as any;

    const [
      gestiones,
      leads,
      indicadores,
      contactos,
      comerciales,
      users,
    ] = await Promise.all([
      orm.Gestion.where({ tenant_id: tenantId, estado: 'ABIERTO' }).all(),
      orm.Lead.where({ tenant_id: tenantId }).all(),
      orm.IndicadoresGestion.where({ tenant_id: tenantId }).all(),
      orm.Contacto.where({}).all(),
      orm.Comercial.where({ tenant_id: tenantId }).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
    ]);

    const leadsMap = new Map(leads.map((l: any) => [l.id, l]));
    const indicadoresMap = new Map(indicadores.map((i: any) => [i.lead_id, i]));
    const contactosMap = new Map(contactos.map((c: any) => [c.id, c]));
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos },
      ]),
    );

    const isAsesorSoloPropio =
      currentUser?.rol?.toLowerCase() === 'asesor' &&
      !currentUser?.permisos?.ver_equipo;
    const myUserId = currentUser.sub ?? currentUser.id;

    const ahora = new Date();
    const umbralMs = horasSinContacto * 60 * 60 * 1000;
    const alertas: any[] = [];

    for (const g of gestiones) {
      if (isAsesorSoloPropio && g.user_id !== myUserId) continue;

      const lead: any = leadsMap.get(g.lead_id);
      if (!lead) continue;

      const ind: any = indicadoresMap.get(lead.id);
      const contacto: any = lead.contacto_id
        ? contactosMap.get(lead.contacto_id)
        : null;
      const comercial: any = comercialesMap.get(g.comercial_id);
      const asesor: any = usersMap.get(g.user_id);

      const nuncaContactado = !ind?.fecha_primer_contacto;
      const referenciaFecha = ind?.fecha_ultimo_contacto
        ? new Date(ind.fecha_ultimo_contacto)
        : new Date(lead.createdAt);
      const transcurridoMs = ahora.getTime() - referenciaFecha.getTime();

      if (nuncaContactado || transcurridoMs >= umbralMs) {
        const horasTranscurridas = Math.floor(transcurridoMs / (1000 * 60 * 60));

        alertas.push({
          gestion_id: g.id,
          lead_id: lead.id,
          cliente: `${lead.primer_nombre || ''} ${lead.apellido_paterno || ''}`.trim(),
          celular: contacto?.celular_1 || null,
          correo: contacto?.correo_1 || null,
          producto: comercial?.producto || comercial?.unidad_negocio || null,
          asesor,
          motivo_alerta: nuncaContactado
            ? 'SIN_PRIMER_CONTACTO'
            : 'SEGUIMIENTO_VENCIDO',
          horas_sin_atencion: horasTranscurridas,
          dias_sin_relacionamiento: Math.floor(horasTranscurridas / 24),
          fecha_creacion_lead: lead.createdAt,
          fecha_ultimo_contacto: ind?.fecha_ultimo_contacto || null,
        });
      }
    }

    return alertas.sort(
      (a, b) => b.horas_sin_atencion - a.horas_sin_atencion,
    );
  }
}