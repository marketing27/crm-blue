import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export const STAGE_TIPOS = ['INICIAL', 'PROCESO', 'GANADO', 'PERDIDO'] as const;

export class CreateStageDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la fase es obligatorio' })
  nombre_fase: string;

  @IsOptional()
  @IsIn(STAGE_TIPOS, {
    message: 'El tipo debe ser INICIAL, PROCESO, GANADO o PERDIDO',
  })
  tipo?: string;

  @IsInt({ message: 'El orden debe ser un número entero' })
  @Min(1, { message: 'El orden debe ser mayor o igual a 1' })
  orden: number;
}