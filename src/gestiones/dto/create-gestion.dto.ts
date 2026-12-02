import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';

export const NIVELES_INTERES = ['ALTA', 'MEDIA', 'BAJA'] as const;

export class CreateGestionDto {
  @IsInt({ message: 'El lead_id debe ser un número entero' })
  lead_id: number;

  @IsInt({ message: 'El comercial_id debe ser un número entero' })
  comercial_id: number;

  @IsOptional()
  @IsInt({ message: 'El user_id del asesor debe ser un número entero' })
  user_id?: number;

  @IsOptional()
  @IsInt({ message: 'El stage_id debe ser un número entero' })
  stage_id?: number;

  @IsOptional()
  @IsIn(NIVELES_INTERES, {
    message: 'El nivel de interés debe ser ALTA, MEDIA o BAJA',
  })
  nivel_interes?: string;
}