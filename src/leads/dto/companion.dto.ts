import { IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateCompanionDto {
  @IsString()
  @IsNotEmpty({ message: 'El parentesco o relación es obligatorio' })
  parentesco_relacion: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre del acompañante es obligatorio' })
  nombre: string;

  @IsString()
  @IsNotEmpty({ message: 'El apellido del acompañante es obligatorio' })
  apellido: string;

  @IsOptional()
  @IsString()
  tipo_documento?: string;

  @IsOptional()
  @IsString()
  numero_documento?: string;

  @IsOptional()
  @IsString()
  celular?: string;

  @IsOptional()
  @IsString()
  correo?: string;

  @IsOptional()
  @IsObject()
  datos_adicionales?: Record<string, any>;
}

export class UpdateCompanionDto {
  @IsOptional()
  @IsString()
  parentesco_relacion?: string;

  @IsOptional()
  @IsString()
  nombre?: string;

  @IsOptional()
  @IsString()
  apellido?: string;

  @IsOptional()
  @IsString()
  tipo_documento?: string;

  @IsOptional()
  @IsString()
  numero_documento?: string;

  @IsOptional()
  @IsString()
  celular?: string;

  @IsOptional()
  @IsString()
  correo?: string;

  @IsOptional()
  @IsObject()
  datos_adicionales?: Record<string, any>;
}