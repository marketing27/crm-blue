import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Usuario no autenticado.');
    }

    const baseTenantId = Number(user.tenantId ?? user.tenant_id);
    const headerTenant = request.headers['x-tenant-id'];

    if (headerTenant !== undefined && headerTenant !== '') {
      const requestedTenantId = Number(headerTenant);
      if (!Number.isInteger(requestedTenantId) || requestedTenantId <= 0) {
        throw new BadRequestException(
          'El header x-tenant-id debe ser un número entero válido.',
        );
      }

      const role = user.rol?.toLowerCase();
      const canSwitchTenant = role === 'superadmin' || role === 'admin_agency';

      if (!canSwitchTenant && requestedTenantId !== baseTenantId) {
        throw new ForbiddenException(
          'No tienes permisos para operar sobre otra empresa.',
        );
      }

      return requestedTenantId;
    }

    return baseTenantId;
  },
);