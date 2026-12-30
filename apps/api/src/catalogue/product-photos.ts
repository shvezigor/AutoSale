import { randomUUID } from 'node:crypto';
import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { MAX_PRODUCT_PHOTO_BYTES, productPhotoId, productPhotoKey } from '@autosale/contracts';
import type { ObjectStorage } from '@autosale/integrations';
import sharp from 'sharp';

export type PhotoUpload = { buffer: Buffer; mimetype: string; position?: number };

export function invalidPhotos() {
  return new BadRequestException({ statusCode: 400, code: 'VALIDATION_FAILED', issues: [{ field: 'imageUrls', code: 'INVALID_IMAGES' }] });
}

async function encode(file: PhotoUpload) {
  if (!file.buffer.length || file.buffer.length > MAX_PRODUCT_PHOTO_BYTES) throw invalidPhotos();
  try {
    const image = sharp(file.buffer, { failOn: 'error', limitInputPixels: 50_000_000 });
    const { format, pages } = await image.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || file.mimetype !== 'image/' + format || (pages ?? 1) > 1) {
      throw invalidPhotos();
    }
    // Auto-orient before stripping metadata (including location) and bounding the stored image.
    return await image.rotate().resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 }).toBuffer();
  } catch { throw invalidPhotos(); }
}

export class ProductPhotos {
  constructor(private readonly storage: ObjectStorage, private readonly origin: string) {}

  url(id: string) { return new URL('/api/catalogue/photos/' + id, this.origin).href; }

  async read(tenantId: string, id: string, thumbnail = false) {
    const photo = await this.storage.get(productPhotoKey(tenantId, id)).catch(() => { throw new NotFoundException(); });
    if (!thumbnail) return Buffer.from(photo.body);
    return sharp(photo.body).resize(144, 144, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  }

  async save<T>(tenantId: string, files: PhotoUpload[], commit: (urls: string[]) => Promise<T>): Promise<T> {
    const urls: string[] = [];
    try {
      // Bound decoded memory to one image, preserving the user's selection order.
      for (const file of files) {
        const body = await encode(file);
        const id = randomUUID();
        urls.push(this.url(id));
        await this.storage.put({ key: productPhotoKey(tenantId, id), body, contentType: 'image/webp' });
      }
      return await commit(urls);
    } catch (error) {
      await this.remove(tenantId, urls);
      throw error;
    }
  }

  async remove(tenantId: string, urls: string[]) {
    for (const url of urls) {
      const id = productPhotoId(url);
      if (!id || url !== this.url(id)) continue;
      try { await this.storage.delete(productPhotoKey(tenantId, id)); }
      catch { Logger.warn('Product photo cleanup failed', 'ProductPhotos'); }
    }
  }
}
