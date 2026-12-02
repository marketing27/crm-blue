import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { CreateCompanionDto } from './companion.dto.js';

export class CreateLeadDto {
  // Datos personales del Lead
  @IsString()
  @IsNotEmpty({ message: 'El primer nombre es obligatorio' })
  primer_nombre: string;

  @IsOptional()
  @IsString()
  segundo_nombre?: string;

  @IsOptional()
  @IsString()
  apellido_paterno?: string;

  @IsOptional()
  @IsString()
  apellido_materno?: string;

  @IsOptional()
  @IsBoolean()
  cliente_potencial?: boolean;

  @IsOptional()
  @IsString()
  tipo_documento?: string;

  @IsOptional()
  @IsString()
  numero_documento?: string;

  @IsOptional()
  @IsString()
  genero?: string;

  @IsOptional()
  @IsDateString()
  fecha_nacimiento?: string;

  @IsOptional()
  @IsInt()
  edad?: number;

  @IsOptional()
  @IsString()
  estado_civil?: string;

  @IsOptional()
  @IsObject()
  datos_adicionales?: Record<string, any>;

  // Datos comerciales para enrutar Gestión automáticamente
  @IsOptional()
  @IsString()
  unidad_negocio?: string;

  @IsOptional()
  @IsString()
  producto?: string;

  @IsOptional()
  @IsString()
  nivel_interes?: string;

  // Contacto
  @IsOptional()
  @IsString()
  celular_1?: string;

  @IsOptional()
  @IsString()
  celular_2?: string;

  @IsOptional()
  @IsString()
  correo_1?: string;

  @IsOptional()
  @IsString()
  correo_2?: string;

  @IsOptional()
  @IsString()
  zona?: string;

  @IsOptional()
  @IsString()
  distrito?: string;

  @IsOptional()
  @IsString()
  provincia?: string;

  @IsOptional()
  @IsString()
  departamento?: string;

  @IsOptional()
  @IsString()
  pais?: string;

  @IsOptional()
  @IsString()
  direccion?: string;

  @IsOptional()
  @IsString()
  horario_preferido_contacto?: string;

  // Información Académica (opcional desde formulario)
  @IsOptional()
  @IsString()
  nivel_estudios?: string;

  @IsOptional()
  @IsString()
  institucion_educativa?: string;

  @IsOptional()
  @IsString()
  grado_estudio_actual?: string;

  @IsOptional()
  @IsString()
  ano_egreso?: string;

  @IsOptional()
  @IsString()
  carrera_especialidad?: string;

  // Información Laboral (opcional desde formulario)
  @IsOptional()
  @IsString()
  lugar_trabajo?: string;

  @IsOptional()
  @IsString()
  cargo?: string;

  @IsOptional()
  @IsString()
  profesion?: string;

  @IsOptional()
  @IsString()
  sector_economico?: string;

  // Marketing y UTMs
  @IsOptional()
  @IsString()
  campaign_origin?: string;

  @IsOptional()
  @IsString()
  fuente?: string;

  @IsOptional()
  @IsString()
  utm_campaign?: string;

  @IsOptional()
  @IsString()
  utm_medium?: string;

  @IsOptional()
  @IsString()
  utm_source?: string;

  @IsOptional()
  @IsString()
  utm_content?: string;

  @IsOptional()
  @IsString()
  utm_term?: string;

  @IsOptional()
  @IsString()
  utm_id?: string;

  @IsOptional()
  @IsString()
  url_referencia?: string;

  @IsOptional()
  @IsString()
  fuente_heredada?: string;

  @IsOptional()
  @IsString()
  utm_campaign_heredada?: string;

  @IsOptional()
  @IsString()
  utm_id_heredada?: string;

  @IsOptional()
  @IsString()
  utm_term_heredada?: string;

  @IsOptional()
  @IsString()
  utm_content_heredada?: string;

  @IsOptional()
  @IsString()
  utm_source_heredada?: string;

  @IsOptional()
  @IsString()
  utm_medium_heredada?: string;

  // Acompañantes
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCompanionDto)
  companions?: CreateCompanionDto[];
}