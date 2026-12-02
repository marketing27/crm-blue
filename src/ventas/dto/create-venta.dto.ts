import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
} from 'class-validator';

export const ESTADOS_VENTA = [
  'PENDIENTE',
  'PARCIAL',
  'PAGADO',
  'ANULADO',
] as const;

export class CreateVentaDto {
  @IsInt({ message: 'El gestion_id debe ser un número entero' })
  gestion_id: number;

  @IsOptional()
  @IsInt({ message: 'La cantidad de personas debe ser un número entero' })
  @Min(1, { message: 'La cantidad mínima es 1 persona' })
  cantidad_personas_final?: number;

  @IsOptional()
  @IsNumber({}, { message: 'El precio unitario debe ser numérico' })
  @Min(0)
  precio_unitario?: number; // Si no se envía, toma Comercial.precio

  @IsOptional()
  @IsNumber({}, { message: 'El descuento debe ser numérico' })
  @Min(0)
  descuento?: number;

  @IsOptional()
  @IsNumber({}, { message: 'El monto final debe ser numérico' })
  @Min(0)
  monto_final?: number; // Si no se envía, se calcula: (precio_unitario * cantidad) - descuento

  @IsOptional()
  @IsDateString({}, { message: 'fecha_inicio debe tener formato ISO válido' })
  fecha_inicio?: string;

  @IsOptional()
  @IsDateString({}, { message: 'fecha_fin debe tener formato ISO válido' })
  fecha_fin?: string;
}