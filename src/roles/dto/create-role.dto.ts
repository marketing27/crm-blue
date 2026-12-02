import {
  IsBoolean,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateRoleDto {
  @IsString({ message: 'El nombre del rol debe ser texto' })
  @IsNotEmpty({ message: 'El nombre del rol es obligatorio' })
  nombre_rol: string;

  @IsOptional()
  @IsObject({ message: 'Los permisos deben enviarse como un objeto JSON' })
  permisos?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  is_global?: boolean; // Solo aplicable si el creador es superadmin
}