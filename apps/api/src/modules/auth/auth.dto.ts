import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  /** Verificación en dos pasos: 6 números de la app, o un código de respaldo. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  code?: string;
}

export class TwoFactorPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class TwoFactorCodeDto {
  @IsString()
  @MinLength(6, { message: 'Escribe el código completo.' })
  @MaxLength(20)
  code!: string;
}

export class TwoFactorDisableDto extends TwoFactorCodeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class RegisterDto extends LoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto extends ForgotPasswordDto {
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  token!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class OauthCallbackDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  redirect_uri?: string;

  @IsOptional()
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  state?: string;
}

export class OauthExchangeDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  ticket!: string;

  @IsOptional()
  @IsString()
  @MinLength(43)
  @MaxLength(128)
  verifier?: string;
}

/** Lo que entrega «Iniciar sesión con Apple» en el iPhone. El nombre solo llega la primera vez. */
export class AppleLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8192)
  identityToken!: string;

  @IsString()
  @MinLength(32)
  @MaxLength(128)
  nonce!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;
}

/**
 * Body opcional de `POST /auth/refresh`.
 *
 * El navegador no manda nada: su refresh viaja en la cookie `HttpOnly` y el
 * CSRF lo cubre. El cliente nativo no tiene cookies, asi que manda el token
 * aqui. Que el token venga explicito en el body es, por si solo, la prueba de
 * que quien llama lo conoce — que es justo lo que el CSRF verifica en el otro
 * camino. Por eso esa ruta no exige `X-CSRF-Token`.
 */
export class RefreshDto {
  @IsOptional()
  @IsString()
  @MinLength(32)
  @MaxLength(512)
  refreshToken?: string;
}

/**
 * Baja de la cuenta desde la app (App Store 5.1.1(v)). Si la cuenta tiene
 * contraseña se pide de nuevo: un access token robado no basta para borrarla.
 */
export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  current!: string;

  @IsString()
  @MinLength(8, { message: 'La contraseña nueva debe tener al menos 8 caracteres.' })
  @MaxLength(128, { message: 'La contraseña nueva es demasiado larga.' })
  password!: string;
}

export class DeleteAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;
}
