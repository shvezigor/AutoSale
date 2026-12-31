import {
  conversationQuerySchema, messageWindowSchema,
  conversationStatusChangeInputSchema,
  type ConversationStatusChangeResponse,
  conversationStatusCountsSchema,
  type ConversationStatusCounts,
  conversationOrderStartResponseSchema,
  conversationOrderStateSchema,
  outboundMessageInputSchema, photoProductQuerySchema, photoReplySchema,
  type ConversationDetailResponse,
  type ConversationListResponse,
  type ConversationMessage,
  type ConversationOrderStartResponse,
  type ConversationOrderState,
} from '@autosale/contracts/conversations';
import type { AuthPrincipal } from '@autosale/contracts/auth';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ZodError } from 'zod';

import { CurrentPrincipal, RequireMembership } from '../auth/auth.decorators.js';
import { ConversationsService } from './conversations.service.js';

type OpenApiSchema = {
  type: 'array' | 'boolean' | 'integer' | 'object' | 'string';
  format?: string;
  nullable?: boolean;
  enum?: string[];
  required?: string[];
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
};

@ApiTags('conversations')
@Controller('api/conversations')
@RequireMembership('MANAGER')
export class ConversationsController {
  constructor(
    @Inject(ConversationsService) private readonly conversations: ConversationsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List manager conversations' })
  @ApiQuery({ name: 'status', required: false, enum: ['ACTIVE', 'INACTIVE', 'CLOSED'] })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiOkResponse({ schema: conversationListOpenApiSchema() })
  async list(@CurrentPrincipal() principal: AuthPrincipal, @Query() rawQuery: Record<string, unknown>): Promise<ConversationListResponse> {
    try {
      return await this.conversations.list(principal.tenantId!, conversationQuerySchema.parse(rawQuery));
    } catch (error) {
      if (error instanceof ZodError) {
        throw new BadRequestException('Invalid conversation query');
      }
      throw error;
    }
  }

  @Get('status-counts')
  @ApiOperation({ summary: 'Count manager conversations by workflow status' })
  @ApiOkResponse({ schema: {
    type: 'object', required: ['ACTIVE', 'INACTIVE', 'CLOSED'], properties: {
      ACTIVE: { type: 'integer', minimum: 0 },
      INACTIVE: { type: 'integer', minimum: 0 },
      CLOSED: { type: 'integer', minimum: 0 },
    },
  } })
  async statusCounts(@CurrentPrincipal() principal: AuthPrincipal): Promise<ConversationStatusCounts> {
    return conversationStatusCountsSchema.parse(await this.conversations.statusCounts(principal.tenantId!));
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Move a manager conversation to a workflow status' })
  @ApiOkResponse({ schema: {
    type: 'object', required: ['status', 'statusVersion', 'statusChangedAt'], properties: {
      status: { type: 'string', enum: ['ACTIVE', 'INACTIVE', 'CLOSED'] },
      statusVersion: { type: 'integer', minimum: 0 },
      statusChangedAt: { type: 'string', format: 'date-time', nullable: true },
    },
  } })
  changeStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() raw: unknown,
  ): Promise<ConversationStatusChangeResponse> {
    const parsed = conversationStatusChangeInputSchema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException('CONVERSATION_STATUS_INVALID');
    return this.conversations.changeStatus(principal.tenantId!, principal.userId, id, parsed.data);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a manager conversation with messages' })
  @ApiQuery({ name: 'history', required: false, type: String, description: 'latest or an exclusive message ID for older messages' })
  @ApiOkResponse({ schema: conversationDetailOpenApiSchema() })
  detail(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('history') rawHistory?: unknown,
  ): Promise<ConversationDetailResponse> {
    if (rawHistory === undefined) return this.conversations.detail(principal.tenantId!, id);
    const history = messageWindowSchema.safeParse(rawHistory);
    if (!history.success) throw new BadRequestException('INVALID_MESSAGE_WINDOW');
    return this.conversations.detail(principal.tenantId!, id, history.data);
  }

  @Get(':id/order')
  @ApiOperation({ summary: 'Get the latest order for a conversation' })
  @ApiOkResponse({ schema: zodObjectOpenApiSchema(conversationOrderStateSchema) })
  orderState(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<ConversationOrderState> {
    return this.conversations.orderState(principal.tenantId!, id);
  }

  @Post(':id/order')
  @ApiOperation({ summary: 'Start AI order recognition for a conversation' })
  @ApiCreatedResponse({ schema: zodObjectOpenApiSchema(conversationOrderStartResponseSchema) })
  createOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<ConversationOrderStartResponse> {
    return this.conversations.createOrder(principal.tenantId!, id);
  }

  @Get(':id/photo-products')
  @ApiOperation({ summary: 'Find available catalogue photos or current draft suggestions' })
  photoProducts(@CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Query() raw: unknown) {
    const query = photoProductQuerySchema.safeParse(raw);
    if (!query.success) throw new BadRequestException();
    return this.conversations.photoProducts(principal.tenantId!, id, query.data);
  }

  @Post(':id/photos')
  @ApiOperation({ summary: 'Queue selected catalogue photos as individual Instagram replies' })
  @ApiCreatedResponse({ schema: { type: 'array', items: conversationMessageOpenApiSchema() } })
  sendPhotos(@CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() raw: unknown) {
    const input = photoReplySchema.safeParse(raw);
    if (!input.success) throw new BadRequestException();
    return this.conversations.sendPhotos(principal.tenantId!, principal.userId, id, input.data);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Send an Instagram conversation reply' })
  @ApiCreatedResponse({ schema: conversationMessageOpenApiSchema() })
  send(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() raw: unknown,
  ): Promise<ConversationMessage> {
    try {
      return this.conversations.send(
        principal.tenantId!,
        principal.userId,
        id,
        outboundMessageInputSchema.parse(raw),
      );
    } catch (error) {
      if (error instanceof ZodError) throw new BadRequestException('Invalid Instagram reply');
      throw error;
    }
  }

  @Post(':id/messages/:messageId/retry')
  @ApiOperation({ summary: 'Retry a safely retryable Instagram reply' })
  @ApiCreatedResponse({ schema: conversationMessageOpenApiSchema() })
  retry(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('messageId', new ParseUUIDPipe({ version: '4' })) messageId: string,
  ): Promise<ConversationMessage> {
    return this.conversations.retry(principal.tenantId!, principal.userId, id, messageId);
  }
}

function conversationListOpenApiSchema(): OpenApiSchema {
  return {
  type: 'object',
  required: ['items', 'nextCursor'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'workflowStatus', 'statusVersion', 'channel', 'participantName', 'participantUsername', 'participantAvatarUrl', 'lastMessagePreview', 'lastMessageAt'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          workflowStatus: { type: 'string', enum: ['ACTIVE', 'INACTIVE', 'CLOSED'] },
          statusVersion: { type: 'integer' },
          channel: { type: 'string', enum: ['INSTAGRAM', 'FACEBOOK', 'TIKTOK'] },
          participantName: { type: 'string', nullable: true },
          participantUsername: { type: 'string', nullable: true },
          participantAvatarUrl: { type: 'string', nullable: true },
          lastMessagePreview: { type: 'string', nullable: true },
          lastMessageAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    nextCursor: { type: 'string', nullable: true },
  },
  };
}

function conversationDetailOpenApiSchema(): OpenApiSchema {
  return {
  type: 'object',
  required: ['id', 'workflowStatus', 'statusVersion', 'channel', 'participantName', 'participantUsername', 'participantAvatarUrl', 'replyCapability', 'messages'],
  properties: {
    id: { type: 'string', format: 'uuid' },
    workflowStatus: { type: 'string', enum: ['ACTIVE', 'INACTIVE', 'CLOSED'] },
    statusVersion: { type: 'integer' },
    channel: { type: 'string', enum: ['INSTAGRAM', 'FACEBOOK', 'TIKTOK'] },
    participantName: { type: 'string', nullable: true },
    participantUsername: { type: 'string', nullable: true },
    participantAvatarUrl: { type: 'string', nullable: true },
    replyCapability: {
      type: 'object',
      required: ['enabled', 'aiDraftSendAllowed', 'reason'],
      properties: {
        enabled: { type: 'boolean' },
        aiDraftSendAllowed: { type: 'boolean' },
        reason: { type: 'string', nullable: true, enum: ['NOT_CONNECTED', 'RECONNECT_REQUIRED', 'REPLY_WINDOW_EXPIRED', 'CHANNEL_READ_ONLY', 'TIKTOK_CAPABILITY_UNAVAILABLE', 'TIKTOK_REPLY_NOT_PERMITTED'] },
      },
    },
    olderCursor: { type: 'string', format: 'uuid', nullable: true },
    latestInboundId: { type: 'string', format: 'uuid', nullable: true },
    messages: {
      type: 'array',
      items: conversationMessageOpenApiSchema(),
    },
  },
  };
}

function conversationMessageOpenApiSchema(): OpenApiSchema {
  return {
    type: 'object',
    required: ['id', 'direction', 'senderId', 'text', 'sourceTimestamp', 'attachments', 'delivery'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      direction: { type: 'string', enum: ['INBOUND', 'OUTBOUND'] },
      senderId: { type: 'string' },
      text: { type: 'string', nullable: true },
      sourceTimestamp: { type: 'string', format: 'date-time' },
      attachments: { type: 'array', items: { type: 'object' } },
      delivery: {
        type: 'object',
        nullable: true,
        required: ['status', 'attempts', 'errorCode', 'retryAllowed'],
        properties: {
          status: { type: 'string', enum: ['PENDING', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN'] },
          attempts: { type: 'integer' },
          errorCode: { type: 'string', nullable: true },
          retryAllowed: { type: 'boolean' },
        },
      },
    },
  };
}

function zodObjectOpenApiSchema(schema: typeof conversationOrderStateSchema | typeof conversationOrderStartResponseSchema): OpenApiSchema {
  if (schema === conversationOrderStateSchema) {
    return {
      type: 'object', required: ['order'], properties: {
        order: {
          type: 'object', nullable: true, required: ['id', 'status'], properties: {
            id: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['AI_PROCESSING', 'AI_FAILED', 'NEEDS_REVIEW', 'AUTO_APPROVED', 'APPROVED', 'CANCELLED'] },
          },
        },
      },
    };
  }
  return {
    type: 'object', required: ['orderId', 'queued'], properties: {
      orderId: { type: 'string', format: 'uuid', nullable: true },
      queued: { type: 'boolean' },
    },
  };
}
