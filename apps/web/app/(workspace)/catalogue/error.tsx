'use client';

import { RouteRetryButton } from '../../../src/components/route-retry-button';
import { useI18n } from '../../../src/i18n/i18n-provider';

export default function CatalogueError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return <main className="route-state" role="alert">
    <h1>{t('catalogue.loadError')}</h1>
    <p>{t('catalogue.connectionRetry')}</p>
    <RouteRetryButton label={t('catalogue.retry')} reset={reset} />
  </main>;
}
