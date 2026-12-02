import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { STAGE_TIPOS } from './create-stage.dto.js';

export class UpdateStageDto {
  @IsOptional()
  @IsString()
  nombre_fase?: string;

  @IsOptional()
  @IsIn(STAGE_TIPOS, {
    message: 'El tipo debe ser INICIAL, PROCESO, GANADO o PERDIDO',
  })
  tipo?: string;

  @IsOptional()
  @IsInt({ message: 'El orden debe ser un número entero' })
  @Min(1, { message: 'El orden debe ser mayor o igual a 1' })
  orden?: number;
}