import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** ~700 KB de imagen en base64 (el navegador la reduce a 1280 px antes de subirla). */
const MAX_IMAGE = 950_000;
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export class GenerateMapDto {
  @ApiPropertyOptional({ example: 'Palenque: ruedo central, 8 gradas de 15 filas × 40, 20 mesas VIP de 8' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  prompt?: string;

  @ApiPropertyOptional({ description: 'Plano o foto del recinto como data URL' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE)
  @Matches(IMAGE_DATA_URL)
  imageDataUrl?: string;

  @ApiPropertyOptional({ description: 'true reemplaza el mapa activo; false sólo previsualiza' })
  @IsOptional()
  @IsBoolean()
  save?: boolean;
}

export class AnalyzeBrandDto {
  @ApiPropertyOptional({ example: 'https://feria.puebla.gob.mx' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE)
  @Matches(IMAGE_DATA_URL)
  imageDataUrl?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @Matches(/^#[0-9a-fA-F]{6}$/, { each: true })
  imagePalette?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameHint?: string;
}

/** Arte adjunto al dar de alta un cliente o un evento. Entre todas caben en el cuerpo de 1 MB. */
export class InterpretarArteDto {
  @ApiPropertyOptional({ type: [String], description: 'De 1 a 4 imágenes como data URL (PNG, JPG o WebP), ya reducidas' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(MAX_IMAGE, { each: true })
  @Matches(IMAGE_DATA_URL, { each: true })
  images!: string[];

  @ApiPropertyOptional({ type: [String], description: 'Colores medidos en las imágenes (#rrggbb)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @Matches(/^#[0-9a-fA-F]{6}$/, { each: true })
  palette?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameHint?: string;

  @ApiPropertyOptional({ description: 'false: solo los datos del evento, sin colores ni logotipo' })
  @IsOptional()
  @IsBoolean()
  marca?: boolean;
}

export class ArteDeEventoDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @Matches(/^[A-Za-z0-9_-]{6,64}$/, { each: true })
  eventIds!: string[];

  @IsString()
  @MaxLength(MAX_IMAGE)
  @Matches(/^data:image\/(png|jpeg|jpg|webp);base64,/)
  dataUrl!: string;

  @IsIn(['cartel', 'foto'])
  tipo!: 'cartel' | 'foto';
}

const SURFACES = ['storefront', 'boxoffice', 'manager', 'admin', 'access'] as const;
const MODES = ['indefinite', 'event_end', 'date'] as const;

export class ProvisionDomainsDto {
  @ApiPropertyOptional({ enum: SURFACES, isArray: true })
  @IsOptional()
  @IsArray()
  @IsIn([...SURFACES], { each: true })
  surfaces?: Array<(typeof SURFACES)[number]>;

  @ApiPropertyOptional({ enum: MODES })
  @IsOptional()
  @IsIn([...MODES])
  mode?: (typeof MODES)[number];

  @ApiPropertyOptional({ description: 'Días después del último evento antes de dar de baja' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  graceDays?: number;

  @ApiPropertyOptional({ description: 'Fecha de baja (mode=date)' })
  @IsOptional()
  @IsISO8601()
  until?: string;
}

export class DomainLifecycleDto {
  @IsIn([...MODES])
  mode!: (typeof MODES)[number];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  graceDays?: number;

  @IsOptional()
  @IsISO8601()
  until?: string;
}

export class DomainNameDto {
  @IsString()
  @MaxLength(253)
  domain!: string;
}

export class RegisterDomainDto extends DomainNameDto {
  @IsString()
  @MaxLength(20)
  confirmPrice!: string;
}

export class CustomDomainDto {
  /** Dominio propio para la venta (sin www); null o vacío vuelve al subdominio. */
  @IsOptional()
  @IsString()
  @MaxLength(253)
  domain?: string | null;
}

// ---------------------------------------------------------------- página de venta con IA

export class GeneratePageDto {
  @ApiPropertyOptional({ example: 'Familiar, colores del cartel, que destaque el Palenque' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructions?: string;

  @ApiPropertyOptional({ description: 'Links oficiales del evento (máximo 3); el servidor los lee' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(/^https?:\/\//i, { each: true })
  links?: string[];

  @ApiPropertyOptional({ description: 'Buscar datos públicos en internet (máximo 4 búsquedas, ~US$0.05 más)' })
  @IsOptional()
  @IsBoolean()
  research?: boolean;
}

export class EditPageDto {
  @IsString()
  @MaxLength(1000)
  instruction!: string;
}

export class RestorePageDto {
  @IsString()
  @Matches(/^v_[a-z0-9]{6,40}$/)
  versionId!: string;
}

export class PagePhotoDto {
  @IsString()
  @MaxLength(MAX_IMAGE)
  @Matches(/^data:image\/(png|jpeg|jpg|webp);base64,/)
  dataUrl!: string;
}

/** Punto que nunca se corta de una imagen, en % (21-12-2026). */
export class AjustarArteDto {
  @IsString()
  @MaxLength(300)
  url!: string;

  @IsInt()
  @Min(0)
  @Max(100)
  x!: number;

  @IsInt()
  @Min(0)
  @Max(100)
  y!: number;

  @IsIn(['foto', 'cartel'])
  tipo!: 'foto' | 'cartel';
}
