import { useI18n } from '../i18n/i18n-provider';

export function ListSearchSubmit({ label }: { label: string }) {
  const { t } = useI18n();
  return <>
    <span className="compact-search-hint" aria-hidden="true">{t('common.searchHint')}</span>
    <button className="secondary-button list-search-submit" type="submit" aria-label={label}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" />
      </svg>
      <span>{label}</span>
    </button>
  </>;
}
