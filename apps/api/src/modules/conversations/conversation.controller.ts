import { Body, Controller, Get, Param, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EventScopeGuard } from '../auth/event-scope.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ConversationEventParamDto, ConversationThreadParamDto, CreateTopicDto, PostMessageDto } from './conversation.dto';
import { ConversationService } from './conversation.service';

type AuthedRequest = { user?: AuthenticatedUser };

function who(req: AuthedRequest): AuthenticatedUser {
  if (!req.user) throw new UnauthorizedException();
  return req.user;
}

/**
 * Conversación por evento. No lleva `@Roles`: entra cualquier cuenta con sesión y el servicio decide, por nivel,
 * qué carriles e hilos le tocan. `EventScopeGuard` corta antes a quien está limitado a otros eventos.
 */
@ApiTags('Conversations')
@ApiBearerAuth()
@Controller('events/:eventId/conversation')
@UseGuards(JwtAuthGuard, EventScopeGuard)
export class ConversationController {
  constructor(private readonly conversations: ConversationService) {}

  @Get()
  @ApiOperation({ summary: 'Carriles e hilos que le tocan a quien pregunta, con pendientes' })
  overview(@Param() params: ConversationEventParamDto, @Req() req: AuthedRequest) {
    return this.conversations.overview(params.eventId, who(req));
  }

  @Post('threads')
  @ApiOperation({ summary: 'Abre un tema en el carril interno o en la mesa del evento' })
  createTopic(@Param() params: ConversationEventParamDto, @Body() body: CreateTopicDto, @Req() req: AuthedRequest) {
    return this.conversations.createTopic(params.eventId, who(req), body);
  }

  @Get('threads/:threadId/messages')
  @ApiOperation({ summary: 'Mensajes de un hilo; lo marca como leído' })
  messages(@Param() params: ConversationThreadParamDto, @Req() req: AuthedRequest) {
    return this.conversations.messages(params.eventId, params.threadId, who(req));
  }

  @Post('threads/:threadId/messages')
  @ApiOperation({ summary: 'Publica un mensaje (o una nota interna, solo ExperienceBT)' })
  post(@Param() params: ConversationThreadParamDto, @Body() body: PostMessageDto, @Req() req: AuthedRequest) {
    return this.conversations.post(params.eventId, params.threadId, who(req), body);
  }
}
