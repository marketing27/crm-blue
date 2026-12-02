import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

export class UpsertContactoDto {
  @IsOptional() @IsString() celular_1?: string;
  @IsOptional() @IsString() celular_2?: string;
  @IsOptional() @IsString() correo_1?: string;
  @IsOptional() @IsString() correo_2?: string;
  @IsOptional() @IsString() zona?: string;
  @IsOptional() @IsString() distrito?: string;
  @IsOptional() @IsString() provincia?: string;
  @IsOptional() @IsString() departamento?: string;
  @IsOptional() @IsString() pais?: string;
  @IsOptional() @IsString() direccion?: string;
  @IsOptional() @IsString() horario_preferido_contacto?: string;
}

export class UpsertAcademicaDto {
  @IsOptional() @IsString() nivel_estudios?: string;
  @IsOptional() @IsString() institucion_educativa?: string;
  @IsOptional() @IsString() grado_estudio_actual?: string;
  @IsOptional() @IsString() ano_egreso?: string;
  @IsOptional() @IsString() carrera_especialidad?: string;
}

export class UpsertLaboralDto {
  @IsOptional() @IsString() lugar_trabajo?: string;
  @IsOptional() @IsString() cargo?: string;
  @IsOptional() @IsString() profesion?: string;
  @IsOptional() @IsString() sector_economico?: string;
}

export class UpdateLeadDto {
  @IsOptional() @IsString() primer_nombre?: string;
  @IsOptional() @IsString() segundo_nombre?: string;
  @IsOptional() @IsString() apellido_paterno?: string;
  @IsOptional() @IsString() apellido_materno?: string;
  @IsOptional() @IsBoolean() cliente_potencial?: boolean;
  @IsOptional() @IsString() tipo_documento?: string;
  @IsOptional() @IsString() numero_documento?: string;
  @IsOptional() @IsString() genero?: string;
  @IsOptional() @IsDateString() fecha_nacimiento?: string;
  @IsOptional() @IsInt() edad?: number;
  @IsOptional() @IsString() estado_civil?: string;
  @IsOptional() @IsObject() datos_adicionales?: Record<string, any>;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpsertContactoDto)
  contacto?: UpsertContactoDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpsertAcademicaDto)
  academica?: UpsertAcademicaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => UpsertLaboralDto)
  laboral?: UpsertLaboralDto;
}