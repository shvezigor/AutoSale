import { MAX_PRODUCT_PHOTOS, productPhotoId, type CatalogueProduct } from '@autosale/contracts';
import { invalidPhotos, type PhotoUpload, type ProductPhotos } from './product-photos.js';
import { assertTenantAcceptingMutations, Prisma, type PrismaClient, withTenantTransaction } from '@autosale/database';
import { ConflictException, NotFoundException } from '@nestjs/common';

export type CatalogueListQuery = {
  search?: string | undefined;
  page: number;
  pageSize: number;
  sort?: 'sku' | 'name' | 'price' | 'stock' | 'status';
  direction?: 'asc' | 'desc';
};

export type CatalogueProductCreate = {
  sku: string;
  name: string;
  description?: string | null | undefined;
  price?: number | null | undefined;
  currency?: string | null | undefined;
  stockQuantity?: number | null | undefined;
  category?: string | null | undefined;
  brand?: string | null | undefined;
  aliases?: string[] | undefined;
  color?: string | null | undefined;
  size?: string | null | undefined;
  imageUrls?: string[] | undefined;
  attributes?: Record<string, unknown> | undefined;
  active?: boolean | undefined;
};

export type CatalogueProductUpdate = Partial<CatalogueProductCreate>;

export class CatalogueService {
  constructor(private readonly prisma: PrismaClient, private readonly photos?: ProductPhotos) {}

  async list(tenantId: string, query: CatalogueListQuery): Promise<{ items: CatalogueProduct[]; page: number; pageSize: number; total: number }> {
    const search = query.search?.trim();
    const where: Prisma.ProductWhereInput = {
      tenantId,
      ...(search ? {
        OR: [
          { sku: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
          { aliases: { array_contains: [search] } },
        ],
      } : {}),
    };
    const [rows, total] = await withTenantTransaction(this.prisma, tenantId, (transaction) => Promise.all([
      transaction.product.findMany({
        where,
        orderBy: catalogueOrderBy(query.sort ?? 'name', query.direction ?? 'asc'),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: productSelect,
      }),
      transaction.product.count({ where }),
    ]));
    return { items: rows.map(mapProduct), page: query.page, pageSize: query.pageSize, total };
  }

  async photo(tenantId: string, id: string, thumbnail = false) {
    if (!this.photos) throw new NotFoundException();
    const url = this.photos.url(id);
    const linked = await withTenantTransaction(this.prisma, tenantId, tx => tx.product.findFirst({
      where: { tenantId, imageUrls: { array_contains: [url] } }, select: { id: true },
    }));
    if (!linked) throw new NotFoundException();
    return this.photos.read(tenantId, id, thumbnail);
  }

  create(tenantId: string, input: CatalogueProductCreate, files: PhotoUpload[] = []) {
    return this.save(tenantId, null, input, files);
  }

  update(tenantId: string, id: string, input: CatalogueProductUpdate, files: PhotoUpload[] = []) {
    return this.save(tenantId, id, input, files);
  }

  private async save(tenantId: string, id: string | null, input: CatalogueProductUpdate, files: PhotoUpload[]): Promise<CatalogueProduct> {
    if (files.length && (!this.photos || (id !== null && !input.imageUrls) || (input.imageUrls?.length ?? 0) + files.length > MAX_PRODUCT_PHOTOS)) {
      throw invalidPhotos();
    }
    if (files.length) {
      // Files arrive in display order. Each insertion must be possible without gaps or collisions.
      const retained = input.imageUrls?.length ?? 0;
      let last = -1;
      for (const [i, file] of files.entries()) {
        const position = file.position ?? retained + i;
        if (position <= last || position > retained + i) throw invalidPhotos();
        last = position;
      }
      await withTenantTransaction(this.prisma, tenantId, tx => assertTenantAcceptingMutations(tx, tenantId, 'CATALOGUE'));
    }
    const removed: string[] = [];
    const commit = (urls: string[]) => withTenantTransaction(this.prisma, tenantId, async transaction => {
      await assertTenantAcceptingMutations(transaction, tenantId, 'CATALOGUE');
      const imageUrls = [...(input.imageUrls ?? [])];
      urls.forEach((url, i) => imageUrls.splice(files[i]!.position ?? imageUrls.length, 0, url));
      const data = urls.length ? { ...input, imageUrls } : input;
      if (id === null) {
        if (input.imageUrls?.some(productPhotoId)) throw invalidPhotos();
        return transaction.product.create({ data: mapCreate(tenantId, data as CatalogueProductCreate), select: productSelect });
      }

      const where: Prisma.ProductWhereInput = { id, tenantId };
      if (input.imageUrls) {
        const current = await transaction.product.findFirst({ where, select: { imageUrls: true, updatedAt: true } });
        if (!current) throw new NotFoundException();
        const previous = stringArray(current.imageUrls);
        if (input.imageUrls.some(url => productPhotoId(url) && !previous.includes(url))) throw invalidPhotos();
        removed.push(...previous.filter(url => productPhotoId(url) && !input.imageUrls!.includes(url)));
        where.updatedAt = current.updatedAt;
      }
      const result = await transaction.product.updateMany({ where, data: mapUpdate(data) });
      if (result.count !== 1) throw new NotFoundException('Catalogue product not found');
      const row = await transaction.product.findFirst({ where: { id, tenantId }, select: productSelect });
      if (!row) throw new NotFoundException('Catalogue product not found');
      return row;
    });

    try {
      const row = files.length ? await this.photos!.save(tenantId, files, commit) : await commit([]);
      if (removed.length) await this.photos?.remove(tenantId, removed);
      return mapProduct(row);
    } catch (error) {
      throwUniqueSkuConflict(error);
    }
  }

  async clear(tenantId: string, userId: string): Promise<{ deleted: number }> {
    const result = await withTenantTransaction(this.prisma, tenantId, async (transaction) => {
      await assertTenantAcceptingMutations(transaction, tenantId, 'CATALOGUE');
      const products = this.photos ? await transaction.product.findMany({ where: { tenantId }, select: { imageUrls: true } }) : [];
      const result = await transaction.product.deleteMany({ where: { tenantId } });
      await transaction.securityAuditLog.create({ data: {
        tenantId,
        userId,
        actor: 'USER',
        action: 'CATALOGUE_CLEARED',
        result: 'SUCCESS',
        metadata: { deleted: result.count },
      } });
      return { deleted: result.count, photos: products.flatMap(item => stringArray(item.imageUrls).filter(productPhotoId)) };
    });
    await this.photos?.remove(tenantId, result.photos);
    return { deleted: result.deleted };
  }

}

function catalogueOrderBy(sort: NonNullable<CatalogueListQuery['sort']>, direction: NonNullable<CatalogueListQuery['direction']>): Prisma.ProductOrderByWithRelationInput[] {
  const primary: Prisma.ProductOrderByWithRelationInput = sort === 'stock'
    ? { stockQuantity: { sort: direction, nulls: 'last' } }
    : sort === 'status'
      ? { active: direction }
      : sort === 'price'
        ? { price: { sort: direction, nulls: 'last' } }
        : { [sort]: direction };
  return [primary, { id: 'asc' }];
}

const productSelect = {
  id: true,
  sku: true,
  name: true,
  description: true,
  price: true,
  currency: true,
  stockQuantity: true,
  category: true,
  brand: true,
  aliases: true,
  color: true,
  size: true,
  imageUrls: true,
  attributes: true,
  active: true,
  sourceId: true,
  sourceRowKey: true,
  sourceUpdatedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

function mapCreate(tenantId: string, input: CatalogueProductCreate): Prisma.ProductUncheckedCreateInput {
  const data: Prisma.ProductUncheckedCreateInput = {
    tenantId,
    sku: normalizeSku(input.sku),
    name: input.name.trim(),
    aliases: normalizedAliases(input.aliases ?? []),
    imageUrls: input.imageUrls ?? [],
    attributes: (input.attributes ?? {}) as Prisma.InputJsonValue,
    active: input.active ?? true,
  };
  if (input.description !== undefined) data.description = input.description;
  if (input.price !== undefined) data.price = input.price;
  if (input.currency !== undefined) data.currency = input.currency?.trim().toUpperCase() ?? null;
  if (input.stockQuantity !== undefined) data.stockQuantity = input.stockQuantity;
  if (input.category !== undefined) data.category = input.category;
  if (input.brand !== undefined) data.brand = input.brand;
  if (input.color !== undefined) data.color = input.color;
  if (input.size !== undefined) data.size = input.size;
  return data;
}

function mapUpdate(input: CatalogueProductUpdate): Prisma.ProductUpdateManyMutationInput {
  const data: Prisma.ProductUpdateManyMutationInput = {};
  if (input.sku !== undefined) data.sku = normalizeSku(input.sku);
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.description !== undefined) data.description = input.description;
  if (input.price !== undefined) data.price = input.price;
  if (input.currency !== undefined) data.currency = input.currency?.trim().toUpperCase() ?? null;
  if (input.stockQuantity !== undefined) data.stockQuantity = input.stockQuantity;
  if (input.category !== undefined) data.category = input.category;
  if (input.brand !== undefined) data.brand = input.brand;
  if (input.aliases !== undefined) data.aliases = normalizedAliases(input.aliases);
  if (input.color !== undefined) data.color = input.color;
  if (input.size !== undefined) data.size = input.size;
  if (input.imageUrls !== undefined) data.imageUrls = input.imageUrls;
  if (input.attributes !== undefined) data.attributes = input.attributes as Prisma.InputJsonValue;
  if (input.active !== undefined) data.active = input.active;
  return data;
}

function mapProduct(row: Prisma.ProductGetPayload<{ select: typeof productSelect }>): CatalogueProduct {
  return {
    ...row,
    price: row.price === null ? null : Number(row.price),
    aliases: stringArray(row.aliases),
    imageUrls: stringArray(row.imageUrls),
    attributes: objectValue(row.attributes),
    sourceUpdatedAt: row.sourceUpdatedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  } as CatalogueProduct;
}

function normalizeSku(sku: string): string {
  return sku.trim().toUpperCase();
}

function normalizedAliases(aliases: string[]): string[] {
  const normalized = aliases.map((alias) => alias.trim());
  if (normalized.some((alias) => !alias) || new Set(normalized).size !== normalized.length) {
    throw new ConflictException('Catalogue aliases must be unique non-empty strings');
  }
  return normalized;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function objectValue(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function throwUniqueSkuConflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
    throw new ConflictException('Catalogue SKU already exists');
  }
  throw error;
}
