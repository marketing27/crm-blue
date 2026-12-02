import { ArrayNotEmpty, IsArray, IsInt, IsOptional, IsString } from 'class-validator';

export class ReassignGestionesDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Debes enviar al menos una gestión para reasignar' })
  @IsInt({ each: true })
  gestion_ids: number[];

  @IsInt({ message: 'El nuevo_user_id debe ser un número entero' })
  nuevo_user_id: number;

  @IsOptional()
  @IsString()
  motivo?: string;
}