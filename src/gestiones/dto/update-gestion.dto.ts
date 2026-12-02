import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { NIVELES_INTERES } from './create-gestion.dto.js';

export const ESTADOS_GESTION = ['ABIERTO', 'GANADO', 'PERDIDO'] as const;

export class UpdateGestionDto {
  @IsOptional()
  @IsInt()
  stage_id?: number;

  @IsOptional()
  @IsIn(ESTADOS_GESTION, {
    message: 'El estado debe ser ABIERTO, GANADO o PERDIDO',
  })
  estado?: string;

  @IsOptional()
  @IsIn(NIVELES_INTERES, {
    message: 'El nivel de interés debe ser ALTA, MEDIA o BAJA',
  })
  nivel_interes?: string;

  @IsOptional()
  @IsInt()
  comercial_id?: number;

  @IsOptional()
  @IsInt()
  user_id?: number;

  @IsOptional()
  @IsString()
  motivo_reasignacion?: string;
}