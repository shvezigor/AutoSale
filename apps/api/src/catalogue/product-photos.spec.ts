import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { ProductPhotos } from './product-photos.js';

const photo = async () => ({
  mimetype: 'image/jpeg',
  buffer: await sharp({ create: { width: 2000, height: 500, channels: 3, background: 'blue' } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer(),
});

describe('product photo storage', () => {
  it('stores a bounded oriented image without metadata under the tenant prefix', async () => {
    const put = vi.fn();
    const photos = new ProductPhotos({ put } as never, 'https://example.com');
    const [url] = await photos.save('tenant-a', [await photo()], async urls => urls);
    const { key, body, contentType } = put.mock.calls[0]![0];
    expect(url).toMatch(/^https:\/\/example.com\/api\/catalogue\/photos\/[0-9a-f-]{36}$/);
    expect(key).toBe('catalogue/tenant-a/photos/' + url!.split('/').pop() + '.webp');
    expect(contentType).toBe('image/webp');
    const data = await sharp(body).metadata();
    expect(data).toMatchObject({ format: 'webp', width: 480, height: 1920 });
    expect(data.exif).toBeUndefined();
    const reader = new ProductPhotos({ get: async () => ({ body }) } as never, 'https://example.com');
    const id = url!.split('/').pop()!;
    expect(await reader.read('tenant-a', id)).toEqual(body);
    const preview = await reader.read('tenant-a', id, true);
    expect(await sharp(preview).metadata()).toMatchObject({ format: 'webp', width: 36, height: 144 });
  });

  it('rolls back only staged files for a corrupt second image or failed database write', async () => {
    const storage = { put: vi.fn(), delete: vi.fn() };
    const photos = new ProductPhotos(storage as never, 'https://example.com');
    const valid = await photo();
    const commit = vi.fn().mockRejectedValue(new Error('duplicate'));
    await expect(photos.save('tenant-a', [valid, { ...valid, buffer: Buffer.from('invalid') }], commit))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(commit).not.toHaveBeenCalled();
    await expect(photos.save('tenant-a', [valid], commit)).rejects.toThrow('duplicate');
    expect(storage.delete.mock.calls).toEqual(storage.put.mock.calls.map(([file]) => [file.key]));
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });
});
