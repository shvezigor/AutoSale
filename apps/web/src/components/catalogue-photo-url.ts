import { productPhotoId } from '../../../../packages/contracts/src/product-photos';

export function localCataloguePhoto(url: URL) {
  return typeof window !== 'undefined' && url.origin === window.location.origin &&
    (Boolean(productPhotoId(url.href)) || /^\/api\/catalogue\/imports\/[a-f0-9-]{36}\/photos\/[a-z0-9_-]+\.(?:png|jpe?g|gif|webp)$/i.test(url.pathname));
}
