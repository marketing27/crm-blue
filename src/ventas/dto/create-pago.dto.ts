import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreatePagoDto {
  @IsNumber({}, { message: 'El monto pagado debe ser numérico' })
  @Min(0.01, { message: 'El monto pagado debe ser mayor a 0' })
  monto_pagado: number;

  @IsString()
  @IsNotEmpty({ message: 'El concepto del pago es obligatorio' })
  concepto: string; // Ej: "Adelanto 50%", "Pago total", "Cuota 2"

  @IsString()
  @IsNotEmpty({ message: 'El método de pago es obligatorio' })
  metodo_pago: string; // Ej: "YAPE", "PLIN", "TRANSFERENCIA", "TARJETA", "EFECTIVO"

  @IsOptional()
  @IsDateString()
  fecha_pago?: string;

  @IsOptional()
  @IsString()
  comprobante_url?: string;
}