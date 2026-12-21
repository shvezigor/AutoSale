'use client';

import Link from 'next/link';

import { BrandMark } from '../src/components/brand-mark';
import { useI18n } from '../src/i18n/i18n-provider';

export default function NotFound() {
  const { locale, t } = useI18n();
  return (
    <main className="marketing missing-page">
      <div className="marketing-shell">
        <Link className="marketing-brand" href={`/${locale}`}>
          <BrandMark className="marketing-brand__mark" size={30} />Sales AITO
        </Link>
        <p>404</p>
        <h1>{t('errors.pageMissing')}</h1>
        <p>{t('errors.missingHint')}</p>
        <div className="missing-page__actions">
          <Link className="marketing-button" href={`/${locale}`}>{t('errors.home')}</Link>
          <Link className="marketing-button marketing-button--secondary" href="/login">{t('authentication.login')}</Link>
        </div>
      </div>
    </main>
  );
}
