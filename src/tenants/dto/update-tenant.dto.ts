import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class UpdateTenantDto {
  @IsOptional()
  @IsString()
  nombre?: string;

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