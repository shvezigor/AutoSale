import { createHash, randomUUID } from 'node:crypto';
import { productPhotoId } from '@autosale/contracts';
import type { PhotoProductQuery, PhotoReply } from '@autosale/contracts/conversations';
import { replyDraftSourceSchema } from '@autosale/contracts/reply-drafts';
import { assertTenantAcceptingMutations, type Prisma, type PrismaClient, withTenantTransaction } from '@autosale/database';
import { metaInstagramReplyMode, type ObjectStorage } from '@autosale/integrations';
import { ConflictException, HttpException, Logger, NotFoundException } from '@nestjs/common';
import sharp from 'sharp';
import { ProductPhotos } from '../catalogue/product-photos.js';
import { CatalogueImportService } from '../catalogue-import/catalogue-import.service.js';

const workbookPath = /^\/api\/catalogue\/imports\/([0-9a-f-]{36})\/photos\/([a-z0-9_-]+\.(?:png|jpe?g|webp|gif))$/i;
const pageSize = 16;
const fields = { id: true, name: true, sku: true, imageUrls: true, updatedAt: true } as const;

export class InstagramPhotoReplies {
  private readonly uploads: ProductPhotos;
  private readonly imports: CatalogueImportService;
  private readonly origin: string;

  constructor(private readonly prisma: PrismaClient, private readonly storage: ObjectStorage, publicUrl: string) {
    this.origin = new URL(publicUrl).origin;
    this.uploads = new ProductPhotos(storage, this.origin);
    this.imports = new CatalogueImportService(prisma, storage, undefined, undefined, false, this.origin);
  }

  private paths(urls: Prisma.JsonValue) {
    if (!Array.isArray(urls)) return [];
    return [...new Set(urls.flatMap(url => {
      if (typeof url !== 'string' || !url.startsWith(this.origin + '/api/catalogue/')) return [];
      const path = url.slice(this.origin.length);
      if (new URL(url).href !== url) return [];
      return productPhotoId(url) || workbookPath.test(path) ? [path] : [];
    }))];
  }

  async products(tenantId: string, conversationId: string, query: PhotoProductQuery) {
    return withTenantTransaction(this.prisma, tenantId, async tx => {
      const conversation = await tx.conversation.findFirst({
        where: { tenantId, id: conversationId, channel: 'INSTAGRAM' },
        select: { messages: { where: { direction: 'INBOUND' }, orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }], take: 1, select: { id: true } } },
      });
      if (!conversation) throw new NotFoundException();
      const where: Prisma.ProductWhereInput = {
        tenantId, active: true, imageUrls: { not: [] },
      };
      const rank = new Map<string, number>();
      if (query.draftId) {
        if (!conversation.messages[0]) return { items: [], more: false };
        const draft = await tx.aiReplyDraft.findFirst({
          where: { tenantId, id: query.draftId, conversationId, status: 'READY', anchorMessageId: conversation.messages[0].id },
          select: { sourceSnapshot: true },
        });
        const sources = replyDraftSourceSchema.array().max(8).safeParse(draft?.sourceSnapshot);
        if (!sources.success || !sources.data.length) return { items: [], more: false };
        sources.data.forEach((source, index) => rank.set(source.productId, index));
        where.OR = sources.data.map(source => ({ id: source.productId, updatedAt: new Date(source.updatedAt) }));
      } else if (query.search) {
        const match = { contains: query.search, mode: 'insensitive' } as const;
        where.OR = [{ name: match }, { sku: match }, { aliases: { array_contains: [query.search] } }];
      }
      const rows = await tx.product.findMany({
        where, select: fields, orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: pageSize + 1, skip: (query.page - 1) * pageSize,
      });
      const items = rows.slice(0, pageSize).flatMap(({ imageUrls, updatedAt, ...product }) => {
        const photos = this.paths(imageUrls);
        return photos.length ? [{ ...product, updatedAt: updatedAt.toISOString(), photos }] : [];
      });
      if (rank.size) items.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      return { items, more: rows.length > pageSize };
    });
  }

  private async jpeg(tenantId: string, path: string) {
    const id = productPhotoId(this.origin + path);
    if (id) {
      const bytes = await this.uploads.read(tenantId, id);
      return sharp(bytes).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: 'white' }).jpeg({ quality: 88 }).toBuffer();
    }
    const match = workbookPath.exec(path);
    if (!match) throw new NotFoundException();
    return this.imports.photo(tenantId, match[1]!, match[2]!);
  }

  async send(tenantId: string, actor: string, conversationId: string, input: PhotoReply) {
    const { productId, photos } = input;
    const original = (path: string) => 'catalogue:' + productId + path;
    const check = async (tx: Prisma.TransactionClient) => {
      await assertTenantAcceptingMutations(tx, tenantId, 'CONVERSATION_REPLY');
      const previous = await tx.message.findMany({
        where: { tenantId, clientIdempotencyKey: { in: photos.map(p => p.idempotencyKey) } },
        include: { attachments: true },
      });
      if (previous.length) {
        const messages = photos.map(photo => {
          const row = previous.find(m => m.clientIdempotencyKey === photo.idempotencyKey);
          if (!row || row.conversationId !== conversationId || row.sentByUserId !== actor
            || !row.attachments.some(item => item.originalUrl === original(photo.path))) throw new ConflictException();
          return row;
        });
        return { messages, created: false };
      }
      const chat = await tx.conversation.findFirst({
        where: { tenantId, id: conversationId, channel: 'INSTAGRAM' },
        select: { messages: { where: { direction: 'INBOUND' }, orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }],
          take: 1, select: { id: true, sourceTimestamp: true } } },
      });
      if (!chat) throw new NotFoundException();
      const inbound = chat.messages[0];
      const now = new Date();
      const connection = await tx.instagramConnection.findUnique({ where: { tenantId } });
      if (inbound?.id !== input.anchorMessageId || metaInstagramReplyMode(inbound.sourceTimestamp, now) !== 'STANDARD'
        || connection?.status !== 'ACTIVE' || !connection.encryptedAccessToken || !connection.tokenExpiresAt
        || connection.tokenExpiresAt <= now) throw new ConflictException();
      const product = await tx.product.findFirst({
        where: { id: productId, tenantId, active: true, updatedAt: new Date(input.updatedAt) }, select: fields,
      });
      const paths = this.paths(product?.imageUrls ?? null);
      if (!photos.every(photo => paths.includes(photo.path))) throw new ConflictException();
      const count = await tx.message.count({ where: { tenantId, sentByUserId: actor, direction: 'OUTBOUND',
        createdAt: { gte: new Date(now.getTime() - 60_000) } } });
      if (count + photos.length > 30) throw new HttpException('Reply limit exceeded', 429);
      return { senderId: connection.externalAccountId };
    };

    const initial = await withTenantTransaction(this.prisma, tenantId, check);
    if (initial.messages) return initial;
    // No network or image work inside a DB transaction. Revalidate before committing the whole selection.
    const keys: string[] = [];
    try {
      const attachments: Prisma.AttachmentCreateWithoutMessageInput[] = [];
      for (const { path } of photos) {
        const body = await this.jpeg(tenantId, path);
        const id = randomUUID();
        const storageKey = 'tenants/' + tenantId + '/instagram/replies/' + id + '.jpg';
        keys.push(storageKey);
        await this.storage.put({ key: storageKey, body, contentType: 'image/jpeg' });
        attachments.push({ id, type: 'IMAGE', originalUrl: original(path), storageKey,
          checksum: createHash('sha256').update(body).digest('hex'), copyStatus: 'COPIED' });
      }
      const result = await withTenantTransaction(this.prisma, tenantId, async tx => {
        const ready = await check(tx);
        if (ready.messages) return ready;
        if (ready.senderId !== initial.senderId) throw new ConflictException();
        const messages = [];
        const now = new Date();
        for (const [index, photo] of photos.entries()) {
          const id = randomUUID();
          messages.push(await tx.message.create({
            data: { id, tenantId, conversationId, channel: 'INSTAGRAM', direction: 'OUTBOUND',
              senderId: ready.senderId, sentByUserId: actor, clientIdempotencyKey: photo.idempotencyKey,
              externalMessageId: 'local:' + id, sourceTimestamp: new Date(now.getTime() + index),
              deliveryStatus: 'PENDING', nextDeliveryAttemptAt: now, attachments: { create: attachments[index]! } },
            include: { attachments: true },
          }));
        }
        await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: messages.at(-1)!.sourceTimestamp } });
        return { messages, created: true };
      });
      if (result.created) keys.length = 0;
      return result;
    } finally {
      for (const key of keys) await this.storage.delete(key).catch(() => Logger.warn('Reply photo cleanup failed'));
    }
  }
}
