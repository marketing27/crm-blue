import { IsOptional, IsString } from 'class-validator';

export class CreateComercialDto {
  @IsOptional()
  @IsString({ message: 'La unidad de negocio debe ser texto' })
  unidad_negocio?: string;

  @IsOptional()
  @IsString({ message: 'El producto debe ser texto' })
  producto?: string;
}