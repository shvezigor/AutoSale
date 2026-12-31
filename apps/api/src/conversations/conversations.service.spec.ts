import sharp from 'sharp';
import { InstagramPhotoReplies } from './instagram-photo-replies.js';
import { InstagramPhotoLinks } from '@autosale/integrations';
import { MediaService } from '../media/media.service.js';
import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { createPrismaClient, TenantLifecycleFrozenError, PlatformChannelDisabledError, type PrismaClient } from '@autosale/database';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SocialInboundIngestionService } from '../../../worker/src/social/social-inbound-ingestion.service.js';
import { ConversationsService } from './conversations.service.js';

describe('ConversationsService', () => {
  let container: StartedPostgreSqlContainer;
  let prisma: PrismaClient;
  let service: ConversationsService;
  let tenantId: string;
  let otherTenantId: string;
  let actorUserId: string;
  let newestId: string;
  let usernameOnlyId: string;
  const queue = { add: vi.fn() };
  const channelGate = { assertEnabled: vi.fn().mockResolvedValue(undefined) };

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17.6-alpine').start();
    const connectionString = container.getConnectionUri();
    const pool = new pg.Pool({ connectionString });
    const migrationsPath = resolve(process.cwd(), '../../packages/database/prisma/migrations');
    const migrationNames = (await readdir(migrationsPath, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((left, right) => migrationOrderKey(left).localeCompare(migrationOrderKey(right)));
    for (const migrationName of migrationNames) {
      const sql = await readFile(
        resolve(migrationsPath, migrationName, 'migration.sql'),
        'utf8',
      );
      await pool.query(sql);
    }
    await pool.end();
    prisma = createPrismaClient(connectionString);
    const tenant = await prisma.tenant.create({ data: { key: 'a', name: 'A' } });
    const otherTenant = await prisma.tenant.create({ data: { key: 'b', name: 'B' } });
    tenantId = tenant.id;
    otherTenantId = otherTenant.id;
    const actor = await prisma.user.create({
      data: { email: 'manager@example.com', name: 'Manager', status: 'ACTIVE' },
    });
    actorUserId = actor.id;
    await prisma.tenantMembership.create({
      data: { tenantId, userId: actorUserId, role: 'MANAGER', status: 'ACTIVE' },
    });
    await prisma.tenantReplyStyle.create({ data: {
      tenantId, enabled: true, companyName: 'Fictional Shop', tone: 'NEUTRAL', addressForm: 'FORMAL_YOU',
    } });
    await prisma.instagramConnection.create({
      data: {
        tenantId,
        externalAccountId: 'instagram-shop-account',
        status: 'ACTIVE',
        encryptedAccessToken: 'encrypted-token',
        tokenExpiresAt: new Date('2099-01-01T00:00:00.000Z'),
      },
    });
    service = new ConversationsService(prisma, queue, channelGate as never);

    const event = await prisma.webhookEvent.create({
      data: { tenantId, provider: 'META', externalEventId: 'seed-a', payload: {} },
    });
    const current = Date.now();
    const times = [
      new Date(current - 3_000),
      new Date(current - 2_000),
      new Date(current - 1_000),
    ];
    for (const [index, lastMessageAt] of times.entries()) {
      const profile = await prisma.instagramCustomerProfile.create({
        data: {
          tenantId,
          participantId: `user-${index}`,
          displayName: index === 2 ? 'Олена Коваль' : null,
          username: index === 2 ? 'olena.koval' : index === 1 ? 'username_only' : null,
          avatarStorageKey: index === 2 ? 'tenant-a/avatar.jpg' : null,
          avatarChecksum: index === 2 ? 'avatar-v1' : null,
          avatarContentType: index === 2 ? 'image/jpeg' : null,
          status: 'READY',
        },
      });
      const conversation = await prisma.conversation.create({
        data: {
          tenantId,
          channel: 'INSTAGRAM',
          externalConversationId: `user-${index}`,
          participantId: `user-${index}`,
          profileId: profile.id,
          displayName: index === 1 ? 'Застаріле ім’я' : null,
          lastMessageAt,
        },
      });
      await prisma.message.create({
        data: {
          tenantId,
          conversationId: conversation.id,
          rawEventId: event.id,
          channel: 'INSTAGRAM',
          externalMessageId: `message-${index}`,
          direction: 'INBOUND',
          senderId: `user-${index}`,
          text: `Повідомлення ${index}`,
          sourceTimestamp: lastMessageAt,
        },
      });
      if (index === 2) newestId = conversation.id;
      if (index === 1) usernameOnlyId = conversation.id;
    }
    await prisma.conversation.create({
      data: {
        tenantId: otherTenant.id,
        channel: 'INSTAGRAM',
        externalConversationId: 'foreign-user',
        participantId: 'foreign-user',
        lastMessageAt: new Date('2026-08-26T13:00:00.000Z'),
      },
    });
  }, 60_000);

  it('only queues active tenant photos, preserves a snapshot and deduplicates replays', async () => {
    const url = 'https://example.test';
    const path = '/api/catalogue/photos/' + randomUUID();
    const other = '/api/catalogue/photos/' + randomUUID();
    const product = await prisma.product.create({ data: {
      tenantId, sku: 'test-picture', name: 'Demo', aliases: [], imageUrls: [url + path, 'https://other.test' + path, url + other],
    } });
    const chat = await service.detail(tenantId, newestId);
    const anchorMessageId = chat.messages.findLast(m => m.direction === 'INBOUND')!.id;
    const bytes = await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } }).webp().toBuffer();
    const storage = { get: vi.fn().mockResolvedValue({ body: bytes }), put: vi.fn(), delete: vi.fn() };
    const photoService = new ConversationsService(prisma, queue, channelGate as never,
      new InstagramPhotoReplies(prisma, storage as never, url));
    const result = await photoService.photoProducts(tenantId, newestId, { page: 1 });
    expect(result.items.find(p => p.id === product.id)?.photos).toEqual([path, other]);
    const input = { productId: product.id, updatedAt: product.updatedAt.toISOString(), anchorMessageId,
      photos: [other, path].map(path => ({ path, idempotencyKey: randomUUID() })) };
    const send = (value = input) => photoService.sendPhotos(tenantId, actorUserId, newestId, value);
    await expect(send({ ...input, productId: randomUUID() })).rejects.toThrow(ConflictException);
    await expect(send({ ...input, anchorMessageId: randomUUID() })).rejects.toThrow(ConflictException);
    await expect(send({ ...input, photos: [{ path: path + 'x', idempotencyKey: randomUUID() }] })).rejects.toThrow(ConflictException);
    expect(storage.get).not.toHaveBeenCalled();
    const messages = await send();
    expect(await send()).toEqual(messages);
    expect(storage.put).toHaveBeenCalledTimes(2);
    const stored = await prisma.message.findMany({
      where: { tenantId, id: { in: messages.map(m => m.id) } }, orderBy: { sourceTimestamp: 'asc' },
      select: { clientIdempotencyKey: true, sourceTimestamp: true },
    });
    expect(stored.map(m => m.clientIdempotencyKey)).toEqual(input.photos.map(p => p.idempotencyKey));
    expect(stored[0]!.sourceTimestamp < stored[1]!.sourceTimestamp).toBe(true);
    expect(storage.put.mock.calls[0]![0].contentType).toBe('image/jpeg');
    const row = messages[0]!;
    expect(row).toMatchObject({ text: null, attachments: [{ type: 'IMAGE', copyStatus: 'COPIED' }], delivery: { status: 'PENDING' } });
    const links = new InstagramPhotoLinks(Buffer.alloc(32), url);
    const media = new MediaService(prisma, storage as never, links);
    const ticket = (tenant: string) => new URL(links.issue(tenant, row.attachments[0]!.id, new Date())).searchParams.get('ticket')!;
    await expect(media.instagramReply(ticket(tenantId))).rejects.toThrow(NotFoundException);
    await prisma.message.update({ where: { id: row.id }, data: { deliveryStatus: 'SENDING' } });
    await expect(media.instagramReply(ticket(otherTenantId))).rejects.toThrow(NotFoundException);
    await expect(media.instagramReply(ticket(tenantId))).resolves.toBeDefined();
    // Existing photo replies may already have a second attachment from Meta's echo.
    await prisma.attachment.create({ data: {
      messageId: row.id, type: 'IMAGE', originalUrl: 'https://example.invalid/echo.jpg', copyStatus: 'PENDING',
    } });
    const history = await photoService.detail(tenantId, newestId);
    expect(history.messages.find(m => m.id === row.id)?.attachments).toEqual(row.attachments);
    expect((await send())[0]?.attachments).toEqual(row.attachments);
    await prisma.message.deleteMany({ where: { id: { in: messages.map(m => m.id) } } });
    await prisma.product.delete({ where: { id: product.id } });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await container?.stop();
  });

  beforeEach(() => {
    queue.add.mockReset().mockResolvedValue(undefined);
    channelGate.assertEnabled.mockReset().mockResolvedValue(undefined);
  });

  it('moves reversibly, preserves current-state no-ops and rejects stale versions without dispatch', async () => {
    const initial = await service.changeStatus(tenantId, actorUserId, newestId, { status: 'ACTIVE', expectedVersion: 0 });
    expect(initial).toEqual({ status: 'ACTIVE', statusVersion: 0, statusChangedAt: null });
    let version = 0;
    for (const status of ['INACTIVE', 'CLOSED', 'ACTIVE'] as const) {
      const moved = await service.changeStatus(tenantId, actorUserId, newestId, { status, expectedVersion: version });
      expect(moved).toEqual({ status, statusVersion: ++version, statusChangedAt: expect.any(String) });
      expect(await service.changeStatus(tenantId, actorUserId, newestId, { status, expectedVersion: version })).toEqual(moved);
      await expect(service.changeStatus(tenantId, actorUserId, newestId, { status, expectedVersion: version - 1 }))
        .rejects.toThrow('CONVERSATION_STATUS_CHANGED');
    }
    expect(await prisma.conversation.findUniqueOrThrow({ where: { id: newestId } }))
      .toMatchObject({ workflowStatus: 'ACTIVE', statusVersion: 3, statusChangedByUserId: actorUserId });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('gives the same not-found result for missing and foreign conversation IDs', async () => {
    for (const [tenant, id] of [[tenantId, randomUUID()], [otherTenantId, newestId]]) {
      await expect(service.changeStatus(tenant!, actorUserId, id!, { status: 'CLOSED', expectedVersion: 0 }))
        .rejects.toThrow(new NotFoundException('Conversation not found'));
    }
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('allows only one of two concurrent moves with the same expected version', async () => {
    const row = await prisma.conversation.findUniqueOrThrow({ where: { id: newestId } });
    const outcomes = await Promise.allSettled(['INACTIVE', 'CLOSED'].map((status) =>
      service.changeStatus(tenantId, actorUserId, newestId, { status: status as 'INACTIVE' | 'CLOSED', expectedVersion: row.statusVersion })));
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.find((result) => result.status === 'rejected')).toMatchObject({ reason: expect.any(ConflictException) });
    await prisma.conversation.update({ where: { id: newestId }, data: { workflowStatus: 'ACTIVE' } });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('rejects a concurrent stale manager move after inbound commits and preserves a newer manager decision', async () => {
    const tenant = await prisma.tenant.create({ data: { key: randomUUID(), name: 'Fictional triage race' } });
    try {
      const timestamp = new Date('2026-01-01T12:00:01Z');
      const conversation = await prisma.conversation.create({ data: {
        tenantId: tenant.id, channel: 'FACEBOOK', participantId: 'fictional-race', externalConversationId: 'fictional-race',
        lastMessageAt: timestamp, workflowStatus: 'CLOSED', statusVersion: 4, statusChangedAt: new Date(timestamp.getTime() - 1000),
      } });
      const event = await prisma.webhookEvent.create({ data: {
        tenantId: tenant.id, provider: 'META', externalEventId: randomUUID(), payload: {},
      } });
      let reachedLock!: () => void;
      let releaseLock!: () => void;
      const locked = new Promise<void>((resolve) => { reachedLock = resolve; });
      const release = new Promise<void>((resolve) => { releaseLock = resolve; });
      const coordinated = prisma.$extends({ query: { conversation: { async upsert({ args, query }) {
        const result = await query(args);
        reachedLock();
        await release;
        return result;
      } } } });
      const schedule = vi.fn();
      const orders = vi.fn();
      const normalize = () => [{ channel: 'FACEBOOK' as const, externalConversationId: 'fictional-race', participantId: 'fictional-race',
        externalMessageId: randomUUID(), direction: 'INBOUND' as const, senderId: 'fictional-race', text: 'Fictional question',
        sourceTimestamp: timestamp, attachments: [] }];
      // The adapter's upsert holds the row lock while the real API move starts.
      const inbound = new SocialInboundIngestionService(coordinated as PrismaClient, { copy: vi.fn() },
        { processIfTriggered: orders }, { schedule }).process(tenant.id, event.id, normalize);
      await locked;
      const move = service.changeStatus(tenant.id, actorUserId, conversation.id, { status: 'INACTIVE', expectedVersion: 4 });
      const conflict = expect(move).rejects.toMatchObject({ status: 409, message: 'CONVERSATION_STATUS_CHANGED' });
      releaseLock();
      await inbound;
      await conflict;
      expect(await prisma.conversation.findUniqueOrThrow({ where: { id: conversation.id } }))
        .toMatchObject({ workflowStatus: 'ACTIVE', statusVersion: 5, statusChangedByUserId: null });
      expect(schedule).toHaveBeenCalledTimes(1);
      expect(orders).toHaveBeenCalledTimes(1);
      await service.changeStatus(tenant.id, actorUserId, conversation.id, { status: 'CLOSED', expectedVersion: 5 });
      await new SocialInboundIngestionService(prisma, { copy: vi.fn() }).process(tenant.id, event.id, normalize);
      expect(await prisma.conversation.findUniqueOrThrow({ where: { id: conversation.id } }))
        .toMatchObject({ workflowStatus: 'CLOSED', statusVersion: 6, statusChangedByUserId: actorUserId });
    } finally { await prisma.tenant.delete({ where: { id: tenant.id } }); }
  });

  it('denies moves and no-ops while the tenant is frozen', async () => {
    const freeze = await prisma.tenantLifecycleRequest.create({ data: {
      tenantId, kind: 'DELETE', reasonCode: 'ADMINISTRATIVE_TEST', requestedByUserId: actorUserId,
      idempotencyKey: randomUUID(), requestHash: 'fictional-triage-freeze', ingestionFrozenAt: new Date(),
    } });
    try {
      const before = await prisma.conversation.findUniqueOrThrow({ where: { id: newestId } });
      for (const status of ['CLOSED', 'ACTIVE'] as const) {
        await expect(service.changeStatus(tenantId, actorUserId, newestId, { status, expectedVersion: before.statusVersion }))
          .rejects.toBeInstanceOf(TenantLifecycleFrozenError);
      }
      expect(await prisma.conversation.findUniqueOrThrow({ where: { id: newestId } })).toEqual(before);
      expect(queue.add).not.toHaveBeenCalled();
    } finally { await prisma.tenantLifecycleRequest.delete({ where: { id: freeze.id } }); }
  });

  it('orders newest first, isolates the tenant, and paginates by cursor', async () => {
    const first = await service.list(tenantId, { limit: 2 });
    const second = await service.list(tenantId, { limit: 2, cursor: first.nextCursor! });

    expect(first.items.map((item) => item.lastMessagePreview)).toEqual([
      'Повідомлення 2',
      'Повідомлення 1',
    ]);
    expect(first.nextCursor).toEqual(expect.any(String));
    expect(first.items[0]).toMatchObject({
      participantName: 'Олена Коваль',
      participantUsername: 'olena.koval',
      participantAvatarUrl: expect.stringMatching(/^\/api\/media\/participants\/.+\/avatar\?v=avatar-v1$/),
    });
    expect(first.items[1]).toMatchObject({
      participantName: null,
      participantUsername: 'username_only',
      participantAvatarUrl: null,
    });
    expect(second.items.map((item) => item.lastMessagePreview)).toEqual(['Повідомлення 0']);
    expect(second.items[0]).toMatchObject({
      participantName: null,
      participantUsername: null,
      participantAvatarUrl: null,
    });
    expect(second.nextCursor).toBeNull();
  });

  it('filters pages by persisted status, counts only tenant rows and returns detail versions', async () => {
    const tenant = await prisma.tenant.create({ data: { key: `fictional-triage-${randomUUID()}`, name: 'Fictional triage' } });
    const rows = await Promise.all((['ACTIVE', 'ACTIVE', 'INACTIVE', 'CLOSED'] as const).map((workflowStatus, index) =>
      prisma.conversation.create({ data: {
        tenantId: tenant.id, channel: 'INSTAGRAM', externalConversationId: `fictional-${index}`,
        participantId: `fictional-${index}`, workflowStatus, statusVersion: index,
        lastMessageAt: new Date(1_800_000_000_000 + index * 1000),
      } })));
    try {
      const page = await service.list(tenant.id, { status: 'INACTIVE', limit: 1 });
      expect(page.items).toHaveLength(1);
      expect(page.items[0]).toMatchObject({ id: rows[2]!.id, workflowStatus: 'INACTIVE', statusVersion: 2 });
      expect(page.nextCursor).toBeNull();
      expect((await service.list(tenant.id, { limit: 50 })).items).toHaveLength(4);
      expect(await service.statusCounts(tenant.id)).toEqual({ ACTIVE: 2, INACTIVE: 1, CLOSED: 1 });
      expect(await service.statusCounts(otherTenantId)).toEqual({ ACTIVE: 1, INACTIVE: 0, CLOSED: 0 });
      expect(await service.detail(tenant.id, rows[2]!.id)).toMatchObject({ workflowStatus: 'INACTIVE', statusVersion: 2 });
      const first = await service.list(tenant.id, { status: 'ACTIVE', limit: 1 });
      const second = await service.list(tenant.id, { status: 'ACTIVE', limit: 1, cursor: first.nextCursor! });
      expect(first.items[0]!.id).toBe(rows[1]!.id);
      expect(second.items[0]!.id).toBe(rows[0]!.id);
      expect(second.nextCursor).toBeNull();
      await expect(service.detail(otherTenantId, rows[2]!.id)).rejects.toBeInstanceOf(NotFoundException);
    } finally {
      await prisma.conversation.deleteMany({ where: { tenantId: tenant.id } });
      await prisma.tenant.delete({ where: { id: tenant.id } });
    }
  });

  it('returns an ordered conversation detail without source object URLs', async () => {
    const detail = await service.detail(tenantId, newestId);

    expect(detail).toMatchObject({
      id: newestId,
      channel: 'INSTAGRAM',
      participantName: 'Олена Коваль',
      participantUsername: 'olena.koval',
      participantAvatarUrl: expect.stringContaining('/api/media/participants/'),
      messages: [{ text: 'Повідомлення 2' }],
    });
  });

  it('pages backwards across timestamp ties without losing the latest inbound or crossing chats', async () => {
    const chat = await prisma.conversation.create({ data: {
      tenantId, channel: 'INSTAGRAM', externalConversationId: randomUUID(),
      participantId: 'history-test', lastMessageAt: new Date(),
    } });
    try {
      const event = await prisma.webhookEvent.findFirstOrThrow({ where: { tenantId, externalEventId: 'seed-a' } });
      const ids = Array.from({ length: 103 }, () => randomUUID()).sort();
      await prisma.message.createMany({ data: ids.map((id, i) => ({
        id, tenantId, rawEventId: event.id, conversationId: chat.id, channel: 'INSTAGRAM', externalMessageId: id,
        direction: i === 0 ? 'INBOUND' : 'OUTBOUND', senderId: 'history-test',
        sourceTimestamp: new Date('2026-11-01T10:00:00Z'),
      })) });
      const newest = await service.detail(tenantId, chat.id, 'latest');
      expect(newest.messages.map(m => m.id)).toEqual(ids.slice(-50));
      expect(newest.latestInboundId).toBe(ids[0]);
      expect(newest.olderCursor).toBe(ids[53]);
      const middle = await service.detail(tenantId, chat.id, newest.olderCursor!);
      const oldest = await service.detail(tenantId, chat.id, middle.olderCursor!);
      expect(oldest.olderCursor).toBeNull();
      expect([...oldest.messages, ...middle.messages, ...newest.messages].map(m => m.id)).toEqual(ids);
      expect((await service.detail(tenantId, chat.id)).messages.map(m => m.id)).toEqual(ids);
      await expect(service.detail(tenantId, newestId, ids[53])).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.detail(otherTenantId, chat.id, ids[53])).rejects.toBeInstanceOf(NotFoundException);
    } finally {
      await prisma.message.deleteMany({ where: { conversationId: chat.id } });
      await prisma.conversation.delete({ where: { id: chat.id } });
    }
  });

  it('lists Facebook conversations and keeps their reply capability read-only', async () => {
    const event = await prisma.webhookEvent.create({
      data: { tenantId, provider: 'META', externalEventId: `facebook-test-${randomUUID()}`, payload: {} },
    });
    const conversation = await prisma.conversation.create({
      data: {
        tenantId,
        channel: 'FACEBOOK',
        externalConversationId: 'fictional-facebook-customer',
        participantId: 'fictional-facebook-customer',
        displayName: 'Клієнт Facebook',
        lastMessageAt: new Date(),
      },
    });
    await prisma.message.create({
      data: {
        tenantId,
        conversationId: conversation.id,
        rawEventId: event.id,
        channel: 'FACEBOOK',
        externalMessageId: 'fictional-facebook-message',
        direction: 'INBOUND',
        senderId: 'fictional-facebook-customer',
        text: 'Тестове повідомлення Facebook',
        sourceTimestamp: new Date(),
      },
    });

    try {
      const list = await service.list(tenantId, { limit: 20 });
      const detail = await service.detail(tenantId, conversation.id);

      expect(list.items.find((item) => item.id === conversation.id)).toMatchObject({
        channel: 'FACEBOOK',
        participantName: 'Клієнт Facebook',
      });
      expect(detail).toMatchObject({
        channel: 'FACEBOOK',
        participantName: 'Клієнт Facebook',
        participantAvatarUrl: null,
        replyCapability: { enabled: false, reason: 'CHANNEL_READ_ONLY' },
      });
    } finally {
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.webhookEvent.delete({ where: { id: event.id } });
    }
  });

  it('lists TikTok attachments with a provider preview and requires a reply connection', async () => {
    const event = await prisma.webhookEvent.create({
      data: { tenantId, provider: 'TIKTOK', externalEventId: `tiktok-test-${randomUUID()}`, payload: {} },
    });
    const conversation = await prisma.conversation.create({ data: {
      tenantId, channel: 'TIKTOK', externalConversationId: 'fictional-tiktok-customer',
      participantId: 'fictional-tiktok-customer', displayName: 'Клієнт TikTok', lastMessageAt: new Date(),
    } });
    const message = await prisma.message.create({ data: {
      tenantId, conversationId: conversation.id, rawEventId: event.id, channel: 'TIKTOK',
      externalMessageId: 'fictional-tiktok-message', direction: 'INBOUND',
      senderId: 'fictional-tiktok-customer', text: null, sourceTimestamp: new Date(),
    } });
    await prisma.attachment.create({ data: {
      messageId: message.id, type: 'IMAGE', originalUrl: 'tiktok-media:fictional', copyStatus: 'COPIED',
    } });

    try {
      const list = await service.list(tenantId, { limit: 20 });
      expect(list.items.find((item) => item.id === conversation.id)).toMatchObject({
        channel: 'TIKTOK', participantName: 'Клієнт TikTok', lastMessagePreview: '📷 TikTok',
      });
      await expect(service.detail(tenantId, conversation.id)).resolves.toMatchObject({
        channel: 'TIKTOK', participantUsername: null, participantAvatarUrl: null,
        replyCapability: { enabled: false, reason: 'NOT_CONNECTED' },
      });
    } finally {
      await prisma.attachment.deleteMany({ where: { messageId: message.id } });
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.webhookEvent.delete({ where: { id: event.id } });
    }
  });

  it('returns copied images and videos, safe shared links, and unsupported attachment placeholders', async () => {
    const message = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId },
      orderBy: { sourceTimestamp: 'desc' },
    });
    await prisma.attachment.createMany({
      data: [
        { messageId: message.id, type: 'IMAGE', originalUrl: 'https://provider.test/photo.jpg', copyStatus: 'COPIED' },
        { messageId: message.id, type: 'VIDEO', originalUrl: 'https://provider.test/video.mp4', copyStatus: 'COPIED' },
        { messageId: message.id, type: 'LINK', originalUrl: 'https://www.instagram.com/reel/fictional', copyStatus: 'NOT_REQUIRED' },
        { messageId: message.id, type: 'UNSUPPORTED', originalUrl: 'instagram:template', copyStatus: 'NOT_REQUIRED' },
      ],
    });

    try {
      const detail = await service.detail(tenantId, newestId);
      expect(detail.messages.at(-1)?.attachments).toEqual([
        expect.objectContaining({ type: 'IMAGE', mediaUrl: expect.stringMatching(/^\/api\/media\//) }),
        expect.objectContaining({ type: 'VIDEO', mediaUrl: expect.stringMatching(/^\/api\/media\//) }),
        expect.objectContaining({ type: 'LINK', mediaUrl: 'https://www.instagram.com/reel/fictional' }),
        expect.objectContaining({ type: 'UNSUPPORTED', mediaUrl: null }),
      ]);
    } finally {
      await prisma.attachment.deleteMany({ where: { messageId: message.id } });
    }
  });

  it('prefers a current profile username over a stale legacy name in list and detail responses', async () => {
    const list = await service.list(tenantId, { limit: 20 });
    const summary = list.items.find((item) => item.id === usernameOnlyId);
    const detail = await service.detail(tenantId, usernameOnlyId);

    expect(summary).toMatchObject({ participantName: null, participantUsername: 'username_only' });
    expect(detail).toMatchObject({ participantName: null, participantUsername: 'username_only' });
  });

  it('treats foreign and unknown conversation ids as not found', async () => {
    const foreign = await prisma.conversation.findFirstOrThrow({
      where: { tenantId: { not: tenantId } },
    });

    await expect(service.detail(tenantId, foreign.id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.detail(tenantId, '11111111-1111-4111-8111-111111111111')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('creates one durable outbound reply and replays the same idempotency key', async () => {
    const idempotencyKey = randomUUID();

    const first = await service.send(tenantId, actorUserId, newestId, {
      text: '  Вітаю  ',
      idempotencyKey,
    });
    const replay = await service.send(tenantId, actorUserId, newestId, {
      text: 'Вітаю',
      idempotencyKey,
    });

    expect(first).toMatchObject({
      direction: 'OUTBOUND',
      senderId: 'instagram-shop-account',
      text: 'Вітаю',
      delivery: { status: 'PENDING', attempts: 0, errorCode: null, retryAllowed: false },
    });
    expect(replay.id).toBe(first.id);
    await expect(prisma.message.count({
      where: { tenantId, clientIdempotencyKey: idempotencyKey },
    })).resolves.toBe(1);
    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(queue.add).toHaveBeenCalledWith(
      'instagram.message.send',
      { tenantId, messageId: first.id },
      { jobId: first.id, attempts: 1, removeOnComplete: true, removeOnFail: true },
    );
  });

  it('atomically links a reviewed AI draft to one outbound message', async () => {
    const anchor = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND' },
    });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: newestId, anchorMessageId: anchor.id,
      createdByUserId: actorUserId, idempotencyKey: randomUUID(), status: 'READY',
      generatedText: 'Вітаю!', sourceSnapshot: [],
    } });
    const idempotencyKey = randomUUID();
    try {
      const first = await service.send(tenantId, actorUserId, newestId, {
        text: 'Вітаю, чим допомогти?', idempotencyKey, draftId: draft.id,
      });
      const replay = await service.send(tenantId, actorUserId, newestId, {
        text: 'Вітаю, чим допомогти?', idempotencyKey, draftId: draft.id,
      });
      expect(replay.id).toBe(first.id);
      await expect(prisma.aiReplyDraft.findUniqueOrThrow({ where: { id: draft.id } })).resolves.toMatchObject({
        status: 'USED', finalText: 'Вітаю, чим допомогти?', outboundMessageId: first.id,
      });
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Інший текст', idempotencyKey: randomUUID(), draftId: draft.id,
      })).rejects.toBeInstanceOf(ConflictException);
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Вітаю, чим допомогти?', idempotencyKey,
      })).rejects.toBeInstanceOf(BadRequestException);
      await expect(prisma.message.count({ where: { tenantId, clientIdempotencyKey: idempotencyKey } })).resolves.toBe(1);
      expect(queue.add).toHaveBeenCalledTimes(1);
    } finally {
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
    }
  });

  it('exposes a persisted provider failure without unsafe draft text or disabling manual replies', async () => {
    const anchor = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND' },
    });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: newestId, anchorMessageId: anchor.id,
      createdByUserId: null, idempotencyKey: randomUUID(), triggerSource: 'AUTOMATIC',
      status: 'FAILED', attempts: 1, errorCode: 'PROVIDER_UNAVAILABLE', generatedText: null,
      sourceSnapshot: [],
    } });
    try {
      const outboundBefore = await prisma.message.count({ where: {
        tenantId, conversationId: newestId, direction: 'OUTBOUND',
      } });
      const detail = await service.detail(tenantId, newestId);
      expect(detail.replyDrafts?.find((item) => item.id === draft.id)).toMatchObject({
        triggerSource: 'AUTOMATIC', status: 'FAILED', errorCode: 'PROVIDER_UNAVAILABLE',
        generatedText: null, finalText: null, sources: [],
      });
      expect(detail.replyCapability).toMatchObject({ enabled: true });
      await expect(prisma.message.count({ where: {
        tenantId, conversationId: newestId, direction: 'OUTBOUND',
      } })).resolves.toBe(outboundBefore);
      expect(queue.add).not.toHaveBeenCalled();
    } finally {
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
    }
  });

  it('rejects a stale draft without creating an outbound message', async () => {
    const anchor = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND' },
    });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: newestId, anchorMessageId: anchor.id,
      createdByUserId: actorUserId, idempotencyKey: randomUUID(), status: 'READY',
      sourceSnapshot: [],
    } });
    const newInbound = await prisma.message.create({ data: {
      tenantId, conversationId: newestId, rawEventId: anchor.rawEventId,
      channel: 'INSTAGRAM', externalMessageId: `fictional-new-inbound-${randomUUID()}`,
      direction: 'INBOUND', senderId: 'fictional-customer', text: 'Нове запитання',
      sourceTimestamp: new Date(Date.now() + 1_000),
    } });
    const idempotencyKey = randomUUID();
    try {
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Відповідь', idempotencyKey, draftId: draft.id,
      })).rejects.toBeInstanceOf(ConflictException);
      await expect(prisma.message.count({ where: { tenantId, clientIdempotencyKey: idempotencyKey } })).resolves.toBe(0);
      await expect(prisma.aiReplyDraft.findUniqueOrThrow({ where: { id: draft.id } })).resolves.toMatchObject({
        status: 'STALE', errorCode: 'NEW_MESSAGE',
      });
    } finally {
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
      await prisma.message.delete({ where: { id: newInbound.id } });
    }
  });

  it('rejects a draft when its catalogue source changed', async () => {
    const anchor = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND' },
    });
    const product = await prisma.product.create({ data: {
      tenantId, sku: `FICTIONAL-${randomUUID()}`, name: 'Fictional sample product', aliases: [],
      active: true, price: '100.00', currency: 'UAH', stockQuantity: 2,
    } });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: newestId, anchorMessageId: anchor.id,
      createdByUserId: actorUserId, idempotencyKey: randomUUID(), status: 'READY',
      sourceSnapshot: [{ productId: product.id, sku: product.sku, name: product.name,
        variants: {}, price: '100.00', currency: 'UAH', stockQuantity: 2,
        updatedAt: product.updatedAt.toISOString() }],
    } });
    const idempotencyKey = randomUUID();
    try {
      await prisma.product.update({ where: { id: product.id }, data: { active: false } });
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Sample reply', idempotencyKey, draftId: draft.id,
      })).rejects.toBeInstanceOf(ConflictException);
      await expect(prisma.message.count({ where: { tenantId, clientIdempotencyKey: idempotencyKey } })).resolves.toBe(0);
      await expect(prisma.aiReplyDraft.findUniqueOrThrow({ where: { id: draft.id } })).resolves.toMatchObject({
        status: 'STALE', errorCode: 'SOURCE_CHANGED',
      });
    } finally {
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
      await prisma.product.delete({ where: { id: product.id } });
    }
  });

  it('disabling AI drafts blocks use without affecting manual replies', async () => {
    const anchor = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND' },
    });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: newestId, anchorMessageId: anchor.id,
      createdByUserId: actorUserId, idempotencyKey: randomUUID(), status: 'READY', sourceSnapshot: [],
    } });
    await prisma.tenantReplyStyle.update({ where: { tenantId }, data: { enabled: false } });
    try {
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Draft reply', idempotencyKey: randomUUID(), draftId: draft.id,
      })).rejects.toBeInstanceOf(ConflictException);
      const manual = await service.send(tenantId, actorUserId, newestId, {
        text: 'Manual reply', idempotencyKey: randomUUID(),
      });
      expect(manual.text).toBe('Manual reply');
    } finally {
      await prisma.tenantReplyStyle.update({ where: { tenantId }, data: { enabled: true } });
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
    }
  });

  it('accepts one idempotent TikTok reply and routes it to the TikTok worker', async () => {
    const event = await prisma.webhookEvent.create({
      data: { tenantId, provider: 'TIKTOK', externalEventId: `tiktok-send-${randomUUID()}`, payload: {} },
    });
    const conversation = await prisma.conversation.create({ data: {
      tenantId, channel: 'TIKTOK', externalConversationId: `fictional-tiktok-conversation-${randomUUID()}`,
      participantId: 'fictional-tiktok-customer', displayName: 'Клієнт TikTok', lastMessageAt: new Date(),
    } });
    await prisma.message.create({ data: {
      tenantId, conversationId: conversation.id, rawEventId: event.id, channel: 'TIKTOK',
      externalMessageId: `fictional-tiktok-inbound-${randomUUID()}`, direction: 'INBOUND',
      senderId: 'fictional-tiktok-customer', text: 'Чи є товар?', sourceTimestamp: new Date(),
    } });
    const generationId = randomUUID();
    await prisma.tikTokConnection.create({ data: {
      tenantId, externalAccountId: `fictional-tiktok-business-${randomUUID()}`, status: 'ACTIVE',
      capabilities: { receiveMessages: true, sendText: true, sendImage: false },
      encryptedAccessToken: 'encrypted-access', encryptedRefreshToken: 'encrypted-refresh',
      credentialGenerationId: generationId,
      tokenExpiresAt: new Date(Date.now() - 60_000),
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000),
    } });
    const idempotencyKey = randomUUID();

    try {
      const detail = await service.detail(tenantId, conversation.id);
      const first = await service.send(tenantId, actorUserId, conversation.id, {
        text: '  Ваше замовлення прийнято.  ', idempotencyKey,
      });
      const replay = await service.send(tenantId, actorUserId, conversation.id, {
        text: 'Ваше замовлення прийнято.', idempotencyKey,
      });

      expect(detail.replyCapability).toEqual({ enabled: true, aiDraftSendAllowed: true, reason: null });
      expect(first).toMatchObject({
        direction: 'OUTBOUND', senderId: expect.stringContaining('fictional-tiktok-business-'),
        text: 'Ваше замовлення прийнято.',
        delivery: { status: 'PENDING', attempts: 0, errorCode: null, retryAllowed: false },
      });
      expect(replay.id).toBe(first.id);
      await expect(prisma.message.count({ where: { tenantId, clientIdempotencyKey: idempotencyKey } })).resolves.toBe(1);
      expect(queue.add).toHaveBeenCalledTimes(1);
      expect(queue.add).toHaveBeenCalledWith(
        'tiktok.message.send',
        { tenantId, messageId: first.id },
        { jobId: first.id, attempts: 1, removeOnComplete: true, removeOnFail: true },
      );
      const stored = await prisma.message.findUniqueOrThrow({ where: { id: first.id } });
      expect(stored.deliveryCredentialGenerationId).toBe(generationId);

      const beforeDisabledAttempt = await prisma.message.count({ where: { conversationId: conversation.id } });
      channelGate.assertEnabled.mockRejectedValueOnce(
        new PlatformChannelDisabledError('TIKTOK_BUSINESS_MESSAGING'),
      );
      await expect(service.send(tenantId, actorUserId, conversation.id, {
        text: 'Не має бути збережено', idempotencyKey: randomUUID(),
      })).rejects.toMatchObject({ message: 'TIKTOK_CHANNEL_DISABLED' });
      await expect(prisma.message.count({ where: { conversationId: conversation.id } }))
        .resolves.toBe(beforeDisabledAttempt);

      await prisma.message.updateMany({
        where: { tenantId, conversationId: conversation.id, direction: 'INBOUND' },
        data: { sourceTimestamp: new Date(Date.now() - 49 * 60 * 60_000) },
      });
      await expect(service.detail(tenantId, conversation.id)).resolves.toMatchObject({
        replyCapability: { enabled: false, reason: 'TIKTOK_REPLY_NOT_PERMITTED' },
      });
      await expect(service.send(tenantId, actorUserId, conversation.id, {
        text: 'Запізніла відповідь', idempotencyKey: randomUUID(),
      })).rejects.toBeInstanceOf(BadRequestException);
    } finally {
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.webhookEvent.delete({ where: { id: event.id } });
      await prisma.tikTokConnection.deleteMany({ where: { tenantId } });
    }
  });

  it('explains and rejects TikTok replies without outbound capability', async () => {
    const conversation = await prisma.conversation.create({ data: {
      tenantId, channel: 'TIKTOK', externalConversationId: `fictional-inbound-only-${randomUUID()}`,
      participantId: 'fictional-tiktok-customer', lastMessageAt: new Date(),
    } });
    await prisma.tikTokConnection.create({ data: {
      tenantId, externalAccountId: `fictional-inbound-only-business-${randomUUID()}`, status: 'INBOUND_ONLY',
      capabilities: { receiveMessages: true, sendText: false, sendImage: false },
      encryptedAccessToken: 'encrypted-access', encryptedRefreshToken: 'encrypted-refresh',
      credentialGenerationId: randomUUID(), tokenExpiresAt: new Date(Date.now() + 60_000),
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000),
    } });

    try {
      await expect(service.detail(tenantId, conversation.id)).resolves.toMatchObject({
        replyCapability: { enabled: false, reason: 'TIKTOK_CAPABILITY_UNAVAILABLE' },
      });
      await expect(service.send(tenantId, actorUserId, conversation.id, {
        text: 'Вітаю', idempotencyKey: randomUUID(),
      })).rejects.toBeInstanceOf(BadRequestException);
      expect(queue.add).not.toHaveBeenCalled();
    } finally {
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.tikTokConnection.deleteMany({ where: { tenantId } });
    }
  });

  it('retries a safely rate-limited TikTok reply on the TikTok queue', async () => {
    const conversation = await prisma.conversation.create({ data: {
      tenantId, channel: 'TIKTOK', externalConversationId: `fictional-tiktok-retry-${randomUUID()}`,
      participantId: 'fictional-tiktok-customer', lastMessageAt: new Date(),
    } });
    const generationId = randomUUID();
    await prisma.tikTokConnection.create({ data: {
      tenantId, externalAccountId: `fictional-tiktok-retry-business-${randomUUID()}`, status: 'ACTIVE',
      capabilities: { receiveMessages: true, sendText: true, sendImage: false },
      encryptedAccessToken: 'encrypted-access', encryptedRefreshToken: 'encrypted-refresh',
      credentialGenerationId: generationId, tokenExpiresAt: new Date(Date.now() + 60_000),
      refreshTokenExpiresAt: new Date(Date.now() + 86_400_000),
    } });
    const inboundEvent = await prisma.webhookEvent.create({ data: {
      tenantId, provider: 'TIKTOK', externalEventId: `fictional-tiktok-retry-event-${randomUUID()}`, payload: {},
    } });
    await prisma.message.create({ data: {
      tenantId, conversationId: conversation.id, rawEventId: inboundEvent.id, channel: 'TIKTOK',
      externalMessageId: `fictional-tiktok-retry-inbound-${randomUUID()}`, direction: 'INBOUND',
      senderId: 'fictional-tiktok-customer', text: 'Повторіть відповідь', sourceTimestamp: new Date(),
    } });
    const message = await prisma.message.create({ data: {
      tenantId, conversationId: conversation.id, rawEventId: null, channel: 'TIKTOK',
      externalMessageId: `local:${randomUUID()}`, direction: 'OUTBOUND', senderId: 'fictional-business',
      text: 'Повторити', sourceTimestamp: new Date(), clientIdempotencyKey: randomUUID(),
      sentByUserId: actorUserId, deliveryStatus: 'FAILED', deliveryAttempts: 1,
      deliveryErrorCode: 'TIKTOK_RATE_LIMITED',
      deliveryCredentialGenerationId: generationId,
    } });

    try {
      channelGate.assertEnabled.mockRejectedValueOnce(
        new PlatformChannelDisabledError('TIKTOK_BUSINESS_MESSAGING'),
      );
      await expect(service.retry(tenantId, actorUserId, conversation.id, message.id))
        .rejects.toMatchObject({ message: 'TIKTOK_CHANNEL_DISABLED' });
      await expect(prisma.message.findUniqueOrThrow({ where: { id: message.id } }))
        .resolves.toMatchObject({ deliveryStatus: 'FAILED', deliveryErrorCode: 'TIKTOK_RATE_LIMITED' });

      const result = await service.retry(tenantId, actorUserId, conversation.id, message.id);
      expect(result.delivery).toEqual({ status: 'PENDING', attempts: 1, errorCode: null, retryAllowed: false });
      expect(queue.add).toHaveBeenCalledWith(
        'tiktok.message.send',
        { tenantId, messageId: message.id },
        { jobId: message.id, attempts: 1, removeOnComplete: true, removeOnFail: true },
      );
    } finally {
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.webhookEvent.delete({ where: { id: inboundEvent.id } });
      await prisma.tikTokConnection.deleteMany({ where: { tenantId } });
    }
  });

  it('keeps an accepted reply durable when queue wake-up fails', async () => {
    queue.add.mockRejectedValueOnce(new Error('redis-details-that-must-not-leak'));
    const idempotencyKey = randomUUID();

    const sent = await service.send(tenantId, actorUserId, newestId, {
      text: 'Відповідь збережена',
      idempotencyKey,
    });

    expect(sent.delivery?.status).toBe('PENDING');
    await expect(prisma.message.findFirst({
      where: { tenantId, clientIdempotencyKey: idempotencyKey },
    })).resolves.toMatchObject({ id: sent.id, deliveryStatus: 'PENDING' });
  });

  it('does not expose a foreign conversation through send', async () => {
    const foreign = await prisma.conversation.findFirstOrThrow({
      where: { tenantId: otherTenantId },
    });

    await expect(service.send(tenantId, actorUserId, foreign.id, {
      text: 'Вітаю',
      idempotencyKey: randomUUID(),
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('queues AI recognition for the latest inbound text when a manager creates an order manually', async () => {
    const latest = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND', text: { not: null } },
      orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }],
    });

    const result = await service.createOrder(tenantId, newestId);

    expect(result).toEqual({ orderId: null, queued: true });
    expect(queue.add).toHaveBeenCalledWith(
      'instagram.order.create',
      { tenantId, triggerMessageId: latest.id },
      { jobId: `manual-order-${latest.id}`, attempts: 1, removeOnComplete: true, removeOnFail: true },
    );
  });

  it('returns the existing latest order without queueing a duplicate recognition', async () => {
    const latest = await prisma.message.findFirstOrThrow({
      where: { tenantId, conversationId: newestId, direction: 'INBOUND', text: { not: null } },
      orderBy: [{ sourceTimestamp: 'desc' }, { id: 'desc' }],
    });
    const existing = await prisma.order.create({
      data: {
        tenantId, conversationId: newestId, triggerMessageId: latest.id,
        status: 'AI_PROCESSING', promptVersion: 'instagram-order-v1',
      },
    });

    try {
      await expect(service.orderState(tenantId, newestId)).resolves.toEqual({
        order: { id: existing.id, status: 'AI_PROCESSING' },
      });
      await expect(service.createOrder(tenantId, newestId)).resolves.toEqual({
        orderId: existing.id, queued: false,
      });
      expect(queue.add).not.toHaveBeenCalled();
    } finally {
      await prisma.order.delete({ where: { id: existing.id } });
    }
  });

  it('keeps an order visible when Instagram appends an attachment-only message', async () => {
    const sourceEvent = await prisma.webhookEvent.findFirstOrThrow({
      where: { tenantId, externalEventId: 'seed-a' },
    });
    const trigger = await prisma.message.create({ data: {
      tenantId,
      conversationId: newestId,
      rawEventId: sourceEvent.id,
      channel: 'INSTAGRAM',
      externalMessageId: `fictional-order-trigger-${randomUUID()}`,
      direction: 'INBOUND',
      senderId: 'fictional-customer',
      text: 'Хочу замовити тестовий товар',
      sourceTimestamp: new Date(Date.now() + 1_000),
    } });
    const existing = await prisma.order.create({ data: {
      tenantId,
      conversationId: newestId,
      triggerMessageId: trigger.id,
      status: 'NEEDS_REVIEW',
      promptVersion: 'instagram-order-v1',
    } });
    const attachmentOnly = await prisma.message.create({ data: {
      tenantId,
      conversationId: newestId,
      rawEventId: sourceEvent.id,
      channel: 'INSTAGRAM',
      externalMessageId: `fictional-order-attachment-${randomUUID()}`,
      direction: 'INBOUND',
      senderId: 'fictional-customer',
      text: null,
      sourceTimestamp: new Date(Date.now() + 2_000),
    } });

    try {
      await expect(service.orderState(tenantId, newestId)).resolves.toEqual({
        order: { id: existing.id, status: 'NEEDS_REVIEW' },
      });
      await expect(service.createOrder(tenantId, newestId)).resolves.toEqual({
        orderId: existing.id,
        queued: false,
      });
      expect(queue.add).not.toHaveBeenCalled();
    } finally {
      await prisma.order.delete({ where: { id: existing.id } });
      await prisma.message.deleteMany({ where: { id: { in: [trigger.id, attachmentOnly.id] } } });
    }
  });

  it('anchors manual recognition to the latest inbound text instead of an attachment-only message', async () => {
    const sourceEvent = await prisma.webhookEvent.findFirstOrThrow({
      where: { tenantId, externalEventId: 'seed-a' },
    });
    const trigger = await prisma.message.create({ data: {
      tenantId,
      conversationId: newestId,
      rawEventId: sourceEvent.id,
      channel: 'INSTAGRAM',
      externalMessageId: `fictional-manual-trigger-${randomUUID()}`,
      direction: 'INBOUND',
      senderId: 'fictional-customer',
      text: 'Оформіть тестове замовлення',
      sourceTimestamp: new Date(Date.now() + 3_000),
    } });
    const attachmentOnly = await prisma.message.create({ data: {
      tenantId,
      conversationId: newestId,
      rawEventId: sourceEvent.id,
      channel: 'INSTAGRAM',
      externalMessageId: `fictional-manual-attachment-${randomUUID()}`,
      direction: 'INBOUND',
      senderId: 'fictional-customer',
      text: null,
      sourceTimestamp: new Date(Date.now() + 4_000),
    } });

    try {
      await expect(service.createOrder(tenantId, newestId)).resolves.toEqual({ orderId: null, queued: true });
      expect(queue.add).toHaveBeenCalledWith(
        'instagram.order.create',
        { tenantId, triggerMessageId: trigger.id },
        { jobId: `manual-order-${trigger.id}`, attempts: 1, removeOnComplete: true, removeOnFail: true },
      );
    } finally {
      await prisma.message.deleteMany({ where: { id: { in: [trigger.id, attachmentOnly.id] } } });
    }
  });

  it('blocks replies when the tenant Instagram connection requires authorization', async () => {
    await prisma.instagramConnection.update({
      where: { tenantId },
      data: { status: 'REAUTH_REQUIRED' },
    });
    try {
      await expect(service.send(tenantId, actorUserId, newestId, {
        text: 'Вітаю',
        idempotencyKey: randomUUID(),
      })).rejects.toBeInstanceOf(BadRequestException);
      expect(queue.add).not.toHaveBeenCalled();
    } finally {
      await prisma.instagramConnection.update({
        where: { tenantId },
        data: { status: 'ACTIVE' },
      });
    }
  });

  it('keeps a human-agent reply manual and rejects AI drafts after the standard 24-hour window', async () => {
    const event = await prisma.webhookEvent.create({ data: {
      tenantId, provider: 'META', externalEventId: `fictional-human-agent-${randomUUID()}`, payload: {},
    } });
    const conversation = await prisma.conversation.create({ data: {
      tenantId, channel: 'INSTAGRAM', externalConversationId: `fictional-human-agent-${randomUUID()}`,
      participantId: 'fictional-human-agent-customer', lastMessageAt: new Date(Date.now() - 2 * 86_400_000),
    } });
    const anchor = await prisma.message.create({ data: {
      tenantId, conversationId: conversation.id, rawEventId: event.id, channel: 'INSTAGRAM',
      externalMessageId: `fictional-human-agent-message-${randomUUID()}`, direction: 'INBOUND',
      senderId: 'fictional-human-agent-customer', text: 'Old question',
      sourceTimestamp: new Date(Date.now() - 2 * 86_400_000),
    } });
    const draft = await prisma.aiReplyDraft.create({ data: {
      tenantId, conversationId: conversation.id, anchorMessageId: anchor.id,
      createdByUserId: actorUserId, idempotencyKey: randomUUID(), status: 'READY', sourceSnapshot: [],
    } });
    try {
      const detail = await service.detail(tenantId, conversation.id);
      expect(detail.replyCapability).toMatchObject({ enabled: true, reason: null, aiDraftSendAllowed: false });
      await expect(service.send(tenantId, actorUserId, conversation.id, {
        text: 'Draft response', idempotencyKey: randomUUID(), draftId: draft.id,
      })).rejects.toBeInstanceOf(ConflictException);
      const manual = await service.send(tenantId, actorUserId, conversation.id, {
        text: 'Manual response', idempotencyKey: randomUUID(),
      });
      expect(manual.text).toBe('Manual response');
    } finally {
      await prisma.aiReplyDraft.delete({ where: { id: draft.id } });
      await prisma.message.deleteMany({ where: { conversationId: conversation.id } });
      await prisma.conversation.delete({ where: { id: conversation.id } });
      await prisma.webhookEvent.delete({ where: { id: event.id } });
    }
  });

  it('disables and rejects replies when the customer has not written for more than 7 days', async () => {
    const staleConversation = await prisma.conversation.create({
      data: {
        tenantId,
        channel: 'INSTAGRAM',
        externalConversationId: 'stale-customer',
        participantId: 'stale-customer',
        lastMessageAt: new Date(Date.now() - (8 * 24 * 60 * 60 * 1_000)),
      },
    });
    const staleEvent = await prisma.webhookEvent.create({
      data: { tenantId, provider: 'META', externalEventId: `stale-${randomUUID()}`, payload: {} },
    });
    await prisma.message.create({
      data: {
        tenantId,
        conversationId: staleConversation.id,
        rawEventId: staleEvent.id,
        channel: 'INSTAGRAM',
        externalMessageId: 'stale-inbound-message',
        direction: 'INBOUND',
        senderId: 'stale-customer',
        text: 'Давнє повідомлення',
        sourceTimestamp: new Date(Date.now() - (8 * 24 * 60 * 60 * 1_000)),
      },
    });

    const detail = await service.detail(tenantId, staleConversation.id);
    expect(detail.replyCapability).toEqual({ enabled: false, aiDraftSendAllowed: false, reason: 'REPLY_WINDOW_EXPIRED' });
    await expect(service.send(tenantId, actorUserId, staleConversation.id, {
      text: 'Вітаю',
      idempotencyKey: randomUUID(),
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('limits accepted replies to 30 per manager and tenant in a rolling minute', async () => {
    await prisma.message.deleteMany({
      where: { tenantId, sentByUserId: actorUserId, direction: 'OUTBOUND' },
    });
    const now = new Date();
    await prisma.message.createMany({
      data: Array.from({ length: 30 }, (_, index) => ({
        tenantId,
        conversationId: newestId,
        rawEventId: null,
        channel: 'INSTAGRAM',
        externalMessageId: `local:${randomUUID()}`,
        direction: 'OUTBOUND',
        senderId: 'instagram-shop-account',
        text: `Reply ${index}`,
        sourceTimestamp: now,
        clientIdempotencyKey: randomUUID(),
        sentByUserId: actorUserId,
        deliveryStatus: 'PENDING' as const,
        nextDeliveryAttemptAt: now,
      })),
    });

    await expect(service.send(tenantId, actorUserId, newestId, {
      text: 'Вітаю',
      idempotencyKey: randomUUID(),
    })).rejects.toMatchObject({ status: 429 });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('retries only a safely retryable rate-limited reply', async () => {
    await prisma.message.deleteMany({
      where: { tenantId, sentByUserId: actorUserId, direction: 'OUTBOUND' },
    });
    const retryable = await prisma.message.create({
      data: {
        tenantId,
        conversationId: newestId,
        rawEventId: null,
        channel: 'INSTAGRAM',
        externalMessageId: `local:${randomUUID()}`,
        direction: 'OUTBOUND',
        senderId: 'instagram-shop-account',
        text: 'Повторити',
        sourceTimestamp: new Date(),
        clientIdempotencyKey: randomUUID(),
        sentByUserId: actorUserId,
        deliveryStatus: 'FAILED',
        deliveryAttempts: 1,
        deliveryErrorCode: 'INSTAGRAM_RATE_LIMITED',
      },
    });

    const result = await service.retry(tenantId, actorUserId, newestId, retryable.id);

    expect(result.delivery).toEqual({
      status: 'PENDING', attempts: 1, errorCode: null, retryAllowed: false,
    });
    expect(queue.add).toHaveBeenCalledWith(
      'instagram.message.send',
      { tenantId, messageId: retryable.id },
      { jobId: retryable.id, attempts: 1, removeOnComplete: true, removeOnFail: true },
    );

    await expect(service.retry(tenantId, actorUserId, newestId, retryable.id))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});

function migrationOrderKey(name: string): string {
  return name === '20260828_meta_instagram_oauth' ? '20260828000000_meta_instagram_oauth' : name;
}
