import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { UserRole } from '@prisma/client';
import { ALL_PERMISSIONS } from '../auth/permissions.decorator';
import { TEAM_ROLES } from '../organization/team-roles';

/** Politica reutilizable: que se anade y que se retira sobre la base del rol. */
export class PermissionPolicyDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ALL_PERMISSIONS.length)
  @IsIn(ALL_PERMISSIONS, { each: true })
  grants?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ALL_PERMISSIONS.length)
  @IsIn(ALL_PERMISSIONS, { each: true })
  revokes?: string[];
}

export class EventAssignmentInputDto extends PermissionPolicyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  eventId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  station?: string;
}

/**
 * Alta de un miembro del equipo con su alcance completo en una sola llamada:
 * rol, si queda limitado a eventos concretos, su politica en la organizacion
 * y las asignaciones por evento. La app lo pinta como un formulario con
 * casillas; aqui llega ya resuelto.
 */
export class CreateTeamMemberDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @IsIn(TEAM_ROLES)
  role!: UserRole;

  /** Cuando es `true`, solo alcanza los eventos listados en `events`. */
  @IsOptional()
  @IsBoolean()
  eventScoped?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => PermissionPolicyDto)
  policy?: PermissionPolicyDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => EventAssignmentInputDto)
  events?: EventAssignmentInputDto[];

  /** Rol personalizado de la organizacion; sustituye la base del enum. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  accessRoleId?: string;

  /** Solo operadores de plataforma: organizacion destino. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;
}

export class UpdateTeamMemberScopeDto {
  @IsOptional()
  @IsBoolean()
  eventScoped?: boolean;

  /** `null` explicito quita el rol personalizado y vuelve al enum. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(64)
  accessRoleId?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => PermissionPolicyDto)
  policy?: PermissionPolicyDto;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;
}

export class UpsertAssignmentDto extends PermissionPolicyDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  station?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;
}

export class TeamListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;

  /** Limita el roster a quienes tienen algo que ver con este evento. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string;
}

/** Alta / edicion de un rol personalizado. */
export class RoleInputDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsArray()
  @ArrayMaxSize(ALL_PERMISSIONS.length)
  @IsIn(ALL_PERMISSIONS, { each: true })
  permissions!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;
}
