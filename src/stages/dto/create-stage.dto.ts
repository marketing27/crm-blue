import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

export class CreateStageDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre de la fase es obligatorio' })
  nombre_fase: string;

  @IsInt({ message: 'El orden debe ser un número entero' })
  @Min(1, { message: 'El orden debe ser mayor o igual a 1' })
  orden: number;
}