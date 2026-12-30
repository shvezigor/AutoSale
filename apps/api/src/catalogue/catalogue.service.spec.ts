import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { CatalogueService } from './catalogue.service.js';

vi.mock('@autosale/database', async (importOriginal) => ({
  ...await importOriginal<typeof import('@autosale/database')>(),
  withTenantTransaction: async <T>(prisma: unknown, _tenantId: string, operation: (transaction: unknown) => Promise<T>) => operation(prisma),
}));

const product = {
  id: '11111111-1111-4111-8111-111111111111',
  sku: 'LUNA-01',
  name: 'Luna',
  description: null,
  price: null,
  currency: null,
  stockQuantity: null,
  category: null,
  brand: null,
  aliases: [],
  color: null,
  size: null,
  imageUrls: [],
  attributes: {},
  active: true,
  sourceId: null,
  sourceRowKey: null,
  sourceUpdatedAt: null,
  createdAt: new Date('2026-08-31T10:00:00.000Z'),
  updatedAt: new Date('2026-08-31T10:00:00.000Z'),
};

describe('CatalogueService', () => {
  it('checks photo membership before storage access and refuses URLs copied between products', async () => {
    const url = 'https://example.com/api/catalogue/photos/' + product.id;
    const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(product);
    const photos = { url: () => url, read: vi.fn() };
    const service = new CatalogueService({ product: { findFirst } } as never, photos as never);
    await expect(service.photo('tenant-b', product.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-b', imageUrls: { array_contains: [url] } },
    }));
    expect(photos.read).not.toHaveBeenCalled();
    await expect(service.update('tenant-b', product.id, { imageUrls: [url] })).rejects.toMatchObject({ status: 400 });
  });

  it('interleaves uploads and existing photos without deleting or reuploading retained files', async () => {
    const kept = 'https://example.com/api/catalogue/photos/' + product.id;
    const order = ['first', kept, 'second', 'https://example.com/external.jpg'];
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const findFirst = vi.fn().mockResolvedValueOnce({ ...product, imageUrls: [kept] }).mockResolvedValueOnce({ ...product, imageUrls: order });
    const photos = {
      remove: vi.fn(),
      save: vi.fn(async (_tenant, _files, commit) => commit(['first', 'second'])),
    };
    const service = new CatalogueService({ product: { findFirst, updateMany } } as never, photos as never);
    const file = (position: number) => ({ buffer: Buffer.alloc(1), mimetype: 'image/png', position });
    const input = { imageUrls: [kept, 'https://example.com/external.jpg'] };
    for (const positions of [[1, 1], [2, 1], [0, 4]]) {
      await expect(service.update('tenant-a', product.id, input, positions.map(file))).rejects.toMatchObject({ status: 400 });
    }
    expect(photos.save).not.toHaveBeenCalled();
    await service.update('tenant-a', product.id, input, [file(0), file(2)]);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ imageUrls: order }) }));
    expect(photos.remove).not.toHaveBeenCalled();
  });

  it('never returns another tenant product', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);
    const service = new CatalogueService({ product: { findMany, count } } as never);

    await service.list('tenant-a', { search: 'Luna', page: 1, pageSize: 25 });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-a' }),
    }));
  });

  it('sorts nullable stock server-side with a stable product id tie-breaker', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new CatalogueService({ product: { findMany, count: vi.fn().mockResolvedValue(0) } } as never);
    await service.list('tenant-a', { page: 1, pageSize: 25, sort: 'stock', direction: 'desc' });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [{ stockQuantity: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
    }));
  });

  it('normalizes a SKU before creating a product', async () => {
    const create = vi.fn().mockResolvedValue(product);
    const service = new CatalogueService({ product: { create } } as never);

    await service.create('tenant-a', { sku: ' luna-01 ', name: 'Luna', aliases: [] });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId: 'tenant-a', sku: 'LUNA-01' }),
    }));
  });

  it('does not create a product while tenant business mutations are frozen', async () => {
    const create = vi.fn();
    const service = new CatalogueService({
      $queryRaw: vi.fn().mockResolvedValue([{ available: true }]),
      tenantLifecycleRequest: { findFirst: vi.fn().mockResolvedValue({ id: 'freeze-1' }) },
      product: { create },
    } as never);

    await expect(service.create('tenant-a', { sku: 'LUNA-01', name: 'Luna' }))
      .rejects.toThrow('TENANT_LIFECYCLE_FROZEN');
    expect(create).not.toHaveBeenCalled();
  });

  it('maps a duplicate tenant SKU to a conflict response', async () => {
    const create = vi.fn().mockRejectedValue({ code: 'P2002' });
    const service = new CatalogueService({ product: { create } } as never);

    await expect(service.create('tenant-a', { sku: 'LUNA-01', name: 'Luna', aliases: [] }))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects duplicate aliases before creating a product', async () => {
    const create = vi.fn();
    const service = new CatalogueService({ product: { create } } as never);

    await expect(service.create('tenant-a', { sku: 'LUNA-01', name: 'Luna', aliases: ['Moon', ' Moon '] }))
      .rejects.toBeInstanceOf(ConflictException);

    expect(create).not.toHaveBeenCalled();
  });

  it('does not update a product outside the authenticated tenant', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const findFirst = vi.fn();
    const service = new CatalogueService({ product: { updateMany, findFirst } } as never);

    await expect(service.update('tenant-b', product.id, { name: 'Other' })).rejects.toBeInstanceOf(NotFoundException);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: product.id, tenantId: 'tenant-b' } }));
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('clears only the authenticated tenant catalogue and writes an audit event', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 14 });
    const auditCreate = vi.fn().mockResolvedValue({});
    const service = new CatalogueService({ product: { deleteMany }, securityAuditLog: { create: auditCreate } } as never);

    await expect(service.clear('tenant-a', 'user-a')).resolves.toEqual({ deleted: 14 });

    expect(deleteMany).toHaveBeenCalledWith({ where: { tenantId: 'tenant-a' } });
    expect(auditCreate).toHaveBeenCalledWith({ data: expect.objectContaining({
      tenantId: 'tenant-a', userId: 'user-a', actor: 'USER', action: 'CATALOGUE_CLEARED', result: 'SUCCESS', metadata: { deleted: 14 },
    }) });
  });
});
