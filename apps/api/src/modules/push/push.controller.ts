import { Body, Controller, Delete, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { requestPublicHost, type PublicHostHeaders } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';
import { RegisterAppDeviceDto, RegisterDeviceDto } from './push.dto';
import { PushService } from './push.service';

@ApiTags('Avisos push')
@Controller('devices')
export class PushController {
  constructor(
    private readonly push: PushService,
    private readonly tenants: TenantService,
  ) {}

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 200, ttl: 60_000 } })
  @ApiOperation({ summary: 'Registra o actualiza el teléfono para avisos push (eventos guardados y compras con llave)' })
  async register(@Body() body: RegisterDeviceDto, @Headers() headers: PublicHostHeaders) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    return this.push.register(tenant.id, body);
  }

  @Post('app')
  @HttpCode(200)
  @Throttle({ default: { limit: 200, ttl: 60_000 } })
  @ApiOperation({ summary: 'Lo mismo desde la app ExperienceBT: eventos y compras de varios clientes' })
  registerApp(@Body() body: RegisterAppDeviceDto) {
    return this.push.registerApp(body);
  }

  @Delete(':token')
  @HttpCode(200)
  @Throttle({ default: { limit: 200, ttl: 60_000 } })
  @ApiOperation({ summary: 'Quita el teléfono de los avisos push' })
  unregister(@Param('token') token: string) {
    return this.push.unregister(String(token).slice(0, 512));
  }
}
