'use client';

import { useI18n } from '../i18n/i18n-provider';

export const MAX_CATALOGUE_UPLOAD_BYTES = 50 * 1024 * 1024;

export function CatalogueUploadProgress({ percent }: { percent: number | null }) {
  const { t } = useI18n();
  if (percent === null) return null;
  const label = t('catalogueSource.uploadingCatalogue');
  return <div className="data-import-result catalogue-upload-progress">
    <strong role="status">{percent === 100 ? t('catalogueSource.fileChecking') : label}</strong>
    {percent < 100 && <>
      <progress max={100} value={percent} aria-label={label} />
      <span aria-hidden="true">{percent}%</span>
    </>}
  </div>;
}
