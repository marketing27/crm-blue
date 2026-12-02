import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiKeysService } from '../api-keys.service.js';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeysService: ApiKeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const rawKey = request.headers['x-api-key'] as string | undefined;

    if (!rawKey) {
      throw new UnauthorizedException('Falta el header x-api-key.');
    }

    const forwardedFor = request.headers['x-forwarded-for'] as string | undefined;
    const clientIp = forwardedFor?.split(',')[0]?.trim() || request.ip;

    const validKey = await this.apiKeysService.validateApiKey(rawKey, clientIp);
    if (!validKey) {
      throw new UnauthorizedException('API Key inválida, inactiva o IP no autorizada.');
    }

    // Inyectamos el tenant_id resuelto directamente en la request
    request.tenantId = validKey.tenant_id;
    return true;
  }
}