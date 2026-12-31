import { randomUUID } from 'node:crypto';

import { type PrismaClient, withTenantTransaction } from '@autosale/database';
import { CredentialCipher, type InstagramPhotoLinks, MetaInstagramError, metaInstagramReplyMode } from '@autosale/integrations';

const LEASE_MS = 60_000;
const RATE_LIMIT_DELAYS_MS = [5_000, 15_000, 60_000, 5 * 60_000] as const;
const MAX_RATE_LIMIT_ATTEMPTS = 5;

export interface InstagramMessageDeliveryJob {
  tenantId: string;
  messageId: string;
}

export type InstagramMessageDeliveryResult = 'SENT' | 'RETRY' | 'FAILED' | 'UNKNOWN' | 'IGNORED';

interface InstagramTextClient {
  sendImage?(accountId: string, recipientId: string, url: string, token: string): Promise<{ recipientId: string; messageId: string }>;
  sendText(
    accountId: string,
    recipientId: string,
    text: string,
    accessToken: string,
    options?: { humanAgent?: boolean },
  ): Promise<{ recipientId: string; messageId: string }>;
}

interface OrderTriggerProcessor {
  processIfTriggered(tenantId: string, messageId: string): Promise<unknown>;
}

export class InstagramMessageDeliveryService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly meta: InstagramTextClient,
    private readonly cipher: CredentialCipher,
    private readonly orders: OrderTriggerProcessor,
    private readonly now: () => Date = () => new Date(),
    private readonly links?: InstagramPhotoLinks,
  ) {}

  async process(job: InstagramMessageDeliveryJob): Promise<InstagramMessageDeliveryResult> {
    const startedAt = this.now();
    const leaseId = randomUUID();
    const claimed = await withTenantTransaction(this.prisma, job.tenantId, async (transaction) => {
      // Photos are committed together in selection order. BullMQ may start their jobs
      // concurrently. Leave later photos due for the reconciler, even during a 429 backoff.
      const localPhoto = {
        tenantId: job.tenantId, channel: 'INSTAGRAM', direction: 'OUTBOUND',
        text: null, clientIdempotencyKey: { not: null },
      } as const;
      const photo = await transaction.message.findFirst({
        where: { ...localPhoto, id: job.messageId },
        select: { conversationId: true },
      });
      if (photo) {
        const next = await transaction.message.findFirst({
          where: { ...localPhoto, conversationId: photo.conversationId, deliveryStatus: { in: ['PENDING', 'SENDING'] } },
          orderBy: [{ sourceTimestamp: 'asc' }, { id: 'asc' }],
          select: { id: true },
        });
        if (next?.id !== job.messageId) return { count: 0 };
      }
      return transaction.message.updateMany({
        where: {
          id: job.messageId,
          tenantId: job.tenantId,
          channel: 'INSTAGRAM',
          direction: 'OUTBOUND',
          AND: [
            {
              OR: [
                { deliveryStatus: 'PENDING', nextDeliveryAttemptAt: { lte: startedAt } },
                { deliveryStatus: 'SENDING', deliveryLeaseExpiresAt: { lte: startedAt } },
              ],
            },
            {
              OR: [
                { deliveryLeaseId: null },
                { deliveryLeaseExpiresAt: { lte: startedAt } },
              ],
            },
          ],
        },
        data: {
          deliveryStatus: 'SENDING',
          deliveryAttempts: { increment: 1 },
          deliveryLeaseId: leaseId,
          deliveryLeaseExpiresAt: new Date(startedAt.getTime() + LEASE_MS),
          nextDeliveryAttemptAt: null,
          lastDeliveryAttemptAt: startedAt,
          deliveryErrorCode: null,
        },
      });
    });
    if (claimed.count !== 1) return 'IGNORED';

    const message = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.message.findFirst({
      where: { id: job.messageId, tenantId: job.tenantId, deliveryLeaseId: leaseId },
      include: {
        attachments: { select: { id: true, type: true, copyStatus: true } },
        conversation: {
          select: {
            participantId: true,
            messages: {
              where: { direction: 'INBOUND' },
              orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }],
              take: 1,
              select: { sourceTimestamp: true },
            },
          },
        },
      },
    }));
    const image = message?.attachments[0];
    if (!message || (message.text === null && (!image || image.type !== 'IMAGE' || image.copyStatus !== 'COPIED'
      || message.attachments.length !== 1 || !message.sentByUserId || !this.links || !this.meta.sendImage))) {
      await this.finish(job, leaseId, {
        deliveryStatus: 'FAILED',
        deliveryErrorCode: 'INSTAGRAM_SEND_FAILED',
        nextDeliveryAttemptAt: null,
      });
      return 'FAILED';
    }

    const connection = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.instagramConnection.findFirst({
      where: {
        tenantId: job.tenantId,
        status: 'ACTIVE',
        encryptedAccessToken: { not: null },
        tokenExpiresAt: { gt: startedAt },
      },
      select: {
        id: true,
        externalAccountId: true,
        encryptedAccessToken: true,
        credentialGenerationId: true,
      },
    }));
    if (!connection?.encryptedAccessToken || (image && message.senderId !== connection.externalAccountId)) {
      await this.finish(job, leaseId, {
        deliveryStatus: 'FAILED',
        deliveryErrorCode: 'INSTAGRAM_RECONNECT_REQUIRED',
        nextDeliveryAttemptAt: null,
      });
      return 'FAILED';
    }

    const replyMode = metaInstagramReplyMode(
      message.conversation.messages[0]?.sourceTimestamp ?? null,
      startedAt,
    );
    if (replyMode === 'EXPIRED' || (replyMode === 'HUMAN_AGENT' && (image || !message.sentByUserId))) {
      await this.finish(job, leaseId, {
        deliveryStatus: 'FAILED',
        deliveryErrorCode: 'INSTAGRAM_REPLY_WINDOW_EXPIRED',
        nextDeliveryAttemptAt: null,
      });
      return 'FAILED';
    }

    let accessToken: string;
    try {
      accessToken = this.cipher.decrypt(connection.encryptedAccessToken);
    } catch {
      await this.markReconnectRequired(job, leaseId, connection, startedAt);
      return 'FAILED';
    }

    let sent: { recipientId: string; messageId: string };
    try {
      sent = message.text === null
        ? await this.meta.sendImage!(connection.externalAccountId, message.conversation.participantId,
            this.links!.issue(job.tenantId, image!.id, this.now()), accessToken)
        : replyMode === 'HUMAN_AGENT'
        ? await this.meta.sendText(
            connection.externalAccountId,
            message.conversation.participantId,
            message.text,
            accessToken,
            { humanAgent: true },
          )
        : await this.meta.sendText(
            connection.externalAccountId,
            message.conversation.participantId,
            message.text,
            accessToken,
          );
    } catch (error) {
      if (!(error instanceof MetaInstagramError)) {
        await this.finish(job, leaseId, {
          deliveryStatus: 'UNKNOWN',
          deliveryErrorCode: 'INSTAGRAM_DELIVERY_UNKNOWN',
          nextDeliveryAttemptAt: null,
        });
        return 'UNKNOWN';
      }

      if (isReconnectError(error)) {
        await this.markReconnectRequired(job, leaseId, connection, startedAt);
        return 'FAILED';
      }
      if (error.status === 429) {
        if (message.deliveryAttempts >= MAX_RATE_LIMIT_ATTEMPTS) {
          await this.finish(job, leaseId, {
            deliveryStatus: 'FAILED',
            deliveryErrorCode: 'INSTAGRAM_RATE_LIMITED',
            nextDeliveryAttemptAt: null,
          });
          return 'FAILED';
        }
        const retryDelay = RATE_LIMIT_DELAYS_MS[Math.min(
          message.deliveryAttempts - 1,
          RATE_LIMIT_DELAYS_MS.length - 1,
        )]!;
        await this.finish(job, leaseId, {
          deliveryStatus: 'PENDING',
          deliveryErrorCode: 'INSTAGRAM_RATE_LIMITED',
          nextDeliveryAttemptAt: new Date(startedAt.getTime() + retryDelay),
        });
        return 'RETRY';
      }
      if (error.status === null || error.status >= 500) {
        await this.finish(job, leaseId, {
          deliveryStatus: 'UNKNOWN',
          deliveryErrorCode: 'INSTAGRAM_DELIVERY_UNKNOWN',
          nextDeliveryAttemptAt: null,
        });
        return 'UNKNOWN';
      }

      if (replyMode === 'HUMAN_AGENT') {
        await this.finish(job, leaseId, {
          deliveryStatus: 'FAILED',
          deliveryErrorCode: 'INSTAGRAM_HUMAN_AGENT_UNAVAILABLE',
          nextDeliveryAttemptAt: null,
        });
        return 'FAILED';
      }

      await this.finish(job, leaseId, {
        deliveryStatus: 'FAILED',
        deliveryErrorCode: 'INSTAGRAM_SEND_FAILED',
        nextDeliveryAttemptAt: null,
      });
      return 'FAILED';
    }

    const updated = await this.finish(job, leaseId, {
      deliveryStatus: 'SENT',
      providerMessageId: sent.messageId,
      deliveryErrorCode: null,
      nextDeliveryAttemptAt: null,
    });
    if (!updated) return 'IGNORED';
    if (!image) await this.orders.processIfTriggered(job.tenantId, job.messageId);
    return 'SENT';
  }

  private async finish(
    job: InstagramMessageDeliveryJob,
    leaseId: string,
    data: {
      deliveryStatus: 'PENDING' | 'SENT' | 'FAILED' | 'UNKNOWN';
      deliveryErrorCode: string | null;
      nextDeliveryAttemptAt: Date | null;
      providerMessageId?: string;
    },
  ): Promise<boolean> {
    const updated = await withTenantTransaction(this.prisma, job.tenantId, (transaction) => transaction.message.updateMany({
      where: {
        id: job.messageId,
        tenantId: job.tenantId,
        deliveryStatus: 'SENDING',
        deliveryLeaseId: leaseId,
      },
      data: {
        ...data,
        deliveryLeaseId: null,
        deliveryLeaseExpiresAt: null,
      },
    }));
    return updated.count === 1;
  }

  private async markReconnectRequired(
    job: InstagramMessageDeliveryJob,
    leaseId: string,
    connection: { id: string; credentialGenerationId: string | null },
    now: Date,
  ): Promise<void> {
    await withTenantTransaction(this.prisma, job.tenantId, async (transaction) => {
      await transaction.message.updateMany({
        where: {
          id: job.messageId,
          tenantId: job.tenantId,
          deliveryStatus: 'SENDING',
          deliveryLeaseId: leaseId,
        },
        data: {
          deliveryStatus: 'FAILED',
          deliveryErrorCode: 'INSTAGRAM_RECONNECT_REQUIRED',
          nextDeliveryAttemptAt: null,
          deliveryLeaseId: null,
          deliveryLeaseExpiresAt: null,
        },
      });
      await transaction.instagramConnection.updateMany({
        where: {
          id: connection.id,
          tenantId: job.tenantId,
          credentialGenerationId: connection.credentialGenerationId,
        },
        data: {
          status: 'REAUTH_REQUIRED',
          lastErrorCode: 'INSTAGRAM_RECONNECT_REQUIRED',
          lastVerifiedAt: now,
        },
      });
    });
  }
}

function isReconnectError(error: MetaInstagramError): boolean {
  return error.providerCode === 190;
}
