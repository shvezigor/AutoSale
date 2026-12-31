import { z } from 'zod';
import { replyDraftSummarySchema } from './reply-drafts.js';

export const socialChannelSchema = z.enum(['INSTAGRAM', 'FACEBOOK', 'TIKTOK']);
export type SocialChannel = z.infer<typeof socialChannelSchema>;

export const conversationWorkflowStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'CLOSED']);
export type ConversationWorkflowStatus = z.infer<typeof conversationWorkflowStatusSchema>;

export const conversationStatusChangeInputSchema = z.object({
  status: conversationWorkflowStatusSchema,
  expectedVersion: z.number().int().min(0),
});
export type ConversationStatusChangeInput = z.infer<typeof conversationStatusChangeInputSchema>;

export const conversationStatusChangeResponseSchema = z.object({
  status: conversationWorkflowStatusSchema,
  statusVersion: z.number().int().min(0),
  statusChangedAt: z.string().datetime().nullable(),
});
export type ConversationStatusChangeResponse = z.infer<typeof conversationStatusChangeResponseSchema>;

export const conversationStatusCountsSchema = z.object({
  ACTIVE: z.number().int().min(0),
  INACTIVE: z.number().int().min(0),
  CLOSED: z.number().int().min(0),
});
export type ConversationStatusCounts = z.infer<typeof conversationStatusCountsSchema>;

export const conversationQuerySchema = z.object({
  status: conversationWorkflowStatusSchema.optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const conversationSummarySchema = z.object({
  id: z.string().uuid(),
  channel: socialChannelSchema,
  workflowStatus: conversationWorkflowStatusSchema,
  statusVersion: z.number().int().min(0),
  participantName: z.string().nullable(),
  participantUsername: z.string().nullable(),
  participantAvatarUrl: z.string().nullable(),
  lastMessagePreview: z.string().nullable(),
  lastMessageAt: z.string().datetime(),
});

export const conversationListResponseSchema = z.object({
  items: z.array(conversationSummarySchema),
  nextCursor: z.string().nullable(),
});

export const conversationAttachmentSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(['IMAGE', 'VIDEO', 'LINK', 'UNSUPPORTED']),
  mediaUrl: z.string().nullable(),
  copyStatus: z.string(),
});

export const outboundDeliverySchema = z.object({
  status: z.enum(['PENDING', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN']),
  attempts: z.number().int().min(0),
  errorCode: z.enum([
    'INSTAGRAM_RECONNECT_REQUIRED',
    'INSTAGRAM_RATE_LIMITED',
    'INSTAGRAM_SEND_FAILED',
    'INSTAGRAM_DELIVERY_UNKNOWN',
    'INSTAGRAM_REPLY_WINDOW_EXPIRED',
    'INSTAGRAM_HUMAN_AGENT_UNAVAILABLE',
    'TIKTOK_RECONNECT_REQUIRED',
    'TIKTOK_RATE_LIMITED',
    'TIKTOK_SEND_FAILED',
    'TIKTOK_DELIVERY_UNKNOWN',
    'TIKTOK_REPLY_NOT_PERMITTED',
  ]).nullable(),
  retryAllowed: z.boolean(),
});

export const outboundMessageInputSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  idempotencyKey: z.string().uuid(),
  draftId: z.string().uuid().optional(),
});

export const replyCapabilitySchema = z.object({
  enabled: z.boolean(),
  aiDraftSendAllowed: z.boolean(),
  reason: z.enum([
    'NOT_CONNECTED',
    'RECONNECT_REQUIRED',
    'REPLY_WINDOW_EXPIRED',
    'CHANNEL_READ_ONLY',
    'TIKTOK_CAPABILITY_UNAVAILABLE',
    'TIKTOK_REPLY_NOT_PERMITTED',
  ]).nullable(),
});

export const conversationMessageSchema = z.object({
  id: z.string().uuid(),
  direction: z.enum(['INBOUND', 'OUTBOUND']),
  senderId: z.string(),
  text: z.string().nullable(),
  sourceTimestamp: z.string().datetime(),
  attachments: z.array(conversationAttachmentSchema),
  delivery: outboundDeliverySchema.nullable(),
});

export const messageWindowSchema = z.union([z.literal('latest'), z.string().uuid()]);
export const messagePageSize = 50;

export const conversationDetailResponseSchema = z.object({
  id: z.string().uuid(),
  channel: socialChannelSchema,
  workflowStatus: conversationWorkflowStatusSchema,
  statusVersion: z.number().int().min(0),
  participantName: z.string().nullable(),
  participantUsername: z.string().nullable(),
  participantAvatarUrl: z.string().nullable(),
  replyCapability: replyCapabilitySchema,
  messages: z.array(conversationMessageSchema),
  olderCursor: z.string().uuid().nullable().optional(),
  latestInboundId: z.string().uuid().nullable().optional(),
  replyDrafts: z.array(replyDraftSummarySchema).optional(),
});

export const conversationOrderSummarySchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['AI_PROCESSING', 'AI_FAILED', 'NEEDS_REVIEW', 'AUTO_APPROVED', 'APPROVED', 'CANCELLED']),
});

export const conversationOrderStateSchema = z.object({
  order: conversationOrderSummarySchema.nullable(),
});

export const conversationOrderStartResponseSchema = z.object({
  orderId: z.string().uuid().nullable(),
  queued: z.boolean(),
});

export type ConversationQuery = z.infer<typeof conversationQuerySchema>;
export type ConversationListResponse = z.infer<typeof conversationListResponseSchema>;
export type ConversationDetailResponse = z.infer<typeof conversationDetailResponseSchema>;
export type ConversationMessage = z.infer<typeof conversationMessageSchema>;
export type OutboundMessageInput = z.infer<typeof outboundMessageInputSchema>;
export type ReplyCapability = z.infer<typeof replyCapabilitySchema>;
export type ConversationOrderState = z.infer<typeof conversationOrderStateSchema>;
export type ConversationOrderStartResponse = z.infer<typeof conversationOrderStartResponseSchema>;

export const photoProductQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  draftId: z.uuid().optional(),
});
export type PhotoProductQuery = z.infer<typeof photoProductQuerySchema>;
export const photoProductsSchema = z.object({
  items: z.array(z.object({
    id: z.uuid(), name: z.string(), sku: z.string(), updatedAt: z.iso.datetime(),
    photos: z.array(z.string()),
  })),
  more: z.boolean(),
});
export type PhotoProduct = z.infer<typeof photoProductsSchema>['items'][number];
export const photoReplySchema = z.strictObject({
  productId: z.uuid(),
  updatedAt: z.iso.datetime(),
  anchorMessageId: z.uuid(),
  photos: z.array(z.strictObject({ path: z.string().max(300).startsWith('/api/catalogue/'), idempotencyKey: z.uuid() })).min(1).max(5),
}).refine(({ photos }) => new Set(photos.map(p => p.path)).size === photos.length
  && new Set(photos.map(p => p.idempotencyKey)).size === photos.length);
export type PhotoReply = z.infer<typeof photoReplySchema>;
