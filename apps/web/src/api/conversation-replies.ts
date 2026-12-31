import {
  conversationDetailResponseSchema,
  conversationStatusCountsSchema,
  conversationStatusChangeResponseSchema,
  type ConversationWorkflowStatus,
  type ConversationStatusChangeInput,
  conversationListResponseSchema,
  conversationMessageSchema,
  conversationOrderStartResponseSchema,
  conversationOrderStateSchema,
  type ConversationDetailResponse,
  type ConversationListResponse,
  type ConversationMessage,
  type ConversationOrderStartResponse,
  type ConversationOrderState,
  type OutboundMessageInput, photoProductsSchema, type PhotoReply,
} from '../../../../packages/contracts/src/conversations';
import { mutatingFetch } from '../auth/csrf-fetch';
import { replyDraftSummarySchema, type ReplyDraftSummary } from '../../../../packages/contracts/src/reply-drafts';

export class ConversationReplyApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ConversationReplyApiError';
  }
}

export async function refreshConversation(id: string, history: string | null = 'latest'): Promise<ConversationDetailResponse> {
  const query = history ? `?history=${encodeURIComponent(history)}` : '';
  return parseResponse(
    await fetch(`/api/conversations/${encodeURIComponent(id)}${query}`, { cache: 'no-store' }),
    conversationDetailResponseSchema.parse,
  );
}

export async function refreshConversationList(input?: { status: ConversationWorkflowStatus; cursor?: string }): Promise<ConversationListResponse> {
  const query = new URLSearchParams({ limit: "50" });
  if (input) query.set("status", input.status);
  if (input?.cursor) query.set("cursor", input.cursor);
  return parseResponse(
    await fetch(`/api/conversations?${query.toString()}`, { cache: 'no-store' }),
    conversationListResponseSchema.parse,
  );
}

export async function refreshConversationOrder(id: string): Promise<ConversationOrderState> {
  return parseResponse(
    await fetch(`/api/conversations/${encodeURIComponent(id)}/order`, { cache: 'no-store' }),
    conversationOrderStateSchema.parse,
  );
}

export async function createConversationOrder(id: string): Promise<ConversationOrderStartResponse> {
  return parseResponse(
    await mutatingFetch(`/api/conversations/${encodeURIComponent(id)}/order`, { method: 'POST' }),
    conversationOrderStartResponseSchema.parse,
  );
}

export async function sendConversationMessage(
  conversationId: string,
  input: OutboundMessageInput,
): Promise<ConversationMessage> {
  return parseResponse(
    await mutatingFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    }),
    conversationMessageSchema.parse,
  );
}

export async function createConversationReplyDraft(
  conversationId: string,
  idempotencyKey: string,
): Promise<ReplyDraftSummary> {
  return parseResponse(
    await mutatingFetch(`/api/conversations/${encodeURIComponent(conversationId)}/reply-drafts`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idempotencyKey }),
    }),
    replyDraftSummarySchema.parse,
  );
}

export async function retryConversationMessage(
  conversationId: string,
  messageId: string,
): Promise<ConversationMessage> {
  return parseResponse(
    await mutatingFetch(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/retry`,
      { method: 'POST' },
    ),
    conversationMessageSchema.parse,
  );
}

async function parseResponse<T>(response: Response, parse: (value: unknown) => T): Promise<T> {
  if (!response.ok) throw new ConversationReplyApiError('Не вдалося виконати дію', response.status);
  try {
    return parse(await response.json());
  } catch (error) {
    throw new ConversationReplyApiError('Сервер повернув некоректні дані', response.status, { cause: error });
  }
}

export async function refreshConversationStatusCounts() {
  return parseResponse(await fetch('/api/conversations/status-counts', { cache: 'no-store' }), conversationStatusCountsSchema.parse);
}
export async function changeConversationStatus(id: string, input: ConversationStatusChangeInput) {
  return parseResponse(await mutatingFetch(`/api/conversations/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  }), conversationStatusChangeResponseSchema.parse);
}

export async function findPhotoProducts(id: string, query: URLSearchParams, signal: AbortSignal) {
  return parseResponse(await fetch('/api/conversations/' + encodeURIComponent(id) + '/photo-products?' + query,
    { cache: 'no-store', signal }), photoProductsSchema.parse);
}

export async function sendReplyPhotos(id: string, input: PhotoReply) {
  return parseResponse(await mutatingFetch('/api/conversations/' + encodeURIComponent(id) + '/photos', {
    method: 'POST', signal: AbortSignal.timeout(60_000), headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  }), conversationMessageSchema.array().parse);
}
