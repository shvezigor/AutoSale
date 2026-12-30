import { MAX_NEW_PRODUCT_PHOTOS, MAX_PRODUCT_PHOTO_BYTES, MAX_PRODUCT_PHOTOS } from '@autosale/contracts';
import { FilesInterceptor } from '@nestjs/platform-express';
import { invalidPhotos, type PhotoUpload } from './product-photos.js';
import type { AuthPrincipal } from '@autosale/contracts/auth';
import { BadRequestException, Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile, Header, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';

import { CurrentPrincipal, RequireMembership } from '../auth/auth.decorators.js';
import { CatalogueService, type CatalogueProductCreate, type CatalogueProductUpdate } from './catalogue.service.js';
import { validationBadRequest } from '../common/validation-error.js';

const productIssueCodes = { sku: 'INVALID_SKU', name: 'INVALID_NAME', aliases: 'INVALID_ALIASES', price: 'INVALID_PRICE', currency: 'INVALID_CURRENCY', stockQuantity: 'INVALID_STOCK', description: 'INVALID_DESCRIPTION', category: 'INVALID_CATEGORY', brand: 'INVALID_BRAND', color: 'INVALID_COLOR', size: 'INVALID_SIZE', imageUrls: 'INVALID_IMAGES', attributes: 'INVALID_ATTRIBUTES', active: 'INVALID_ACTIVE_FLAG' } as const;

const nullableText = z.string().trim().max(10_000).nullable();
const productFieldsSchema = z.object({
  sku: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(500),
  description: nullableText,
  price: z.number().finite().nonnegative().nullable(),
  currency: z.string().trim().length(3).nullable(),
  stockQuantity: z.number().int().nullable(),
  category: nullableText,
  brand: nullableText,
  aliases: z.array(z.string().trim().min(1).max(500)).max(200),
  color: nullableText,
  size: nullableText,
  imageUrls: z.array(z.string().url()).max(MAX_PRODUCT_PHOTOS),
  attributes: z.record(z.string().min(1).max(120), z.unknown()),
  active: z.boolean(),
}).strict();

const createSchema = productFieldsSchema.pick({ sku: true, name: true }).extend({
  description: productFieldsSchema.shape.description.optional(),
  price: productFieldsSchema.shape.price.optional(),
  currency: productFieldsSchema.shape.currency.optional(),
  stockQuantity: productFieldsSchema.shape.stockQuantity.optional(),
  category: productFieldsSchema.shape.category.optional(),
  brand: productFieldsSchema.shape.brand.optional(),
  aliases: productFieldsSchema.shape.aliases.optional(),
  color: productFieldsSchema.shape.color.optional(),
  size: productFieldsSchema.shape.size.optional(),
  imageUrls: productFieldsSchema.shape.imageUrls.optional(),
  attributes: productFieldsSchema.shape.attributes.optional(),
  active: productFieldsSchema.shape.active.optional(),
}).superRefine(validateAliases);

const updateSchema = productFieldsSchema.partial().refine((value) => Object.keys(value).length > 0).superRefine(validateAliases);

const listSchema = z.object({
  search: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: z.enum(['sku', 'name', 'price', 'stock', 'status']).default('name'),
  direction: z.enum(['asc', 'desc']).default('asc'),
}).strict();

const photosInterceptor = FilesInterceptor('photos', MAX_NEW_PRODUCT_PHOTOS, {
  limits: { files: MAX_NEW_PRODUCT_PHOTOS, fileSize: MAX_PRODUCT_PHOTO_BYTES + 1, fields: 2, fieldSize: 1024 * 1024 },
});

function productBody(body: unknown, files: PhotoUpload[] | undefined) {
  if (!files?.length) return { product: body, uploads: undefined };
  const payload = z.object({ product: z.string(), positions: z.string().max(100).optional() }).strict().safeParse(body);
  if (!payload.success) throw invalidPhotos();
  try {
    const product: unknown = JSON.parse(payload.data.product);
    if (payload.data.positions === undefined) return { product, uploads: files };
    const positions = z.array(z.number().int().min(0).lt(MAX_PRODUCT_PHOTOS)).length(files.length)
      .parse(JSON.parse(payload.data.positions));
    return { product, uploads: files.map((file, i) => ({ ...file, position: positions[i]! })) };
  } catch { throw invalidPhotos(); }
}

@ApiTags('catalogue')
@Controller('api/catalogue')
@RequireMembership('MANAGER')
export class CatalogueController {
  constructor(@Inject(CatalogueService) private readonly catalogue: CatalogueService) {}

  @Get()
  list(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: unknown) {
    const parsed = listSchema.safeParse(query);
    if (!parsed.success) throw new BadRequestException('Invalid catalogue query');
    return this.catalogue.list(principal.tenantId!, parsed.data);
  }

  @Get('photos/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async photo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Query('size') size?: string) {
    const bytes = await this.catalogue.photo(principal.tenantId!, id, size === 'thumb');
    return new StreamableFile(bytes, { type: 'image/webp', disposition: 'inline' });
  }

  @Post()
  @UseInterceptors(photosInterceptor)
  @RequireMembership('OWNER')
  create(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: unknown, @UploadedFiles() files?: PhotoUpload[]) {
    const { product, uploads } = productBody(body, files);
    const input = parseCreate(product);
    return uploads ? this.catalogue.create(principal.tenantId!, input, uploads) : this.catalogue.create(principal.tenantId!, input);
  }

  @Delete()
  @RequireMembership('OWNER')
  clear(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.catalogue.clear(principal.tenantId!, principal.userId);
  }

  @Patch(':id')
  @UseInterceptors(photosInterceptor)
  @RequireMembership('OWNER')
  update(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() body: unknown,
    @UploadedFiles() files?: PhotoUpload[],
  ) {
    const { product, uploads } = productBody(body, files);
    const parsed = updateSchema.safeParse(product);
    if (!parsed.success) throw validationBadRequest(parsed.error, productIssueCodes);
    const input = parsed.data as CatalogueProductUpdate;
    return uploads ? this.catalogue.update(principal.tenantId!, id, input, uploads) : this.catalogue.update(principal.tenantId!, id, input);
  }
}

function parseCreate(body: unknown): CatalogueProductCreate {
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) throw validationBadRequest(parsed.error, productIssueCodes);
  return parsed.data;
}

function validateAliases(value: { aliases?: string[] | undefined }, context: z.RefinementCtx): void {
  if (value.aliases && new Set(value.aliases).size !== value.aliases.length) {
    context.addIssue({ code: 'custom', path: ['aliases'], message: 'Aliases must be unique' });
  }
}
