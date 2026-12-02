import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export const TIPOS_INTERACCION = [
  'LLAMADA',
  'LLAMADA_EFECTIVA',
  'WHATSAPP',
  'CORREO',
  'REUNION',
  'NOTA',
] as const;

export class CreateInteraccionDto {
  @IsInt({ message: 'El lead_id debe ser un número entero' })
  lead_id: number;

  @IsOptional()
  @IsInt({ message: 'El gestion_id debe ser un número entero' })
  gestion_id?: number;

  @IsIn(TIPOS_INTERACCION, {
    message:
      'El tipo debe ser LLAMADA, LLAMADA_EFECTIVA, WHATSAPP, CORREO, REUNION o NOTA',
  })
  tipo_interaccion: string;

  @IsOptional()
  @IsString()
  comentarios_texto?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  duracion?: number; // En segundos o minutos según convención del frontend

  @IsOptional()
  @IsDateString()
  fecha_promesa_pago?: string; // Permite registrar compromiso de pago desde la llamada/chat
}