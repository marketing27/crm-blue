import { IsObject, IsOptional, IsString } from 'class-validator';

export class UpdateRoleDto {
  @IsOptional()
  @IsString({ message: 'El nombre del rol debe ser texto' })
  nombre_rol?: string;

  @IsOptional()
  @IsObject({ message: 'Los permisos deben enviarse como un objeto JSON' })
  permisos?: Record<string, any>;
}