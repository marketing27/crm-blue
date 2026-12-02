import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateTenantDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la empresa es obligatorio' })
  nombre: string;

  @IsOptional()
  @IsString()
  dominio?: string;

  @IsOptional()
  @IsObject()
  configuracion?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(1)
  limite_leads_mensual?: number;

  @IsOptional()
  @IsBoolean()
  permitir_excedentes?: boolean;
}