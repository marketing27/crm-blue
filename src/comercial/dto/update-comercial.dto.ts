import { IsOptional, IsString } from 'class-validator';

export class UpdateComercialDto {
  @IsOptional()
  @IsString({ message: 'La unidad de negocio debe ser texto' })
  unidad_negocio?: string;

  @IsOptional()
  @IsString({ message: 'El producto debe ser texto' })
  producto?: string;
}