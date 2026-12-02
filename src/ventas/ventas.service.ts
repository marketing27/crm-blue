import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePagoDto } from './dto/create-pago.dto.js';
import { CreateVentaDto } from './dto/create-venta.dto.js';
import { UpdateVentaDto } from './dto/update-venta.dto.js';

@Injectable()
export class VentasService {
  constructor(private readonly prisma: PrismaService) {}

  private round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private async recalcularSaldoYEstado(ventaId: number, montoFinal: number, estadoActual: string) {
    const orm = this.prisma.client.orm.public as any;

    if (estadoActual === 'ANULADO') {
      await orm.Venta.where({ id: ventaId }).update({
        saldo_pendiente: 0,
        estado_venta: 'ANULADO',
      });
      return;
    }

    const pagos = await orm.Pago.where({ venta_id: ventaId }).all();
    const totalPagado = this.round2(
      (pagos || []).reduce(
        (acc: number, p: any) => acc + Number(p.monto_pagado || 0),
        0,
      ),
    );

    if (totalPagado - montoFinal > 0.01) {
      throw new BadRequestException(
        `El monto final (${montoFinal}) no puede ser menor al total ya pagado (${totalPagado}).`,
      );
    }

    const nuevoSaldo = Math.max(0, this.round2(montoFinal - totalPagado));
    let nuevoEstado = 'PENDIENTE';

    if (nuevoSaldo === 0) {
      nuevoEstado = 'PAGADO';
    } else if (totalPagado > 0) {
      nuevoEstado = 'PARCIAL';
    }

    await orm.Venta.where({ id: ventaId }).update({
      monto_final: montoFinal,
      saldo_pendiente: nuevoSaldo,
      estado_venta: nuevoEstado,
    });
  }

  async findAllByTenant(
    tenantId: number,
    currentUser: any,
    filters?: {
      estado_venta?: string;
      gestion_id?: number;
      user_id?: number;
      desde?: string;
      hasta?: string;
    },
  ) {
    const orm = this.prisma.client.orm.public as any;

    const [
      ventas,
      gestiones,
      leads,
      comerciales,
      users,
      contactos,
      allPagos,
    ] = await Promise.all([
      orm.Venta.where({ tenant_id: tenantId }).all(),
      orm.Gestion.where({ tenant_id: tenantId }).all(),
      orm.Lead.where({ tenant_id: tenantId }).all(),
      orm.Comercial.where({ tenant_id: tenantId }).all(),
      orm.User.where({ tenant_id: tenantId }).all(),
      orm.Contacto.where({}).all(),
      orm.Pago.where({}).all(),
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
    const comercialesMap = new Map(comerciales.map((c: any) => [c.id, c]));
    const usersMap = new Map(
      users.map((u: any) => [
        u.id,
        { id: u.id, nombres: u.nombres, apellidos: u.apellidos, correo: u.correo },
      ]),
    );

    const gestionesMap = new Map(
      gestiones.map((g: any) => [
        g.id,
        {
          ...g,
          lead: leadsMap.get(g.lead_id) || null,
          comercial: comercialesMap.get(g.comercial_id) || null,
          propietario: usersMap.get(g.user_id) || null,
        },
      ]),
    );

    const pagosByVenta = new Map<number, any[]>();
    for (const p of allPagos) {
      const list = pagosByVenta.get(p.venta_id) || [];
      list.push(p);
      pagosByVenta.set(p.venta_id, list);
    }

    const isAsesorSoloPropio =
      currentUser?.rol?.toLowerCase() === 'asesor' &&
      !currentUser?.permisos?.ver_equipo;

    let resultado = ventas.map((v: any) => {
      const gestion: any = gestionesMap.get(v.gestion_id) || null;
      const pagosVenta = (pagosByVenta.get(v.id) || []).sort(
        (a: any, b: any) => b.id - a.id,
      );

      return {
        ...v,
        precio_unitario: Number(v.precio_unitario || 0),
        descuento: Number(v.descuento || 0),
        monto_final: Number(v.monto_final || 0),
        saldo_pendiente: Number(v.saldo_pendiente || 0),
        gestion,
        pagos: pagosVenta,
      };
    });

    if (isAsesorSoloPropio) {
      const myUserId = currentUser.sub ?? currentUser.id;
      resultado = resultado.filter(
        (v: any) => v.gestion?.user_id === myUserId,
      );
    }

    if (filters?.estado_venta) {
      const estNorm = filters.estado_venta.trim().toUpperCase();
      resultado = resultado.filter(
        (v: any) => v.estado_venta?.toUpperCase() === estNorm,
      );
    }
    if (filters?.gestion_id) {
      resultado = resultado.filter(
        (v: any) => v.gestion_id === filters.gestion_id,
      );
    }
    if (filters?.user_id) {
      resultado = resultado.filter(
        (v: any) => v.gestion?.user_id === filters.user_id,
      );
    }
    if (filters?.desde) {
      const desdeDate = new Date(filters.desde);
      resultado = resultado.filter(
        (v: any) => new Date(v.createdAt) >= desdeDate,
      );
    }
    if (filters?.hasta) {
      const hastaDate = new Date(filters.hasta);
      resultado = resultado.filter(
        (v: any) => new Date(v.createdAt) <= hastaDate,
      );
    }

    return resultado.sort((a: any, b: any) => b.id - a.id);
  }

  async getCalendario(
    tenantId: number,
    currentUser: any,
    desde?: string,
    hasta?: string,
  ) {
    const todas = await this.findAllByTenant(tenantId, currentUser);

    const desdeDate = desde ? new Date(desde) : null;
    const hastaDate = hasta ? new Date(hasta) : null;

    return todas
      .filter((v: any) => {
        if (v.estado_venta === 'ANULADO') return false;
        if (!v.fecha_inicio) return false;

        const inicio = new Date(v.fecha_inicio);
        const fin = v.fecha_fin ? new Date(v.fecha_fin) : inicio;

        if (desdeDate && fin < desdeDate) return false;
        if (hastaDate && inicio > hastaDate) return false;

        return true;
      })
      .map((v: any) => {
        const lead = v.gestion?.lead;
        const comercial = v.gestion?.comercial;
        const clienteNombre = lead
          ? `${lead.primer_nombre || ''} ${lead.apellido_paterno || ''}`.trim()
          : 'Cliente';
        const servicioNombre =
          comercial?.producto || comercial?.unidad_negocio || 'Servicio';

        return {
          venta_id: v.id,
          gestion_id: v.gestion_id,
          titulo: `${clienteNombre} — ${servicioNombre}`,
          fecha_inicio: v.fecha_inicio,
          fecha_fin: v.fecha_fin || v.fecha_inicio,
          cantidad_personas_final: v.cantidad_personas_final,
          estado_venta: v.estado_venta,
          monto_final: v.monto_final,
          saldo_pendiente: v.saldo_pendiente,
          lead,
          comercial,
          propietario: v.gestion?.propietario || null,
        };
      })
      .sort(
        (a: any, b: any) =>
          new Date(a.fecha_inicio).getTime() - new Date(b.fecha_inicio).getTime(),
      );
  }

  async findOne(tenantId: number, id: number) {
    const orm = this.prisma.client.orm.public as any;

    const ventas = await orm.Venta.where({
      id,
      tenant_id: tenantId,
    }).all();

    const venta = ventas?.[0];
    if (!venta) {
      throw new NotFoundException('Venta no encontrada en tu organización.');
    }

    const [gestiones, pagos] = await Promise.all([
      orm.Gestion.where({ id: venta.gestion_id }).all(),
      orm.Pago.where({ venta_id: id }).all(),
    ]);

    const gestion = gestiones?.[0] || null;
    let lead = null;
    let comercial = null;
    let propietario = null;

    if (gestion) {
      const [leads, comerciales, users] = await Promise.all([
        orm.Lead.where({ id: gestion.lead_id }).all(),
        orm.Comercial.where({ id: gestion.comercial_id }).all(),
        orm.User.where({ id: gestion.user_id }).all(),
      ]);
      lead = leads?.[0] || null;
      comercial = comerciales?.[0] || null;
      propietario = users?.[0]
        ? {
            id: users[0].id,
            nombres: users[0].nombres,
            apellidos: users[0].apellidos,
            correo: users[0].correo,
          }
        : null;
    }

    return {
      ...venta,
      precio_unitario: Number(venta.precio_unitario || 0),
      descuento: Number(venta.descuento || 0),
      monto_final: Number(venta.monto_final || 0),
      saldo_pendiente: Number(venta.saldo_pendiente || 0),
      gestion: gestion
        ? {
            ...gestion,
            lead,
            comercial,
            propietario,
          }
        : null,
      pagos: pagos
        .map((p: any) => ({
          ...p,
          monto_pagado: Number(p.monto_pagado || 0),
        }))
        .sort((a: any, b: any) => b.id - a.id),
    };
  }

  async create(tenantId: number, currentUserId: number, dto: CreateVentaDto) {
    const orm = this.prisma.client.orm.public as any;

    // 1. Validar que la gestión exista en el tenant
    const gestiones = await orm.Gestion.where({
      id: dto.gestion_id,
      tenant_id: tenantId,
    }).all();

    const gestion = gestiones?.[0];
    if (!gestion) {
      throw new NotFoundException('Gestión no encontrada en tu organización.');
    }

    // 2. Obtener precio base desde el catálogo Comercial
    const comerciales = await orm.Comercial.where({
      id: gestion.comercial_id,
    }).all();
    const comercial = comerciales?.[0];

    const cantidad = dto.cantidad_personas_final ?? 1;
    const precioUnitario = this.round2(
      dto.precio_unitario !== undefined
        ? dto.precio_unitario
        : Number(comercial?.precio || 0),
    );
    const descuento = this.round2(dto.descuento ?? 0);

    const montoCalculado = Math.max(
      0,
      this.round2(precioUnitario * cantidad - descuento),
    );
    const montoFinal =
      dto.monto_final !== undefined
        ? this.round2(dto.monto_final)
        : montoCalculado;

    const estadoInicial = montoFinal === 0 ? 'PAGADO' : 'PENDIENTE';

    // 3. Crear la Venta
    const venta = await orm.Venta.create({
      tenant_id: tenantId,
      gestion_id: gestion.id,
      precio_unitario: precioUnitario,
      descuento,
      monto_final: montoFinal,
      saldo_pendiente: montoFinal,
      cantidad_personas_final: cantidad,
      estado_venta: estadoInicial,
      fecha_inicio: dto.fecha_inicio ? new Date(dto.fecha_inicio) : null,
      fecha_fin: dto.fecha_fin ? new Date(dto.fecha_fin) : null,
    });

    // 4. Sincronizar Gestión a GANADO y actualizar etapa si existe una de tipo GANADO
    if (gestion.estado !== 'GANADO') {
      const stages = await orm.Stage.where({ tenant_id: tenantId }).all();
      const stageGanado = stages.find((s: any) => s.tipo === 'GANADO');

      await orm.Gestion.where({ id: gestion.id }).update({
        estado: 'GANADO',
        ...(stageGanado ? { stage_id: stageGanado.id } : {}),
      });

      const indList = await orm.IndicadoresGestion.where({
        lead_id: gestion.lead_id,
      }).all();
      if (indList?.[0]) {
        await orm.IndicadoresGestion.where({ id: indList[0].id }).update({
          fecha_transicion_fase: new Date(),
          modificado_por: currentUserId,
        });
      }
    }

    return this.findOne(tenantId, venta.id);
  }

  async update(tenantId: number, id: number, dto: UpdateVentaDto) {
    const orm = this.prisma.client.orm.public as any;

    const ventas = await orm.Venta.where({
      id,
      tenant_id: tenantId,
    }).all();

    const actual = ventas?.[0];
    if (!actual) {
      throw new NotFoundException('Venta no encontrada en tu organización.');
    }

    const precioUnitario =
      dto.precio_unitario !== undefined
        ? this.round2(dto.precio_unitario)
        : Number(actual.precio_unitario || 0);
    const cantidad =
      dto.cantidad_personas_final !== undefined
        ? dto.cantidad_personas_final
        : actual.cantidad_personas_final;
    const descuento =
      dto.descuento !== undefined
        ? this.round2(dto.descuento)
        : Number(actual.descuento || 0);

    const huboCambioPrecio =
      dto.precio_unitario !== undefined ||
      dto.cantidad_personas_final !== undefined ||
      dto.descuento !== undefined;

    const nuevoMontoFinal =
      dto.monto_final !== undefined
        ? this.round2(dto.monto_final)
        : huboCambioPrecio
          ? Math.max(0, this.round2(precioUnitario * cantidad - descuento))
          : Number(actual.monto_final || 0);

    const updates: Record<string, any> = {
      precio_unitario: precioUnitario,
      cantidad_personas_final: cantidad,
      descuento,
      monto_final: nuevoMontoFinal,
    };

    if (dto.fecha_inicio !== undefined) {
      updates.fecha_inicio = dto.fecha_inicio ? new Date(dto.fecha_inicio) : null;
    }
    if (dto.fecha_fin !== undefined) {
      updates.fecha_fin = dto.fecha_fin ? new Date(dto.fecha_fin) : null;
    }

    await orm.Venta.where({ id }).update(updates);

    const estadoObjetivo = dto.estado_venta ?? actual.estado_venta;
    await this.recalcularSaldoYEstado(id, nuevoMontoFinal, estadoObjetivo);

    return this.findOne(tenantId, id);
  }

  // --- Gestión de Pagos / Cobranzas ---

  async listPagos(tenantId: number, ventaId: number) {
    const venta = await this.findOne(tenantId, ventaId);
    return venta.pagos;
  }

  async addPago(tenantId: number, ventaId: number, dto: CreatePagoDto) {
    const orm = this.prisma.client.orm.public as any;

    const ventas = await orm.Venta.where({
      id: ventaId,
      tenant_id: tenantId,
    }).all();

    const venta = ventas?.[0];
    if (!venta) {
      throw new NotFoundException('Venta no encontrada en tu organización.');
    }

    if (venta.estado_venta === 'ANULADO') {
      throw new BadRequestException(
        'No se pueden registrar pagos en una venta anulada.',
      );
    }

    const saldoActual = Number(venta.saldo_pendiente || 0);
    const montoPagado = this.round2(dto.monto_pagado);

    if (montoPagado - saldoActual > 0.01) {
      throw new BadRequestException(
        `El pago (${montoPagado}) excede el saldo pendiente (${saldoActual}).`,
      );
    }

    await orm.Pago.create({
      venta_id: ventaId,
      monto_pagado: montoPagado,
      concepto: dto.concepto.trim(),
      metodo_pago: dto.metodo_pago.trim().toUpperCase(),
      fecha_pago: dto.fecha_pago ? new Date(dto.fecha_pago) : new Date(),
      comprobante_url: dto.comprobante_url?.trim() || null,
    });

    await this.recalcularSaldoYEstado(
      ventaId,
      Number(venta.monto_final || 0),
      venta.estado_venta,
    );

    return this.findOne(tenantId, ventaId);
  }

  async removePago(tenantId: number, ventaId: number, pagoId: number) {
    const orm = this.prisma.client.orm.public as any;

    const ventas = await orm.Venta.where({
      id: ventaId,
      tenant_id: tenantId,
    }).all();

    const venta = ventas?.[0];
    if (!venta) {
      throw new NotFoundException('Venta no encontrada en tu organización.');
    }

    const pagos = await orm.Pago.where({
      id: pagoId,
      venta_id: ventaId,
    }).all();

    if (!pagos?.length) {
      throw new NotFoundException('Pago no encontrado en esta venta.');
    }

    await orm.Pago.where({ id: pagoId }).delete();

    const estadoBase =
      venta.estado_venta === 'ANULADO' ? 'ANULADO' : 'PENDIENTE';

    await this.recalcularSaldoYEstado(
      ventaId,
      Number(venta.monto_final || 0),
      estadoBase,
    );

    return this.findOne(tenantId, ventaId);
  }
}