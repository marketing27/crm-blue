import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Min,
} from 'class-validator';
import { ESTADOS_VENTA } from './create-venta.dto.js';

export class UpdateVentaDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  cantidad_personas_final?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  precio_unitario?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  descuento?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monto_final?: number;

  @IsOptional()
  @IsIn(ESTADOS_VENTA, {
    message: 'El estado_venta debe ser PENDIENTE, PARCIAL, PAGADO o ANULADO',
  })
  estado_venta?: string;

  @IsOptional()
  @IsDateString()
  fecha_inicio?: string | null;

  @IsOptional()
  @IsDateString()
  fecha_fin?: string | null;
}