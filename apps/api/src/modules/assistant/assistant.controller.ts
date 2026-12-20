import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { requestPublicHost, type PublicHostHeaders } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';
import { AskAssistantDto } from './assistant.dto';
import { AssistantService } from './assistant.service';

@ApiTags('Asistente')
@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly assistant: AssistantService,
    private readonly tenants: TenantService,
  ) {}

  @Post('ask')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Pregúntale al evento: respuesta con la ficha del cliente y, con su llave, las compras del comprador' })
  @ApiResponse({ status: 429, description: '{ code: "ASSISTANT_LIMIT" }: tope del teléfono o del cliente' })
  @ApiResponse({ status: 503, description: '{ code: "ASSISTANT_OFF" }: asistente apagado o IA sin respuesta' })
  async ask(
    @Body() body: AskAssistantDto,
    @Headers() headers: PublicHostHeaders & { 'x-device-id'?: string },
  ) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    const device = typeof headers['x-device-id'] === 'string' ? headers['x-device-id'].slice(0, 80) : undefined;
    return this.assistant.ask(tenant.id, body, device);
  }
}
