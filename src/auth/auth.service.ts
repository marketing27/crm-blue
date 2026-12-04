import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(correo: string, pass: string) {
    const orm = this.prisma.client.orm.public as any;

    const users = await orm.User.where({
      correo: correo.trim().toLowerCase(),
      status: true,
    }).all();

    const user = users?.[0];
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isMatch = await bcrypt.compare(pass, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // Consultamos el rol y el tenant del usuario
    const [roles, tenants] = await Promise.all([
      orm.Role.where({ id: user.role_id }).all(),
      orm.Tenant.where({ id: user.tenant_id }).all(),
    ]);

    const role = roles?.[0] || null;
    const tenant = tenants?.[0] || null;

    const payload = {
      sub: user.id,
      email: user.correo,
      tenantId: user.tenant_id,
      roleId: user.role_id,
      rol: role?.nombre_rol || null,
      permisos: role?.permisos || {},
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        nombres: user.nombres,
        apellidos: user.apellidos,
        correo: user.correo,
        tenantId: user.tenant_id,
        roleId: user.role_id,
        rol: role?.nombre_rol || null,
        permisos: role?.permisos || {},
        tenant: tenant ? { id: tenant.id, nombre: tenant.nombre } : null,
      },
    };
  }

  async getProfile(userId: number) {
    const orm = this.prisma.client.orm.public as any;

    const users = await orm.User.where({ id: userId }).all();
    const user = users?.[0];

    if (!user || !user.status) {
      throw new UnauthorizedException('Usuario inactivo o no encontrado.');
    }

    const [roles, tenants] = await Promise.all([
      orm.Role.where({ id: user.role_id }).all(),
      orm.Tenant.where({ id: user.tenant_id }).all(),
    ]);

    const { password, ...safeUser } = user;

    return {
      ...safeUser,
      rol: roles?.[0] || null,
      tenant: tenants?.[0] || null,
    };
  }

  async setupInitialSuperadmin(data: {
    nombre_empresa: string;
    nombres: string;
    apellidos: string;
    correo: string;
    password: string;
  }) {
    const orm = this.prisma.client.orm.public as any;

    // Bloqueo de seguridad: solo funciona si la tabla user está completamente vacía
    const existingUsers = await orm.User.where({}).all();
    if (existingUsers?.length > 0) {
      throw new ForbiddenException(
        'El sistema ya cuenta con usuarios registrados. Este endpoint está deshabilitado.',
      );
    }

    const tenant = await orm.Tenant.create({
      nombre: data.nombre_empresa.trim(),
      limite_leads_mensual: 50000,
      permitir_excedentes: true,
    });

    const superadminRole = await orm.Role.create({
      nombre_rol: 'superadmin',
      permisos: { all: true },
      tenant_id: null,
    });

    // Creamos también los roles estándar para ese primer tenant
    await orm.Role.create({
      nombre_rol: 'admin',
      permisos: { rotar_leads: true, ver_equipo: true, gestionar_catalogos: true },
      tenant_id: tenant.id,
    });

    await orm.Role.create({
      nombre_rol: 'asesor',
      permisos: { rotar_leads: false, ver_equipo: false },
      tenant_id: tenant.id,
    });

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await orm.User.create({
      nombres: data.nombres.trim(),
      apellidos: data.apellidos.trim(),
      correo: data.correo.trim().toLowerCase(),
      password: hashedPassword,
      role_id: superadminRole.id,
      status: true,
      recibe_leads: true,
      tenant_id: tenant.id,
    });

    return {
      mensaje: 'Superadmin inicial creado correctamente. Ya puedes iniciar sesión en /auth/login.',
      tenant_id: tenant.id,
      user_id: user.id,
      correo: user.correo,
    };
  }

}