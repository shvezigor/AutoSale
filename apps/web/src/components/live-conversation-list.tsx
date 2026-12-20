'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConversationList } from './conversation-list';
import { useConversationTriage } from './conversation-triage-context';
import { LoadingButton } from './loading-button';
import { useI18n } from '../i18n/i18n-provider';
export function LiveConversationList({ query = '' }: { query?: string }) {
  const [retrying, setRetrying] = useState(false);
  const pathname = usePathname(); const { t } = useI18n();
  const { items, status, counts, loading, loadingMore, hasMore, loadMore, refresh, error, announcement } = useConversationTriage();
  const term = query.trim().toLowerCase();
  const matches = term ? items.filter(item => [
    item.participantName, item.participantUsername, item.participantUsername && '@' + item.participantUsername,
    item.lastMessagePreview, item.channel,
  ].some(value => value?.toLowerCase().includes(term))) : items;
  const selectedId = pathname?.match(/^\/conversations\/([^/]+)/)?.[1];
  return <div className="inbox-status-panel" id="conversation-status-panel" role="tabpanel" tabIndex={0} aria-labelledby={`tab-${status}`}>
    {loading ? <p role="status">{t('conversations.triage.loading', { status: t(`conversations.triage.${status}`) })}</p> : term && !matches.length ? <p className="empty-list">{t('conversations.noMatches')}</p> : items.length ? <ConversationList conversations={matches} status={status} selectedId={selectedId ? decodeURIComponent(selectedId) : undefined} /> : <p className="empty-list">{t('conversations.triage.empty', { status: t(`conversations.triage.${status}`) })}</p>}
    <footer className="dialog-count">
      {hasMore && <LoadingButton className="secondary-button" pending={loadingMore} onClick={() => void loadMore()}>{t('conversations.triage.loadMore')}</LoadingButton>}
      <span role={term ? 'status' : undefined}>{term
        ? t('conversations.filtered', { count: matches.length, loaded: items.length })
        : t('conversations.total', { count: counts[status] })}</span>
      {error && <div role="alert">{error} <LoadingButton className="text-button" pending={retrying} onClick={() => { setRetrying(true); void refresh().catch(() => {}).finally(() => setRetrying(false)); }}>{t('conversations.triage.retry')}</LoadingButton></div>}
      <span role="status" className="sr-only">{announcement}</span>
    </footer>
  </div>;
}
