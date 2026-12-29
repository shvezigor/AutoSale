import { readdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPrismaClient } from './client.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { configureRuntimeDatabaseRoles } from './runtime-database-roles.js';
import { withTenantTransaction } from './tenant-transaction.js';

const apiPassword = 'fictional-api-password-32-characters';
const workerPassword = 'fictional-worker-password-32-chars';
const backupPassword = 'fictional-backup-password-32-chars';
const tenantA = '11111111-1111-4111-8111-111111111111';
const tenantB = '22222222-2222-4222-8222-222222222222';
const userA = '33333333-3333-4333-8333-333333333333';
const userB = '44444444-4444-4444-8444-444444444444';
const sessionA = '55555555-5555-4555-8555-555555555555';
const platformAdmin = '66666666-6666-4666-8666-666666666666';

describe('membership, invitation and session row-level security', () => {
  let container: StartedPostgreSqlContainer;
  let adminPool: pg.Pool;
  let admin: PrismaClient;
  let api: PrismaClient;
  let worker: PrismaClient;

  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:17.6-alpine').start();
    adminPool = new pg.Pool({ connectionString: container.getConnectionUri() });
    await applyMigrations(adminPool);
    admin = createPrismaClient(container.getConnectionUri());
    await seed(admin);
    await configureRuntimeDatabaseRoles(container.getConnectionUri(), { apiPassword, workerPassword, backupPassword });
    api = createPrismaClient(runtimeUrl(container.getConnectionUri(), 'autosale_api', apiPassword));
    worker = createPrismaClient(runtimeUrl(container.getConnectionUri(), 'autosale_worker', workerPassword));
  }, 60_000);

  afterAll(async () => {
    await api?.$disconnect();
    await worker?.$disconnect();
    await admin?.$disconnect();
    await adminPool?.end();
    await container?.stop();
  });

  it('fails closed without tenant context and exposes only the selected tenant records', async () => {
    for (const client of [api, worker]) {
      await expect(client.tenantMembership.findMany()).resolves.toEqual([]);
      await expect(client.tenantInvitation.findMany()).resolves.toEqual([]);
      await expect(client.session.findMany()).resolves.toEqual([]);
    }

    await expect(withTenantTransaction(api, tenantA, async (tx) => ({
      memberships: await tx.tenantMembership.count(),
      invitations: await tx.tenantInvitation.count(),
      sessions: await tx.session.count(),
    }))).resolves.toEqual({ memberships: 1, invitations: 1, sessions: 1 });
  });

  it('rejects cross-tenant membership, invitation and session writes', async () => {
    await expect(withTenantTransaction(api, tenantA, (tx) => tx.tenantMembership.updateMany({
      where: { tenantId: tenantB }, data: { status: 'BLOCKED' },
    }))).resolves.toEqual({ count: 0 });
    await expect(withTenantTransaction(api, tenantA, (tx) => tx.tenantInvitation.updateMany({
      where: { tenantId: tenantB }, data: { revokedAt: new Date() },
    }))).resolves.toEqual({ count: 0 });
    await expect(withTenantTransaction(api, tenantA, (tx) => tx.session.updateMany({
      where: { tenantId: tenantB }, data: { revokedAt: new Date() },
    }))).resolves.toEqual({ count: 0 });
  });

  it('allows only the API role to resolve authentication routing authority', async () => {
    await expect(api.$queryRaw`
      SELECT tenant_id, membership_role FROM public.api_active_membership_for_user(${userA}::uuid)
    `).resolves.toEqual([{ tenant_id: tenantA, membership_role: 'OWNER' }]);
    await expect(api.$queryRaw`
      SELECT tenant_id, invitation_id FROM public.api_invitation_authority(${'invitation-hash-a'}, ${new Date('2026-10-01T12:00:00Z')})
    `).resolves.toEqual([{ tenant_id: tenantA, invitation_id: expect.any(String) }]);

    await expect(worker.$queryRaw`
      SELECT * FROM public.api_active_membership_for_user(${userA}::uuid)
    `).rejects.toMatchObject({ code: 'P2010' });
    await expect(worker.$queryRaw`
      SELECT * FROM public.api_invitation_authority(${'invitation-hash-a'}, ${new Date('2026-10-01T12:00:00Z')})
    `).rejects.toMatchObject({ code: 'P2010' });
  });

  it('summarizes only tenant visits and successful user actions for the API', async () => {
    const at = new Date('2026-10-01T09:01:00.000Z');
    await admin.securityAuditLog.createMany({ data: [
      { tenantId: tenantA, userId: userA, actor: 'USER', action: 'PROFILE_UPDATED', result: 'SUCCESS', metadata: {}, createdAt: at },
      { tenantId: tenantA, userId: userA, actor: 'SYSTEM', action: 'PROFILE_UPDATED', result: 'SUCCESS', metadata: {}, createdAt: new Date(at.getTime()+1000) },
      { tenantId: tenantA, userId: userA, actor: 'USER', action: 'INSTAGRAM_CONNECTED', result: 'FAILURE', metadata: {}, createdAt: at },
    ] });
    const rows = await api.$queryRaw<Array<{ tenant_id: string; last_login_at: Date; last_seen_at: Date; last_profile_at: Date | null }>>`
      SELECT * FROM public.platform_tenant_activity()
    `;
    expect(rows.find(row => row.tenant_id === tenantA)).toEqual({
      tenant_id: tenantA, last_login_at: expect.any(Date), last_seen_at: expect.any(Date),
      last_profile_at: at, last_connection_at: null, last_catalogue_at: null,
    });
    expect(rows.find(row => row.tenant_id === tenantB)?.last_profile_at).toBeNull();
    await expect(worker.$queryRaw`SELECT * FROM public.platform_tenant_activity()`).rejects.toMatchObject({ code: 'P2010' });
  });

  it('does not rewrite a fresh session but touches it after the activity interval', async () => {
    const definition = await adminPool.query<{ definition: string }>(
      "SELECT pg_get_functiondef('public.api_resolve_session(text,timestamp with time zone)'::regprocedure) AS definition",
    );
    expect(definition.rows[0]?.definition).toContain('CROSS JOIN');
    const now = new Date();
    const readVersion = async () => {
      const result = await adminPool.query<{ version: string; last_seen_utc: Date }>(
        "SELECT xmin::text AS version, last_seen_at AT TIME ZONE 'UTC' AS last_seen_utc FROM public.sessions WHERE token_hash = $1",
        ['session-hash-a'],
      );
      return result.rows[0];
    };

    const before = await readVersion();
    const resolved = await api.$queryRaw<Array<{ user_id: string }>>`
      SELECT user_id FROM public.api_resolve_session(${'session-hash-a'}, ${now})
    `;
    expect(resolved).toEqual([{ user_id: userA }]);
    expect((await readVersion())?.version).toBe(before?.version);

    const stale = new Date(now.getTime() - 20 * 60 * 1_000);
    await adminPool.query(
      "UPDATE public.sessions SET last_seen_at = $1::timestamptz AT TIME ZONE 'UTC' WHERE token_hash = $2",
      [stale, 'session-hash-a'],
    );
    const staleRow = await readVersion();
    expect(staleRow?.last_seen_utc.getTime()).toBe(stale.getTime());
    const staleVersion = staleRow?.version;
    expect(await api.$queryRaw`SELECT user_id FROM public.api_resolve_session(${'session-hash-a'}, ${now})`).toEqual([{ user_id: userA }]);
    const touched = await readVersion();
    expect(touched?.version).not.toBe(staleVersion);
    expect(touched?.last_seen_utc.getTime()).toBe(now.getTime());
  });

  it('issues, resolves and revokes sessions only through API authority functions', async () => {
    const issued = await api.$queryRaw<Array<{ session_id: string }>>`
      SELECT session_id FROM public.api_issue_session(
        ${sessionA}::uuid, ${userA}::uuid, ${tenantA}::uuid, ${'new-token-hash'},
        ${new Date('2026-11-01T00:00:00Z')}, ${'127.0.0.1'}, ${'fictional-agent'}
      )
    `;
    expect(issued).toEqual([{ session_id: sessionA }]);

    await expect(api.$queryRaw`
      SELECT session_id, user_id, tenant_id, membership_role
      FROM public.api_resolve_session(${'new-token-hash'}, ${new Date('2026-10-01T12:00:00Z')})
    `).resolves.toEqual([{ session_id: sessionA, user_id: userA, tenant_id: tenantA, membership_role: 'OWNER' }]);
    await expect(api.$queryRaw`
      SELECT revoked_count FROM public.api_revoke_sessions(${userA}::uuid, ${sessionA}::uuid, NULL::uuid, ${new Date('2026-10-01T12:01:00Z')})
    `).resolves.toEqual([{ revoked_count: 1 }]);
    await expect(api.$queryRaw`
      SELECT revoked_count FROM public.api_revoke_session(${sessionA}::uuid, ${new Date('2026-10-01T12:01:30Z')})
    `).resolves.toEqual([{ revoked_count: 1 }]);
    await expect(api.$queryRaw`
      SELECT * FROM public.api_resolve_session(${'new-token-hash'}, ${new Date('2026-10-01T12:02:00Z')})
    `).resolves.toEqual([]);

    await expect(worker.$queryRaw`
      SELECT * FROM public.api_resolve_session(${'session-hash-a'}, ${new Date('2026-10-01T12:00:00Z')})
    `).rejects.toMatchObject({ code: 'P2010' });
  });

  it('refuses an unbounded session revocation request', async () => {
    await expect(api.$queryRaw`
      SELECT revoked_count FROM public.api_revoke_sessions(
        NULL::uuid, NULL::uuid, NULL::uuid, ${new Date('2026-10-01T12:00:00Z')}
      )
    `).resolves.toEqual([{ revoked_count: 0 }]);
  });

  it('allows tenantless sessions only for an active platform administrator', async () => {
    await expect(api.$queryRaw`
      SELECT session_id FROM public.api_issue_session(
        ${'77777777-7777-4777-8777-777777777777'}::uuid, ${userA}::uuid, NULL::uuid,
        ${'regular-tenantless-hash'}, ${new Date('2026-11-01T00:00:00Z')}, NULL, NULL
      )
    `).resolves.toEqual([]);
    await expect(api.$queryRaw`
      SELECT session_id FROM public.api_issue_session(
        ${'88888888-8888-4888-8888-888888888888'}::uuid, ${platformAdmin}::uuid, NULL::uuid,
        ${'admin-tenantless-hash'}, ${new Date('2026-11-01T00:00:00Z')}, NULL, NULL
      )
    `).resolves.toEqual([{ session_id: '88888888-8888-4888-8888-888888888888' }]);
  });

  it('refuses a concurrent session issued after the account starts deleting', async () => {
    const userId = await seedErasureUser(admin);
    const sessionId = randomUUID();
    const blocker = await adminPool.connect();
    const issuer = new pg.Client({ connectionString: runtimeUrl(container.getConnectionUri(), 'autosale_api', apiPassword) });
    try {
      await issuer.connect();
      const issuerPid = (await issuer.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      await blocker.query('BEGIN');
      await blocker.query(`UPDATE users SET status = 'DELETING' WHERE id = $1`, [userId]);

      const issued = issuer.query<{ session_id: string }>(
        `SELECT session_id FROM public.api_issue_session($1::uuid, $2::uuid, $3::uuid, $4, $5, NULL, NULL)`,
        [sessionId, userId, tenantA, `erasure-late-${sessionId}`, new Date('2099-01-01T00:00:00Z')],
      );
      await waitForDatabaseLock(adminPool, issuerPid);
      await blocker.query('COMMIT');

      expect((await issued).rows).toEqual([]);
      expect(await admin.session.count({ where: { id: sessionId } })).toBe(0);
    } finally {
      await blocker.query('ROLLBACK').catch(() => undefined);
      blocker.release();
      await issuer.end();
    }
  });

  it('revokes a session that wins the race before the account starts deleting', async () => {
    const userId = await seedErasureUser(admin);
    const sessionId = randomUUID();
    const issuer = new pg.Client({ connectionString: runtimeUrl(container.getConnectionUri(), 'autosale_api', apiPassword) });
    const eraser = await adminPool.connect();
    try {
      await issuer.connect();
      await issuer.query('BEGIN');
      const issued = await issuer.query<{ session_id: string }>(
        `SELECT session_id FROM public.api_issue_session($1::uuid, $2::uuid, $3::uuid, $4, $5, NULL, NULL)`,
        [sessionId, userId, tenantA, `erasure-early-${sessionId}`, new Date('2099-01-01T00:00:00Z')],
      );
      expect(issued.rows).toEqual([{ session_id: sessionId }]);

      const eraserPid = (await eraser.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
      await eraser.query('BEGIN');
      const transitioned = eraser.query(`UPDATE users SET status = 'DELETING' WHERE id = $1`, [userId]);
      await waitForDatabaseLock(adminPool, eraserPid);
      await issuer.query('COMMIT');
      await transitioned;
      await eraser.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
      await eraser.query('COMMIT');

      const session = await admin.session.findUniqueOrThrow({ where: { id: sessionId } });
      expect(session.revokedAt).not.toBeNull();
      await expect(api.$queryRaw`
        SELECT * FROM public.api_resolve_session(${`erasure-early-${sessionId}`}, ${new Date()})
      `).resolves.toEqual([]);
    } finally {
      await issuer.query('ROLLBACK').catch(() => undefined);
      await eraser.query('ROLLBACK').catch(() => undefined);
      await issuer.end();
      eraser.release();
    }
  });
});

async function seedErasureUser(prisma: PrismaClient): Promise<string> {
  const userId = randomUUID();
  await prisma.user.create({ data: {
    id: userId, email: `${userId}@example.invalid`, name: 'Fictional Erasure Test',
    status: 'ACTIVE', emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
  } });
  await prisma.tenantMembership.create({ data: { tenantId: tenantA, userId, role: 'OWNER', status: 'ACTIVE' } });
  return userId;
}

async function waitForDatabaseLock(pool: pg.Pool, pid: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const result = await pool.query<{ wait_event_type: string | null }>(
      'SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1', [pid],
    );
    if (result.rows[0]?.wait_event_type === 'Lock') return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('Expected concurrent transaction to wait on the user row lock');
}

async function seed(prisma: PrismaClient): Promise<void> {
  for (const [tenantId, userId, suffix] of [[tenantA, userA, 'a'], [tenantB, userB, 'b']] as const) {
    await prisma.tenant.create({ data: { id: tenantId, key: `fictional-${suffix}`, name: `Fictional ${suffix}` } });
    await prisma.user.create({ data: {
      id: userId, email: `${suffix}@example.invalid`, name: `Fictional ${suffix}`,
      status: 'ACTIVE', emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
    } });
    await prisma.tenantMembership.create({ data: { tenantId, userId, role: 'OWNER', status: 'ACTIVE' } });
    await prisma.tenantInvitation.create({ data: {
      tenantId, invitedById: userId, email: `manager-${suffix}@example.invalid`,
      tokenHash: `invitation-hash-${suffix}`, expiresAt: new Date('2099-01-01T00:00:00Z'),
    } });
    await prisma.session.create({ data: {
      userId, tenantId, tokenHash: `session-hash-${suffix}`, expiresAt: new Date('2099-01-01T00:00:00Z'),
    } });
  }
  await prisma.user.create({ data: {
    id: platformAdmin, email: 'admin@example.invalid', name: 'Fictional Admin',
    platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', emailVerifiedAt: new Date('2026-01-01T00:00:00Z'),
  } });
}

async function applyMigrations(pool: pg.Pool): Promise<void> {
  const directory = resolve(fileURLToPath(new URL('../prisma/migrations', import.meta.url)));
  const migrations = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const migration of migrations) {
    await pool.query(await readFile(resolve(directory, migration, 'migration.sql'), 'utf8'));
  }
}

function runtimeUrl(connectionString: string, user: string, password: string): string {
  const url = new URL(connectionString);
  url.username = user;
  url.password = password;
  return url.toString();
}
