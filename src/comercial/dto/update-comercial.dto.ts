import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateComercialDto {
  @IsOptional()
  @IsString({ message: 'La unidad de negocio debe ser texto' })
  unidad_negocio?: string;

  @IsOptional()
  @IsString({ message: 'El producto debe ser texto' })
  producto?: string;

  @IsOptional()
  @IsNumber({}, { message: 'El precio debe ser un valor numérico' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  precio?: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}