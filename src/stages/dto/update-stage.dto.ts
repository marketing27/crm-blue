import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateStageDto {
  @IsOptional()
  @IsString()
  nombre_fase?: string;

  @IsOptional()
  @IsInt({ message: 'El orden debe ser un número entero' })
  @Min(1, { message: 'El orden debe ser mayor o igual a 1' })
  orden?: number;
}