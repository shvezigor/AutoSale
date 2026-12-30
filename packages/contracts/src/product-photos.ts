export const MAX_PRODUCT_PHOTOS = 50;
export const MAX_NEW_PRODUCT_PHOTOS = 10;
export const MAX_PRODUCT_PHOTO_BYTES = 5 * 1024 * 1024;
export const PRODUCT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function productPhotoId(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.search || url.hash || url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return;
    return /^\/api\/catalogue\/photos\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.exec(url.pathname)?.[1];
  } catch { return; }
}

export function productPhotoKey(tenantId: string, id: string) {
  return `catalogue/${tenantId}/photos/${id}.webp`;
}
